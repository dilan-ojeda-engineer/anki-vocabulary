import { afterEach, expect, it } from 'vitest';
import {
  renderTemplate,
  rendersContent,
} from '../../src/server/template-render';
import { NoteTypeService } from '../../src/server/note-type-service';
import {
  NoteTypePreviewService,
  previewPolicy,
} from '../../src/server/note-type-preview';
import { noteTypePreviewSchema } from '../../src/shared/note-types';
import { addNoteType, fakeAnki, wordSentenceType } from '../helpers/fake-anki';
import { noteTypeServices, startApi } from '../helpers/api-server';
import { tmpdir } from 'node:os';

const stops: (() => Promise<void>)[] = [];
afterEach(async () => {
  for (const stop of stops.splice(0)) await stop();
});

it('renders fields, sections, inverted sections, FrontSide, and the text filter', () => {
  const fields = { Word: 'cope', Definition: '<b>to deal</b>', Empty: ' ' };
  expect(renderTemplate('{{Word}}|{{ Definition }}', fields).html).toBe(
    'cope|<b>to deal</b>',
  );
  expect(
    renderTemplate('{{#Word}}has{{/Word}}{{#Empty}}no{{/Empty}}', fields).html,
  ).toBe('has');
  expect(
    renderTemplate('{{^Empty}}none{{/Empty}}{{^Word}}x{{/Word}}', fields).html,
  ).toBe('none');
  expect(renderTemplate('{{text:Definition}}', fields).html).toBe('to deal');
  expect(
    renderTemplate('{{FrontSide}}<hr>{{Word}}', fields, 'FRONT').html,
  ).toBe('FRONT<hr>cope');
  expect(renderTemplate('{{! comment }}{{/Unopened}}ok', fields).html).toBe(
    'ok',
  );
});

it('shows unsupported features as placeholders and lists them', () => {
  const result = renderTemplate(
    '{{hint:Word}} {{type:Word}} {{tts en_US:Word}} {{Tags}} [sound:a.mp3]',
    { Word: 'cope' },
  );
  expect(result.html).not.toContain('cope');
  expect(result.html).toContain('[hint: not shown in preview]');
  expect(result.html).toContain('[Tags: not shown in preview]');
  expect(result.html).toContain('[audio]');
  expect(result.notShown).toEqual(
    expect.arrayContaining([
      '{{hint:}} filters',
      '{{type:}} filters',
      'special or unknown fields',
      'audio',
    ]),
  );
});

it('decides whether a side has content', () => {
  expect(rendersContent('<div> </div>')).toBe(false);
  expect(rendersContent('<div>x</div>')).toBe(true);
  expect(rendersContent('<img src="a.png">')).toBe(true);
});

async function setup(noteType = wordSentenceType) {
  const { client, state } = fakeAnki();
  const id = addNoteType(state, noteType);
  const noteTypes = new NoteTypeService(client);
  const preview = new NoteTypePreviewService(noteTypes);
  const api = await startApi({
    noteTypes: {
      noteTypes,
      preview,
      mappings: noteTypeServices(client, tmpdir()).mappings,
    },
  });
  stops.push(api.stop);
  return { id, api, state };
}

it('serves each side as its own sandboxed document that keeps the template CSS', async () => {
  const { id, api, state } = await setup();
  const created = await api.send('/api/note-types/preview', {
    noteTypeId: id,
    templateIndex: 0,
    values: { Word: '<script>alert(1)</script> & cope', Definition: 'to deal' },
  });
  expect(created.status).toBe(200);
  const preview = noteTypePreviewSchema.parse(await created.json());
  expect(preview.templateName).toBe('Recognize');
  const front = await api.get(preview.frontUrl);
  expect(front.headers.get('content-security-policy')).toBe(previewPolicy);
  expect(front.headers.get('content-type')).toBe('text/html; charset=utf-8');
  const html = await front.text();
  expect(html).toContain('<style>.card { font-family: Georgia;');
  // Entered values are escaped exactly as they would be written to Anki.
  expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt; &amp; cope');
  const back = await (await api.get(preview.backUrl)).text();
  expect(back).toContain('to deal');
  expect(back).toContain('class="word"');
  expect(
    state.calls.filter((call) => /create|update|store/.test(call)),
  ).toEqual([]);
});

it('keeps malicious template content inside the sandbox policy', async () => {
  const { id, api } = await setup({
    name: 'Hostile',
    fields: ['Front'],
    templates: [
      {
        name: 'Card 1',
        questionHtml:
          '<script>fetch("/api/workspace")</script><img src=x onerror="alert(1)"><a href="http://evil.test">x</a><meta http-equiv="refresh" content="0;url=/">{{Front}}',
        answerHtml: '<link rel="stylesheet" href="http://evil.test/a.css">',
      },
    ],
    css: '@import url(http://evil.test/x.css); body { background: url(http://evil.test/y.png) }</style><script>alert(2)</script>',
  });
  const preview = noteTypePreviewSchema.parse(
    await (
      await api.send('/api/note-types/preview', {
        noteTypeId: id,
        templateIndex: 0,
        values: {},
      })
    ).json(),
  );
  const front = await api.get(preview.frontUrl);
  // The template is served as written; the policy, not filtering, blocks it:
  // sandbox (no scripts, opaque origin) and default-src 'none' (no network).
  const policy = front.headers.get('content-security-policy')!;
  expect(policy.split('; ')).toEqual([
    'sandbox',
    "default-src 'none'",
    "style-src 'unsafe-inline'",
    'img-src data:',
  ]);
  expect(await front.text()).toContain('<script>');
});

it('refuses previews without the session token, of unknown templates, and of cloze types', async () => {
  const { id, api } = await setup();
  const body = { noteTypeId: id, templateIndex: 0, values: {} };
  expect(
    (await api.send('/api/note-types/preview', body, 'POST', false)).status,
  ).toBe(403);
  expect(
    (await api.send('/api/note-types/preview', { ...body, extra: 1 })).status,
  ).toBe(400);
  const missing = await api.send('/api/note-types/preview', {
    ...body,
    templateIndex: 5,
  });
  expect(await missing.json()).toEqual({ error: 'preview-template-not-found' });
  expect(
    (
      await api.get(
        '/api/note-types/preview/00000000-0000-0000-0000-000000000000',
      )
    ).status,
  ).toBe(404);

  const cloze = await setup({
    name: 'Cloze',
    kind: 'cloze',
    fields: ['Text'],
    templates: [
      { name: 'Cloze', questionHtml: '{{cloze:Text}}', answerHtml: '' },
    ],
  });
  const refused = await cloze.api.send('/api/note-types/preview', {
    ...body,
    noteTypeId: cloze.id,
  });
  expect(await refused.json()).toEqual({ error: 'preview-unsupported' });
});
