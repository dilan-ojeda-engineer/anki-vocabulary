import { join } from 'node:path';
import { sql } from '../helpers/database';
import { fieldsDigest } from '../../src/server/mapped-payload';
import { afterEach, expect, it } from 'vitest';
import { MappedAudioService } from '../../src/server/mapped-audio-service';
import { MappedDeliveryService } from '../../src/server/mapped-delivery-service';
import { startApi } from '../helpers/api-server';
import {
  fakeSpeech,
  mappedSetup,
  wordSentenceJson,
} from '../helpers/mapped-fixtures';

const cleanups: (() => Promise<void>)[] = [];
afterEach(async () => {
  for (const cleanup of cleanups.splice(0)) await cleanup();
});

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
  const saved = await world.cards.add(
    { mappingId: world.mapping.id, format: 'json', text: wordSentenceJson },
    [1, 2],
  );
  const refs = [];
  for (const card of saved.cards) {
    await world.cards.approve(card.id, {
      expectedRevision: 1,
      expectedContentHash: card.contentHash,
    });
    refs.push({ id: card.id, revision: 1, contentHash: card.contentHash });
  }
  // The first card sends all its clips; the second sends none.
  const ref = {
    expectedRevision: 1,
    expectedContentHash: saved.cards[0]!.contentHash,
  };
  const preflight = await audio.prepare(refs[0]!.id, ref);
  await audio.generate(refs[0]!.id, { ...ref, preflightId: preflight.id });
  await audio.select(refs[1]!.id, {
    expectedRevision: 1,
    expectedContentHash: saved.cards[1]!.contentHash,
    placementIds: [],
  });
  return { ...world, audio, delivery, refs, cards: world.cards };
}

const send = async (
  world: Awaited<ReturnType<typeof setup>>,
  refs = world.refs,
) => {
  const preview = await world.delivery.prepare({ deckId: '2', cards: refs });
  return {
    preview,
    result: await world.delivery.send(preview.previewId),
  };
};

it('shows the note type, its templates, the deck, and the tags before sending, and writes nothing', async () => {
  const world = await setup();
  const preview = await world.delivery.prepare({
    deckId: '2',
    cards: world.refs,
  });
  expect(preview).toMatchObject({
    profile: 'Disposable',
    deckName: 'English::Test',
    noteTypes: [
      { name: 'Word + sentence', templates: ['Recognize', 'Recall'] },
    ],
    tags: ['anki-vocabulary', 'av-source::<card id>'],
  });
  expect(
    preview.items.map((item) => [item.label, item.intent, item.audioCount]),
  ).toEqual([
    ['resilient', 'create', 2],
    ['thrive', 'create', 0],
  ]);
  expect(world.state.notes).toHaveLength(0);
  expect(world.state.calls).not.toContain('media.store');
});

it('creates one tagged note per card with its audio, records card IDs, and never edits the note type', async () => {
  const world = await setup();
  const { result } = await send(world);
  expect(result.items.map((item) => [item.state, item.intent])).toEqual([
    ['complete', 'create'],
    ['complete', 'create'],
  ]);
  expect(world.state.notes).toHaveLength(2);
  const note = world.state.notes[0]!;
  expect(note.tags).toEqual([
    'anki-vocabulary',
    `av-source::${world.refs[0]!.id}`,
  ]);
  expect(note.cardIds).toHaveLength(2);
  expect(result.items[0]!.cardIds).toEqual(note.cardIds);
  expect(note.fields).toMatchObject({
    Word: 'resilient',
    Sentence: 'She stayed resilient.<br>Towns can be resilient.',
    Notes: '',
  });
  expect(note.fields['Word audio']).toMatch(/^\[sound:av_[0-9a-f]{64}\.wav\]$/);
  expect(note.fields['Sentence audio']).toMatch(
    /^\[sound:av_[0-9a-f]{64}\.wav\]$/,
  );
  expect(world.state.media.size).toBe(2);
  expect(world.state.calls).not.toContain('noteTypes.create');
  expect(world.state.calls).not.toContain('notes.update');

  const receipts = await world.delivery.receipts();
  expect(receipts[0]).toMatchObject({
    noteId: note.id,
    cardIds: note.cardIds,
    noteTypeId: world.noteTypeId,
    mappingId: world.mapping.id,
    fingerprint: world.mapping.fingerprint,
    fieldsHash: fieldsDigest(note.fields, Object.keys(note.fields)),
    state: 'complete',
  });

  // Sending again changes nothing.
  const again = await send(world);
  expect(again.preview.items.map((item) => item.intent)).toEqual([
    'unchanged',
    'unchanged',
  ]);
  expect(world.state.notes).toHaveLength(2);
});

it('reconciles a lost reply by tag search before any retry, and never sends twice', async () => {
  const world = await setup();
  const one = [world.refs[1]!];
  world.state.lost = 'after';
  const first = await send(world, one);
  expect(first.result.items[0]).toMatchObject({
    state: 'ambiguous',
    intent: 'omit',
  });
  expect(world.state.notes).toHaveLength(1);
  const second = await send(world, one);
  expect(second.preview.items[0]!.intent).toBe('reconcile');
  expect(second.result.items[0]).toMatchObject({
    state: 'complete',
    intent: 'reconcile',
  });
  expect(world.state.notes).toHaveLength(1);

  // A reply lost before Anki created the note: the retry creates it once.
  const other = [world.refs[0]!];
  world.state.lost = 'before';
  expect((await send(world, other)).result.items[0]!.state).toBe('ambiguous');
  const retried = await send(world, other);
  expect(retried.preview.items[0]!.reason).toContain('Not found in Anki');
  expect(retried.result.items[0]!.state).toBe('complete');
  expect(world.state.notes).toHaveLength(2);
});

/** Saves and approves a copy of the second card (same first field), without audio. */
async function approvedCopy(world: Awaited<ReturnType<typeof setup>>) {
  const saved = await world.cards.add(
    { mappingId: world.mapping.id, format: 'json', text: wordSentenceJson },
    [2],
  );
  const copy = saved.cards.at(-1)!;
  const ref = { expectedRevision: 1, expectedContentHash: copy.contentHash };
  await world.cards.approve(copy.id, ref);
  await world.audio.select(copy.id, { ...ref, placementIds: [] });
  return { id: copy.id, revision: 1, contentHash: copy.contentHash };
}

it('blocks a card whose first field is already in Anki before sending, and sends the rest', async () => {
  const world = await setup();
  await send(world, [world.refs[1]!]);
  const copy = await approvedCopy(world);
  const { preview, result } = await send(world, [copy, world.refs[0]!]);
  // The preview says so before anything is sent.
  expect(preview.items[0]).toMatchObject({
    label: 'thrive',
    state: 'blocked',
    intent: 'omit',
  });
  expect(preview.items[0]!.reason).toContain(
    'A note of this type in Anki already has this Word',
  );
  expect(preview.items[1]).toMatchObject({ intent: 'create' });
  // Confirming sends only the other card; the copy is not attempted.
  expect(result.items.map((item) => item.state)).toEqual([
    'blocked',
    'complete',
  ]);
  expect(world.state.notes).toHaveLength(2);
});

it('blocks a second new card with the same first field in one send', async () => {
  const world = await setup();
  const copy = await approvedCopy(world);
  const { preview, result } = await send(world, [world.refs[1]!, copy]);
  expect(preview.items.map((item) => item.intent)).toEqual(['create', 'omit']);
  expect(preview.items[1]!.reason).toContain(
    'Another card in this send has the same Word',
  );
  expect(result.items.map((item) => item.state)).toEqual([
    'complete',
    'blocked',
  ]);
  expect(world.state.notes).toHaveLength(1);
});

it('never sends a card the confirmed preview listed as Not sent, even when the card before it fails', async () => {
  const world = await setup();
  const copy = await approvedCopy(world);
  const first = world.refs[1]!;
  const preview = await world.delivery.prepare({
    deckId: '2',
    cards: [first, copy],
  });
  expect(preview.items[1]).toMatchObject({ intent: 'omit' });
  // The first card is edited after the preview, so it fails while sending.
  const card = (await world.cards.read()).cards.find(
    (item) => item.id === first.id,
  )!;
  await world.cards.update(first.id, {
    expectedRevision: 1,
    fields: { ...card.fields, Definition: 'edited after the preview' },
    included: true,
  });
  const result = await world.delivery.send(preview.previewId);
  expect(result.items.map((item) => item.state)).toEqual(['failed', 'blocked']);
  expect(world.state.notes).toHaveLength(0);
});

it('reports a note Anki refused as failed and keeps no receipt for it', async () => {
  const world = await setup();
  await send(world, [world.refs[1]!]);
  // Anki's duplicate search misses it, so only Anki's create refuses it.
  world.state.dupeSearchMisses = true;
  const copy = await approvedCopy(world);
  const refused = await send(world, [copy]);
  // The result names the card, as the confirmed preview did.
  expect(refused.result.items[0]).toMatchObject({
    state: 'failed',
    label: 'thrive',
    noteTypeName: 'Word + sentence',
  });
  expect(refused.result.items[0]!.reason).toContain('Anki refused this note');
  expect(world.state.notes).toHaveLength(1);
  expect(
    (await world.delivery.status()).items.map((item) => item.cardId),
  ).not.toContain(copy.id);
});

it('blocks a card whose tag is on several notes, a changed card after sending, and filtered decks', async () => {
  const world = await setup();
  await send(world, [world.refs[1]!]);
  world.state.notes.push({ ...world.state.notes[0]!, id: '999' });
  const blocked = await world.delivery.prepare({
    deckId: '2',
    cards: [world.refs[1]!],
  });
  expect(blocked.items[0]!.intent).toBe('unchanged');
  // An edit after sending is an update, not a second note.
  const card = (await world.cards.read()).cards[1]!;
  const edited = (
    await world.cards.update(card.id, {
      expectedRevision: 1,
      fields: { ...card.fields, Definition: 'grow strongly' },
      included: true,
    })
  ).cards[1]!;
  await world.cards.approve(card.id, {
    expectedRevision: 2,
    expectedContentHash: edited.contentHash,
  });
  const changed = await world.delivery.prepare({
    deckId: '2',
    cards: [{ id: card.id, revision: 2, contentHash: edited.contentHash }],
  });
  expect(changed.items[0]).toMatchObject({
    state: 'blocked',
    reason: 'Already sent. Update it from In Anki instead.',
  });

  // A card with no receipt whose tag is already on two notes is blocked.
  const tag = `av-source::${world.refs[0]!.id}`;
  world.state.notes.push(
    { ...world.state.notes[0]!, id: '997', tags: [tag] },
    { ...world.state.notes[0]!, id: '998', tags: [tag] },
  );
  const twice = await world.delivery.prepare({
    deckId: '2',
    cards: [world.refs[0]!],
  });
  expect(twice.items[0]!.reason).toContain('More than one note');
  await expect(
    world.delivery.prepare({ deckId: '99', cards: world.refs }),
  ).rejects.toThrow('normal deck');
});

it('needs approval and complete selected audio, and serves delivery over HTTP with confirmation', async () => {
  const world = await setup();
  const card = (await world.cards.read()).cards[0]!;
  await world.audio.select(card.id, {
    expectedRevision: 1,
    expectedContentHash: card.contentHash,
    placementIds: ['0'],
  });
  const edited = await world.cards.update(card.id, {
    expectedRevision: 1,
    fields: { ...card.fields, Word: 'resilience' },
    included: true,
  });
  const unapproved = await world.delivery.prepare({
    deckId: '2',
    cards: [
      { id: card.id, revision: 2, contentHash: edited.cards[0]!.contentHash },
    ],
  });
  expect(unapproved.items[0]).toMatchObject({
    state: 'blocked',
    reason: 'Card requires approval of its current revision.',
  });

  const api = await startApi({
    mappedCards: {
      cards: world.cards,
      mappings: world.mappings,
      preview: world.preview,
      delivery: world.delivery,
    },
  });
  cleanups.push(api.stop);
  const prepared = await api.send('/api/mapped-cards/delivery/prepare', {
    deckId: '2',
    cards: [world.refs[1]!],
  });
  const { previewId } = (await prepared.json()) as { previewId: string };
  expect(
    (
      await api.send('/api/mapped-cards/delivery/send', {
        previewId,
        reviewed: false,
      })
    ).status,
  ).toBe(400);
  expect(world.state.notes).toHaveLength(0);
  expect(
    (
      await api.send('/api/mapped-cards/delivery/send', {
        previewId,
        reviewed: true,
      })
    ).status,
  ).toBe(200);
  expect(world.state.notes).toHaveLength(1);
  const status = (await (
    await api.get('/api/mapped-cards/delivery/status')
  ).json()) as { items: unknown[] };
  expect(status.items).toHaveLength(1);
});

it('deletes a card from the app only, keeps a sent card’s receipt, and frees its unused audio', async () => {
  const world = await setup();
  const [sent, unsent] = world.refs;
  await send(world, [sent!]);
  const note = world.state.notes[0]!;
  const count = (table: string) =>
    Number(sql(world.directory, `SELECT COUNT(*) AS n FROM ${table}`)[0]!.n);
  expect(count('audio_files')).toBe(2);

  // A stale revision is refused and changes nothing.
  await expect(world.cards.remove(sent!.id, 2)).rejects.toThrow(
    'Stale card revision.',
  );

  const after = await world.cards.remove(sent!.id, 1);
  expect(after.cards.map((card) => card.id)).toEqual([unsent!.id]);
  expect((await world.cards.read()).cards).toHaveLength(1);
  // Its clips and files are gone; the receipt stays, so it is never sent twice.
  expect(count('audio_clips')).toBe(0);
  expect(count('audio_files')).toBe(0);
  expect(await world.delivery.receipts()).toMatchObject([
    { cardId: sent!.id, noteId: note.id, label: 'resilient' },
  ]);
  // Anki is untouched.
  expect(world.state.notes).toEqual([note]);
  expect(world.state.calls).not.toContain('deleteNotes');

  // An unsent card leaves no row behind.
  await world.cards.remove(unsent!.id, 1);
  expect(count('cards')).toBe(1);
  await expect(world.cards.remove(unsent!.id, 1)).rejects.toThrow(
    'Card not found.',
  );
});

it('Clear sent cards removes only cards sent exactly as they are, over HTTP with confirmation', async () => {
  const world = await setup();
  const [sent, unsent] = world.refs;
  await send(world, [sent!]);
  const note = world.state.notes[0]!;
  const api = await startApi({
    mappedCards: {
      cards: world.cards,
      mappings: world.mappings,
      preview: world.preview,
      delivery: world.delivery,
    },
  });
  cleanups.push(api.stop);

  expect(await (await api.get('/api/mapped-cards/clear')).json()).toEqual({
    clearable: 1,
  });
  // Clearing needs the confirmation and the session token.
  expect((await api.send('/api/mapped-cards/clear', {})).status).toBe(400);
  expect(
    (
      await api.send(
        '/api/mapped-cards/clear',
        { confirmed: true },
        'POST',
        false,
      )
    ).status,
  ).toBe(403);
  expect(
    await (
      await api.send('/api/mapped-cards/clear', { confirmed: true })
    ).json(),
  ).toEqual({ cleared: 1 });

  // The sent card is gone from the app; the unsent one stays.
  expect((await world.cards.read()).cards.map((card) => card.id)).toEqual([
    unsent!.id,
  ]);
  // The receipt stays, so it is never sent twice; Anki is untouched.
  expect(await world.delivery.receipts()).toMatchObject([
    { cardId: sent!.id, noteId: note.id },
  ]);
  expect(world.state.notes).toEqual([note]);
  expect(await (await api.get('/api/mapped-cards/clear')).json()).toEqual({
    clearable: 0,
  });
});

it.each(['pending', 'writing', 'ambiguous', 'conflict'])(
  'Clear sent cards keeps a sent card whose update is %s',
  async (state) => {
    const world = await setup();
    const [sent] = world.refs;
    await send(world, [sent!]);
    expect(world.cards.clearableCount()).toBe(1);
    const hash = 'a'.repeat(64);
    sql(
      world.directory,
      `INSERT INTO note_updates (id, card_id, anki_profile, deck_id, note_type_id,
         note_id, revision, content_hash, before_hash, identity_hash, after_hash,
         payload_hash, audio_count, state, reason, created_at, updated_at, structure_id)
       SELECT 'open-update', card_id, anki_profile, deck_id, note_type_id, note_id,
         revision, ?, ?, ?, ?, ?, 0, ?, 'Open.', 'now', 'now', structure_id
       FROM deliveries WHERE card_id = ?`,
      hash,
      hash,
      hash,
      hash,
      hash,
      state,
      sent!.id,
    );
    expect(world.cards.clearableCount()).toBe(0);
    expect(await world.cards.clearSent()).toBe(0);
    expect((await world.cards.read()).cards).toHaveLength(2);
  },
);

it('Clear sent cards keeps a card edited after sending', async () => {
  const world = await setup();
  const [sent] = world.refs;
  await send(world, [sent!]);
  const card = (await world.cards.read()).cards.find(
    (item) => item.id === sent!.id,
  )!;
  await world.cards.update(card.id, {
    expectedRevision: 1,
    fields: { ...card.fields, Word: 'resilience' },
    included: true,
  });
  expect(world.cards.clearableCount()).toBe(0);
  expect(await world.cards.clearSent()).toBe(0);
  expect((await world.cards.read()).cards).toHaveLength(2);
});
