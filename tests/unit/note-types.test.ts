import { afterEach, expect, it } from 'vitest';
import {
  NoteTypeService,
  noteTypeFingerprint,
} from '../../src/server/note-type-service';
import type { NoteTypeDetail } from '../../src/server/note-type-service';
import { noteTypeListSchema } from '../../src/shared/note-types';
import { addNoteType, fakeAnki, wordSentenceType } from '../helpers/fake-anki';
import { noteTypeServices, startApi } from '../helpers/api-server';
import { tmpdir } from 'node:os';

const stops: (() => Promise<void>)[] = [];
afterEach(async () => {
  for (const stop of stops.splice(0)) await stop();
});

const base: NoteTypeDetail = {
  id: '10',
  name: 'Basic',
  kind: 'normal',
  fields: [{ name: 'Front' }, { name: 'Back' }],
  templates: [
    { name: 'Card 1', questionHtml: '{{Front}}', answerHtml: '{{Back}}' },
  ],
  css: '.card {}',
};

it('fingerprints kind, fields, and templates but not CSS or the name', () => {
  const print = noteTypeFingerprint(base);
  expect(print).toMatch(/^[0-9a-f]{64}$/);
  expect(noteTypeFingerprint({ ...base, css: '.card { color: red }' })).toBe(
    print,
  );
  expect(noteTypeFingerprint({ ...base, name: 'Renamed' })).toBe(print);
  const changed: NoteTypeDetail[] = [
    { ...base, kind: 'cloze' },
    { ...base, fields: [{ name: 'Back' }, { name: 'Front' }] },
    { ...base, fields: [...base.fields, { name: 'Extra' }] },
    { ...base, templates: [{ ...base.templates[0]!, name: 'Card A' }] },
    {
      ...base,
      templates: [{ ...base.templates[0]!, answerHtml: '{{Front}}' }],
    },
    {
      ...base,
      templates: [
        ...base.templates,
        { name: 'Card 2', questionHtml: '{{Back}}', answerHtml: '' },
      ],
    },
  ];
  for (const variant of changed)
    expect(noteTypeFingerprint(variant)).not.toBe(print);
});

it('lists note types read only, marking cloze types, and treats an old English Coach type like any other', async () => {
  const { client, state } = fakeAnki();
  addNoteType(state, wordSentenceType);
  addNoteType(state, {
    name: 'Cloze',
    kind: 'cloze',
    fields: ['Text', 'Extra'],
    templates: [
      {
        name: 'Cloze',
        questionHtml: '{{cloze:Text}}',
        answerHtml: '{{cloze:Text}}',
      },
    ],
  });
  addNoteType(state, {
    name: 'AV_EnglishCoach_v2_abc',
    fields: ['AvSourceId', 'Target'],
    templates: [
      { name: 'English Coach', questionHtml: '{{Target}}', answerHtml: '' },
    ],
  });
  const list = noteTypeListSchema.parse(
    await new NoteTypeService(client).list(),
  );
  expect(list.profile).toBe('Disposable');
  expect(list.noteTypes.map((type) => [type.name, type.support])).toEqual([
    ['AV_EnglishCoach_v2_abc', 'mappable'],
    ['Cloze', 'unsupported'],
    ['Word + sentence', 'mappable'],
  ]);
  const word = list.noteTypes[2]!;
  expect(word.fields).toEqual(wordSentenceType.fields);
  expect(word.templates).toEqual([{ name: 'Recognize' }, { name: 'Recall' }]);
  // Template HTML and CSS stay on the server.
  expect(JSON.stringify(list)).not.toContain('Georgia');
  expect(JSON.stringify(list)).not.toContain('{{Word}}');
  expect(
    state.calls.filter(
      (call) =>
        !['collection.get', 'noteTypes.list', 'noteTypes.get'].includes(call),
    ),
  ).toEqual([]);
});

it('serves note types over HTTP and reports Anki being unavailable instead of an empty list', async () => {
  const { client, state } = fakeAnki();
  addNoteType(state, wordSentenceType);
  const api = await startApi({
    noteTypes: noteTypeServices(client, tmpdir()),
  });
  stops.push(api.stop);
  const ok = await api.get('/api/note-types');
  expect(ok.status).toBe(200);
  expect(noteTypeListSchema.parse(await ok.json()).noteTypes).toHaveLength(1);
  expect((await api.send('/api/note-types', {})).status).toBe(405);
  state.unavailable = true;
  const down = await api.get('/api/note-types');
  expect(down.status).toBe(503);
  expect(await down.json()).toEqual({ error: 'anki-unavailable' });
});

it('reports an unknown note type as not found', async () => {
  const { client } = fakeAnki();
  await expect(new NoteTypeService(client).detail('99')).rejects.toMatchObject({
    code: 'not-found',
  });
});
