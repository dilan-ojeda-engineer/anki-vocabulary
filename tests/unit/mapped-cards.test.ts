import { sql, tamper } from '../helpers/database';
import { afterEach, expect, it } from 'vitest';
import {
  mappedAudioPlan,
  mappedCardLabel,
  mappedWorkspaceSchema,
  readMappedFields,
} from '../../src/shared/mapped-cards';
import {
  ankiFieldValues,
  mappedContentHash,
} from '../../src/server/mapped-anki';
import { MappedCardStore } from '../../src/server/mapped-card-store';
import { startApi } from '../helpers/api-server';
import {
  mappedSetup,
  wordSentenceFields,
  wordSentenceJson,
} from '../helpers/mapped-fixtures';

const cleanups: (() => Promise<void>)[] = [];
afterEach(async () => {
  for (const cleanup of cleanups.splice(0)) await cleanup();
});

async function setup() {
  const world = await mappedSetup();
  cleanups.push(world.cleanup);
  return world;
}

async function importTwo(world: Awaited<ReturnType<typeof setup>>) {
  return world.cards.add(
    { mappingId: world.mapping.id, text: wordSentenceJson },
    [1, 2],
  );
}

it('reads JSON keyed by field names and reports each problem per entry', async () => {
  const world = await setup();
  const preview = await world.cards.previewImport({
    mappingId: world.mapping.id,
    text: wordSentenceJson,
  });
  expect(preview.entries.map((entry) => entry.issues)).toEqual([
    [],
    [],
    [{ path: '', message: 'Definition is required but empty.' }],
    [
      {
        path: '',
        message: '“Word audio” holds sound filled in by the app. Remove it.',
      },
    ],
  ]);
  // Text is trimmed and keeps its inner lines; empty optional fields stay.
  expect(preview.entries[0]!.fields).toEqual({
    Word: 'resilient',
    Definition: 'able to recover quickly',
    Sentence: 'She stayed resilient.\nTowns can be resilient.',
    Notes: '',
  });
  expect(
    readMappedFields(world.mapping, {
      Word: 'x',
      Extra: 'y',
      'Sentence audio': 'z',
    }).issues,
  ).toEqual([
    '“Extra” is not a field of this note type.',
    '“Sentence audio” holds sound filled in by the app. Remove it.',
  ]);
  expect(readMappedFields(world.mapping, { Sentence: ['one'] }).issues).toEqual(
    ['“Sentence” must be text.'],
  );
  const invalid = await world.cards.previewImport({
    mappingId: world.mapping.id,
    text: '{',
  });
  expect(invalid.entries[0]!.issues[0]!.message).toBe(
    'The text is not valid JSON.',
  );
});

it('saves only valid entries with their profile and mapping, and survives a restart', async () => {
  const world = await setup();
  await expect(
    world.cards.add(
      { mappingId: world.mapping.id, text: wordSentenceJson },
      [1, 3],
    ),
  ).rejects.toThrow('Only valid entries can be saved.');
  const saved = await importTwo(world);
  expect(saved.cards).toHaveLength(2);
  const card = saved.cards[0]!;
  expect(card).toMatchObject({
    profileVersion: 'mapped-1',
    mappingId: world.mapping.id,
    revision: 1,
    approval: null,
  });
  expect(mappedCardLabel(world.mapping, card.fields)).toBe('resilient');
  const restarted = new MappedCardStore(world.directory, world.mappings);
  expect((await restarted.read()).cards).toEqual(saved.cards);
  // Stored in the database, next to English Coach cards but apart from them.
  expect(
    sql(world.directory, 'SELECT kind, structure_id, target FROM cards'),
  ).toEqual([
    { kind: 'note-type', structure_id: world.mapping.id, target: 'resilient' },
    { kind: 'note-type', structure_id: world.mapping.id, target: 'thrive' },
  ]);
});

it('hashes the mapping ID, fingerprint, and every text field including empty ones', async () => {
  const world = await setup();
  const fields = { Word: 'a', Definition: 'b', Sentence: '', Notes: '' };
  const hash = mappedContentHash(world.mapping, fields);
  expect(
    mappedContentHash({ ...world.mapping, id: crypto.randomUUID() }, fields),
  ).not.toBe(hash);
  expect(
    mappedContentHash(
      { ...world.mapping, fingerprint: 'f'.repeat(64) },
      fields,
    ),
  ).not.toBe(hash);
  expect(
    mappedContentHash(world.mapping, { ...fields, Sentence: 'c' }),
  ).not.toBe(hash);
  expect(
    ankiFieldValues(
      world.mapping,
      { ...fields, Sentence: '<x>\ny' },
      { 'Word audio': '[sound:a.mp3]' },
    ),
  ).toEqual({
    Word: 'a',
    Definition: 'b',
    Sentence: '&lt;x&gt;<br>y',
    'Word audio': '[sound:a.mp3]',
    'Sentence audio': '',
    Notes: '',
  });
  // "This field": the sound follows the field's text.
  const own = {
    ...world.mapping,
    fields: world.mapping.fields.map((field) =>
      field.name === 'Sentence' ? { ...field, soundField: null } : field,
    ),
  };
  expect(
    ankiFieldValues(
      own,
      { ...fields, Sentence: 'y' },
      { Sentence: '[sound:s.mp3]' },
    ),
  ).toMatchObject({ Sentence: 'y [sound:s.mp3]', 'Sentence audio': '' });
  expect(mappedAudioPlan(own, { ...fields, Sentence: 'y' })).toEqual([
    {
      placementId: '0',
      audioField: 'Word audio',
      sourceField: 'Word',
      text: 'a',
      characterCount: 1,
    },
    {
      placementId: '2',
      audioField: 'Sentence',
      sourceField: 'Sentence',
      text: 'y',
      characterCount: 1,
    },
  ]);
});

it('approves the exact revision outside the browser, and an edit clears approval', async () => {
  const world = await setup();
  const card = (await importTwo(world)).cards[0]!;
  const ref = {
    expectedRevision: card.revision,
    expectedContentHash: card.contentHash,
  };
  await expect(
    world.cards.approve(card.id, {
      ...ref,
      expectedContentHash: 'a'.repeat(64),
    }),
  ).rejects.toMatchObject({ code: 'stale' });
  const approved = (await world.cards.approve(card.id, ref)).cards[0]!;
  expect(approved.approval).toMatchObject({
    revision: 1,
    contentHash: card.contentHash,
  });

  const unchanged = await world.cards.update(card.id, {
    expectedRevision: 1,
    fields: card.fields,
    included: true,
  });
  expect(unchanged.cards[0]!.approval).not.toBeNull();
  const edited = (
    await world.cards.update(card.id, {
      expectedRevision: 1,
      fields: { ...card.fields, Definition: 'changed' },
      included: true,
    })
  ).cards[0]!;
  expect(edited).toMatchObject({ revision: 2, approval: null });
  await expect(
    world.cards.withApprovedCard(
      card.id,
      { revision: 2, contentHash: edited.contentHash },
      () => 'ran',
    ),
  ).rejects.toThrow('Card requires approval of its current revision.');

  // An empty required field blocks approval with the reason.
  const emptied = (
    await world.cards.update(card.id, {
      expectedRevision: 2,
      fields: { ...card.fields, Definition: '' },
      included: true,
    })
  ).cards[0]!;
  await expect(
    world.cards.approve(card.id, {
      expectedRevision: 3,
      expectedContentHash: emptied.contentHash,
    }),
  ).rejects.toThrow('Definition is required but empty.');
});

it('refuses approval when no template front would have content', async () => {
  const world = await setup();
  const model = world.state.models[0]!;
  // Both fronts now depend only on Definition, which is optional here.
  const templates = model.templates as { questionHtml: string }[];
  templates[0]!.questionHtml = '{{Definition}}';
  templates[1]!.questionHtml = '{{#Definition}}{{Definition}}{{/Definition}}';
  const fingerprint = (await world.noteTypes.list()).noteTypes[0]!.fingerprint;
  const mapping = await world.mappings.save({
    noteTypeId: world.noteTypeId,
    fingerprint,
    fields: wordSentenceFields.map((field) =>
      field.name === 'Definition' ? { ...field, required: false } : field,
    ),
  });
  const saved = await world.cards.add(
    { mappingId: mapping.id, text: JSON.stringify([{ Word: 'w' }]) },
    [1],
  );
  const card = saved.cards[0]!;
  await expect(
    world.cards.approve(card.id, {
      expectedRevision: 1,
      expectedContentHash: card.contentHash,
    }),
  ).rejects.toThrow('Anki would make no card');
});

it('blocks a stale mapping, then moves prepared cards to the new one with approval cleared', async () => {
  const world = await setup();
  const card = (await importTwo(world)).cards[0]!;
  await world.cards.approve(card.id, {
    expectedRevision: 1,
    expectedContentHash: card.contentHash,
  });
  const model = world.state.models[0]!;
  model.fields = [...(model.fields as object[]), { name: 'Picture' }];
  await expect(
    world.cards.withApprovedCard(
      card.id,
      { revision: 1, contentHash: card.contentHash },
      () => 'ran',
    ),
  ).rejects.toMatchObject({ code: 'note-type-changed' });
  await expect(
    world.cards.previewImport({
      mappingId: world.mapping.id,
      text: wordSentenceJson,
    }),
  ).rejects.toMatchObject({ code: 'note-type-changed' });

  const fingerprint = (await world.noteTypes.list()).noteTypes[0]!.fingerprint;
  const next = await world.mappings.save({
    noteTypeId: world.noteTypeId,
    fingerprint,
    fields: [
      ...wordSentenceFields,
      { name: 'Picture', required: false, needsAudio: false, soundField: null },
    ],
  });
  const moved = await world.cards.move(world.mapping.id, next.id);
  expect(moved.cards[0]).toMatchObject({
    mappingId: next.id,
    revision: 2,
    approval: null,
    fields: { ...card.fields, Picture: '' },
  });
  await expect(world.cards.move(next.id, next.id)).rejects.toThrow(
    'newer structure',
  );
});

it('fails closed when a saved card was changed by hand', async () => {
  const world = await setup();
  await importTwo(world);
  tamper(
    world.directory,
    "UPDATE card_field_values SET value = 'tampered' WHERE field_name = 'Word'",
  );
  await expect(world.cards.read()).rejects.toThrow('content hash');
});

it('serves mapped cards over HTTP with token checks, refusal messages, and a card preview', async () => {
  const world = await setup();
  const api = await startApi({
    noteTypes: {
      noteTypes: world.noteTypes,
      preview: world.preview,
      mappings: world.mappings,
    },
    mappedCards: {
      cards: world.cards,
      mappings: world.mappings,
      preview: world.preview,
    },
  });
  cleanups.push(api.stop);
  const body = { mappingId: world.mapping.id, text: wordSentenceJson };
  expect(
    (await api.send('/api/mapped-cards/import/preview', body, 'POST', false))
      .status,
  ).toBe(403);
  const saved = await api.send('/api/mapped-cards/import/save', {
    ...body,
    selected: [1],
  });
  expect(saved.status).toBe(200);
  const card = mappedWorkspaceSchema.parse(await saved.json()).cards[0]!;
  const refused = await api.send(
    `/api/mapped-cards/${card.id}`,
    { expectedRevision: 1, fields: { Nope: 'x' }, included: true },
    'PATCH',
  );
  expect(await refused.json()).toEqual({
    error: 'mapping-blocked',
    message: '“Nope” is not a field of this note type.',
  });
  const preview = await api.send(`/api/mapped-cards/${card.id}/preview`, {
    templateIndex: 0,
  });
  const { frontUrl } = (await preview.json()) as { frontUrl: string };
  expect(await (await api.get(frontUrl)).text()).toContain('resilient');
  expect((await api.get('/api/mapped-cards')).status).toBe(200);
});
