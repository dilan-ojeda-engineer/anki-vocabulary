import { join } from 'node:path';
import { afterEach, expect, it } from 'vitest';
import { MappedAudioService } from '../../src/server/mapped-audio-service';
import { MappedDeliveryService } from '../../src/server/mapped-delivery-service';
import { MappedUpdateService } from '../../src/server/mapped-update-service';
import { startApi } from '../helpers/api-server';
import {
  fakeSpeech,
  mappedSetup,
  wordSentenceFields,
  wordSentenceJson,
} from '../helpers/mapped-fixtures';

const cleanups: (() => Promise<void>)[] = [];
afterEach(async () => {
  for (const cleanup of cleanups.splice(0)) await cleanup();
});

/** Sends "thrive" (no audio) and returns the services around it. */
async function setup() {
  const world = await mappedSetup();
  cleanups.push(world.cleanup);
  const speech = fakeSpeech();
  const audio = new MappedAudioService(
    join(world.directory, 'audio'),
    world.cards,
    {
      provider: () => speech.provider,
      readAllowance: async () => speech.allowance,
    },
  );
  const delivery = new MappedDeliveryService(
    join(world.directory, 'delivery'),
    world.cards,
    audio,
    world.client,
  );
  const updates = new MappedUpdateService(
    world.cards,
    world.mappings,
    delivery,
    world.client,
  );
  const saved = await world.cards.add(
    { mappingId: world.mapping.id, format: 'json', text: wordSentenceJson },
    [2],
  );
  const card = saved.cards[0]!;
  const ref = { expectedRevision: 1, expectedContentHash: card.contentHash };
  await world.cards.approve(card.id, ref);
  await audio.select(card.id, { ...ref, placementIds: [] });
  const preview = await delivery.prepare({
    deckId: '2',
    cards: [{ id: card.id, revision: 1, contentHash: card.contentHash }],
  });
  await delivery.send(preview.previewId);
  const note = world.state.notes[0]!;
  return { ...world, audio, delivery, updates, card, note };
}

/** Edits the card's definition, approves it, and keeps audio off. */
async function editCard(
  world: Awaited<ReturnType<typeof setup>>,
  definition: string,
) {
  const current = (await world.cards.read()).cards[0]!;
  const edited = (
    await world.cards.update(current.id, {
      expectedRevision: current.revision,
      fields: { ...current.fields, Definition: definition },
      included: true,
    })
  ).cards[0]!;
  const ref = {
    expectedRevision: edited.revision,
    expectedContentHash: edited.contentHash,
  };
  await world.cards.approve(edited.id, ref);
  await world.audio.select(edited.id, { ...ref, placementIds: [] });
}

const stateOf = async (world: Awaited<ReturnType<typeof setup>>) =>
  (await world.updates.list()).notes[0]!;

it('lists a delivered note as up to date, then ready after its card changes', async () => {
  const world = await setup();
  expect(await stateOf(world)).toMatchObject({
    label: 'thrive',
    noteId: world.note.id,
    cardIds: world.note.cardIds,
    state: 'up-to-date',
    tagMissing: false,
  });
  const current = (await world.cards.read()).cards[0]!;
  await world.cards.update(current.id, {
    expectedRevision: 1,
    fields: { ...current.fields, Definition: 'to flourish' },
    included: true,
  });
  expect((await stateOf(world)).state).toBe('needs-approval');
  await editCard(world, 'to flourish');
  expect((await stateOf(world)).state).toBe('ready');
});

it('keeps listing a sent note after its card is deleted from the app', async () => {
  const world = await setup();
  await world.cards.remove(world.card.id, 1);
  expect(await stateOf(world)).toMatchObject({
    noteId: world.note.id,
    state: 'up-to-date',
    reason: 'Deleted from the app; the note in Anki is unchanged.',
  });
  await expect(world.updates.prepare(world.card.id)).rejects.toThrow();
});

it('updates the note in place, leaving the tag alone', async () => {
  const world = await setup();
  // The user removes the tag in Anki.
  world.note.tags = ['anki-vocabulary'];
  expect(await stateOf(world)).toMatchObject({
    state: 'up-to-date',
    tagMissing: true,
  });
  await editCard(world, 'to flourish');
  const preview = await world.updates.prepare(world.card.id);
  expect(preview.changes).toEqual([
    { field: 'Definition', current: 'to grow well', next: 'to flourish' },
  ]);
  const result = await world.updates.send(preview.previewId);
  expect(result).toMatchObject({ state: 'complete', noteId: world.note.id });
  expect(world.state.notes).toHaveLength(1);
  expect(world.note.fields).toMatchObject({
    Definition: 'to flourish',
    Notes: '',
  });
  expect(world.note.tags).toEqual(['anki-vocabulary']);
  expect(
    world.state.calls.filter((call) => call === 'notes.create'),
  ).toHaveLength(1);
  expect(await stateOf(world)).toMatchObject({
    state: 'up-to-date',
    cardIds: world.note.cardIds,
  });
  await expect(world.updates.send(preview.previewId)).rejects.toThrow(
    'expired',
  );
});

it('blocks notes edited in Anki instead of overwriting them', async () => {
  const world = await setup();
  world.note.fields.Definition = 'edited in Anki';
  await editCard(world, 'to flourish');
  expect(await stateOf(world)).toMatchObject({ state: 'edited' });
  await expect(world.updates.prepare(world.card.id)).rejects.toThrow(
    'edited in Anki',
  );
  expect(world.state.updateCount).toBe(0);
});

it('settles an update whose reply was lost, without applying it twice', async () => {
  const world = await setup();
  await editCard(world, 'to flourish');
  world.state.lostUpdate = 'after';
  const lost = await world.updates.send(
    (await world.updates.prepare(world.card.id)).previewId,
  );
  expect(lost.state).toBe('unsure');
  expect(await stateOf(world)).toMatchObject({ state: 'up-to-date' });
  expect(world.state.updateCount).toBe(1);

  await editCard(world, 'to thrive again');
  world.state.lostUpdate = 'before';
  await world.updates.send(
    (await world.updates.prepare(world.card.id)).previewId,
  );
  // Not applied: the pending update is dropped and the card is ready again.
  expect((await stateOf(world)).state).toBe('ready');
  expect(world.state.updateCount).toBe(1);
});

it('requires a current mapping, and a missing note blocks updating', async () => {
  const world = await setup();
  const model = world.state.models[0]!;
  model.fields = [...(model.fields as object[]), { name: 'Picture' }];
  // Anki gives existing notes the new field, empty.
  world.note.fields.Picture = '';
  expect((await stateOf(world)).state).toBe('stale');
  const fingerprint = (await world.noteTypes.list()).noteTypes[0]!.fingerprint;
  const next = await world.mappings.save({
    noteTypeId: world.noteTypeId,
    fingerprint,
    fields: [
      ...wordSentenceFields,
      { name: 'Picture', required: false, needsAudio: false, soundField: null },
    ],
  });
  await world.cards.move(world.mapping.id, next.id);
  const moved = (await world.cards.read()).cards[0]!;
  const ref = {
    expectedRevision: moved.revision,
    expectedContentHash: moved.contentHash,
  };
  await world.cards.approve(moved.id, ref);
  await world.audio.select(moved.id, { ...ref, placementIds: [] });
  // The note stays updatable through the new mapping.
  expect((await stateOf(world)).state).toBe('up-to-date');

  world.state.notes.length = 0;
  expect((await stateOf(world)).state).toBe('missing');
});

it('serves the note list and update over HTTP with confirmation', async () => {
  const world = await setup();
  await editCard(world, 'to flourish');
  const api = await startApi({
    mappedCards: {
      cards: world.cards,
      mappings: world.mappings,
      preview: world.preview,
      delivery: world.delivery,
      updates: world.updates,
    },
  });
  cleanups.push(api.stop);
  const list = (await (await api.get('/api/mapped-cards/notes')).json()) as {
    notes: { state: string }[];
  };
  expect(list.notes[0]!.state).toBe('ready');
  const prepared = await api.send('/api/mapped-cards/notes/prepare', {
    cardId: world.card.id,
  });
  const { previewId } = (await prepared.json()) as { previewId: string };
  expect(
    (
      await api.send('/api/mapped-cards/notes/send', {
        previewId,
        reviewed: false,
      })
    ).status,
  ).toBe(400);
  const sent = await api.send('/api/mapped-cards/notes/send', {
    previewId,
    reviewed: true,
  });
  expect(await sent.json()).toMatchObject({ state: 'complete' });
});
