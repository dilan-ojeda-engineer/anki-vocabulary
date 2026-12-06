import { join } from 'node:path';
import { afterEach, expect, it } from 'vitest';
import { mappedAudioPlan } from '../../src/shared/mapped-cards';
import { SpeechFailure } from '../../src/server/audio-cache';
import { MappedAudioService } from '../../src/server/mapped-audio-service';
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
  const saved = await world.cards.add(
    { mappingId: world.mapping.id, format: 'json', text: wordSentenceJson },
    [1, 2],
  );
  const card = saved.cards[0]!;
  await world.cards.approve(card.id, {
    expectedRevision: 1,
    expectedContentHash: card.contentHash,
  });
  const ref = { expectedRevision: 1, expectedContentHash: card.contentHash };
  return { ...world, speech, audio, card, ref, other: saved.cards[1]! };
}

async function generateAll(
  world: Awaited<ReturnType<typeof setup>>,
  cardId = world.card.id,
  ref = world.ref,
) {
  const preflight = await world.audio.prepare(cardId, ref);
  return world.audio.generate(cardId, { ...ref, preflightId: preflight.id });
}

it('derives one clip per field that needs audio, in field order', async () => {
  const world = await setup();
  expect(
    mappedAudioPlan(world.mapping, world.card.fields).map((item) => [
      item.placementId,
      item.audioField,
      item.text,
    ]),
  ).toEqual([
    ['0', 'Word audio', 'resilient'],
    ['2', 'Sentence audio', 'She stayed resilient.\nTowns can be resilient.'],
  ]);
});

it('generates only after an approved preflight, binds clips to the revision, and reuses exact cache matches', async () => {
  const world = await setup();
  await expect(
    world.audio.prepare(world.other.id, {
      expectedRevision: 1,
      expectedContentHash: world.other.contentHash,
    }),
  ).rejects.toThrow('approval');
  const preflight = await world.audio.prepare(world.card.id, world.ref);
  expect(preflight).toMatchObject({ clipCount: 2, uncachedCharacters: 54 });
  expect(world.speech.calls).toEqual([]);
  await expect(
    world.audio.generate(world.card.id, {
      ...world.ref,
      preflightId: crypto.randomUUID(),
    }),
  ).rejects.toThrow('Audio preview expired');
  const review = await world.audio.generate(world.card.id, {
    ...world.ref,
    preflightId: preflight.id,
  });
  expect(review.items.map((item) => item.state)).toEqual([
    'complete',
    'complete',
  ]);
  expect(world.speech.calls).toHaveLength(2);

  // An edit clears approval; after re-approval only the changed entry is new.
  const edited = (
    await world.cards.update(world.card.id, {
      expectedRevision: 1,
      fields: { ...world.card.fields, Definition: 'changed' },
      included: true,
    })
  ).cards[0]!;
  const ref = { expectedRevision: 2, expectedContentHash: edited.contentHash };
  await world.cards.approve(world.card.id, ref);
  expect(
    (await world.audio.review(world.card.id, ref)).items.map(
      (item) => item.state,
    ),
  ).toEqual(['missing', 'missing']);
  const again = await world.audio.prepare(world.card.id, ref);
  expect(again.uncachedCharacters).toBe(0);
  await world.audio.generate(world.card.id, { ...ref, preflightId: again.id });
  expect(world.speech.calls).toHaveLength(2);
});

it('refuses a request the free allowance cannot cover, with no paid fallback', async () => {
  const world = await setup();
  world.speech.allowance = {
    tier: 'free',
    used: 9_990,
    limit: 10_000,
    canExtend: false,
  };
  await expect(world.audio.prepare(world.card.id, world.ref)).rejects.toThrow(
    'Confirmed free speech allowance is unavailable.',
  );
  world.speech.allowance = {
    tier: 'starter',
    used: 0,
    limit: 100_000,
    canExtend: true,
  };
  await expect(world.audio.prepare(world.card.id, world.ref)).rejects.toThrow(
    'free speech allowance',
  );
  expect(world.speech.calls).toEqual([]);
});

it('pauses after a quota failure and keeps finished clips', async () => {
  const world = await setup();
  world.speech.failNext = new SpeechFailure('quota');
  const review = await generateAll(world);
  expect(review.items.map((item) => [item.state, item.error])).toEqual([
    ['failed', 'quota'],
    ['paused', 'quota-or-configuration'],
  ]);
  const retried = await generateAll(world);
  expect(retried.items.every((item) => item.state === 'complete')).toBe(true);
});

it('delivers only selected, complete clips and validates the selection', async () => {
  const world = await setup();
  const approved = () =>
    world.cards.withApprovedCard(
      world.card.id,
      { revision: 1, contentHash: world.card.contentHash },
      (value) => world.audio.deliveryClips(value),
    );
  await expect(approved()).rejects.toThrow(
    'Audio for Word (Word audio) is not ready.',
  );
  await world.audio.select(world.card.id, { ...world.ref, placementIds: [] });
  expect(await approved()).toEqual([]);
  await expect(
    world.audio.select(world.card.id, {
      ...world.ref,
      placementIds: ['9'],
    }),
  ).rejects.toThrow('Invalid audio selection.');
  await world.audio.select(world.card.id, {
    ...world.ref,
    placementIds: ['2', '0'],
  });
  await generateAll(world);
  const clips = await approved();
  expect(clips.map((clip) => [clip.audioField, clip.placementId])).toEqual([
    ['Word audio', '0'],
    ['Sentence audio', '2'],
  ]);
  expect(await world.audio.media(clips[0]!.key)).not.toBeNull();
  expect(await world.audio.media('a'.repeat(64))).toBeNull();
});

it('serves audio actions and playback over HTTP with speech errors as messages', async () => {
  const world = await setup();
  const { mappedAudioRoutes } =
    await import('../../src/server/mapped-audio-routes');
  const { startApi } = await import('../helpers/api-server');
  const api = await startApi({
    mappedCards: {
      cards: world.cards,
      mappings: world.mappings,
      preview: world.preview,
      extra: mappedAudioRoutes(world.audio, (work) => work()),
      media: (key) => world.audio.media(key),
    },
  });
  cleanups.push(api.stop);
  const base = `/api/mapped-cards/${world.card.id}`;
  const prepared = await api.send(`${base}/audio-prepare`, world.ref);
  const { id } = (await prepared.json()) as { id: string };
  const generated = await api.send(`${base}/audio-generate`, {
    ...world.ref,
    preflightId: id,
  });
  const review = (await generated.json()) as {
    items: { artifactKey: string }[];
  };
  const clip = await api.get(
    `/api/mapped-cards/audio/${review.items[0]!.artifactKey}`,
  );
  expect(clip.headers.get('content-type')).toBe('audio/wav');
  expect((await api.send(`${base}/audio`, world.ref)).status).toBe(200);
  expect(
    (
      await api.send(`${base}/audio-selection`, {
        ...world.ref,
        placementIds: [],
      })
    ).status,
  ).toBe(200);
  world.speech.allowance = {
    tier: 'free',
    used: 10_000,
    limit: 10_000,
    canExtend: false,
  };
  const edited = await world.cards.update(world.card.id, {
    expectedRevision: 1,
    fields: { ...world.card.fields, Word: 'new word' },
    included: true,
  });
  const ref = {
    expectedRevision: 2,
    expectedContentHash: edited.cards[0]!.contentHash,
  };
  await world.cards.approve(world.card.id, ref);
  const refused = await api.send(`${base}/audio-prepare`, ref);
  expect(await refused.json()).toMatchObject({
    message:
      'Available free allowance could not cover this request. No paid fallback was used.',
  });
});

it('generates one chosen clip, and replaces a finished clip while keeping the old one to compare', async () => {
  const world = await setup();
  // Generate this item: only the listed clip.
  const one = { ...world.ref, mode: 'explicit' as const, placementIds: ['2'] };
  const preflight = await world.audio.prepare(world.card.id, one);
  expect(preflight.clipCount).toBe(1);
  // A preflight covers only the request it was made for.
  await expect(
    world.audio.generate(world.card.id, {
      ...world.ref,
      preflightId: preflight.id,
    }),
  ).rejects.toThrow('Audio preview expired');
  const prepared = await world.audio.prepare(world.card.id, one);
  const review = await world.audio.generate(world.card.id, {
    ...one,
    preflightId: prepared.id,
  });
  expect(review.items.map((item) => item.state)).toEqual([
    'missing',
    'complete',
  ]);
  const first = review.items[1]!.artifactKey;
  expect(review.items[1]!.previousKey).toBeNull();

  // Generate replacement: a fresh rendition, always counted, old clip kept.
  const replace = {
    ...world.ref,
    mode: 'replacement' as const,
    placementIds: ['2'],
  };
  await expect(
    world.audio.prepare(world.card.id, { ...replace, placementIds: ['0'] }),
  ).rejects.toThrow('Only one finished clip can be replaced.');
  const fresh = await world.audio.prepare(world.card.id, replace);
  expect(fresh).toMatchObject({ clipCount: 1, uncachedCharacters: 45 });
  const replaced = await world.audio.generate(world.card.id, {
    ...replace,
    preflightId: fresh.id,
  });
  const item = replaced.items[1]!;
  expect(item.state).toBe('complete');
  expect(item.artifactKey).not.toBe(first);
  expect(item.previousKey).toBe(first);
  expect(item.previousText).toBe(
    'She stayed resilient.\nTowns can be resilient.',
  );
  // A failed replacement keeps the current clip instead of replacing it.
  const again = await world.audio.prepare(world.card.id, replace);
  world.speech.failNext = new SpeechFailure('quota');
  await expect(
    world.audio.generate(world.card.id, { ...replace, preflightId: again.id }),
  ).rejects.toThrow('the current clip is kept');
  const kept = (await world.audio.review(world.card.id, world.ref)).items[1]!;
  expect(kept).toMatchObject({
    state: 'complete',
    artifactKey: item.artifactKey,
  });
  await expect(
    world.audio.prepare(world.card.id, {
      ...world.ref,
      mode: 'explicit',
      placementIds: ['7'],
    }),
  ).rejects.toThrow('Invalid audio placement.');
});
