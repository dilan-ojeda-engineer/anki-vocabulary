import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import {
  AudioCache,
  AudioIntegrityError,
  audioCacheKey,
  SpeechFailure,
} from './audio-cache';
import type { CachedAudio, SpeechProvider } from './audio-cache';
import type { AudioAllowance } from './audio-service';
import { insertClip, readClips } from './audio-rows';
import { SerialQueue } from './serial-queue';
import { dataRootOf, withDatabase, writeDatabase } from './database';
import { MappedCardError } from './mapped-card-store';
import type { ApprovedMappedCard, MappedCardStore } from './mapped-card-store';
import { mappedAudioPlan } from '../shared/mapped-cards';
import type {
  MappedAudioItem,
  MappedAudioPreflight,
  MappedAudioReview,
  MappedCard,
  MappedWorkspace,
} from '../shared/mapped-cards';
import type { Mapping } from '../shared/mappings';

const hash = z.string().regex(/^[a-f0-9]{64}$/);
const recordSchema = z.strictObject({
  cardId: z.uuid(),
  revision: z.number().int().positive(),
  contentHash: hash,
  placementId: z.string(),
  requestKey: hash,
  artifactKey: hash.nullable(),
  state: z.enum(['complete', 'failed', 'paused']),
  error: z.string().nullable(),
});
type Record = z.infer<typeof recordSchema>;

type Expected = { expectedRevision: number; expectedContentHash: string };
const toExpected = (input: Expected) => ({
  revision: input.expectedRevision,
  contentHash: input.expectedContentHash,
});

/** One clip ready for delivery, in its audio field's entry order. */
export type MappedClip = {
  audioField: string;
  placementId: string;
  key: string;
  record: CachedAudio;
  bytes: Uint8Array;
};

/**
 * Audio for mapped cards (mapped-audio.json). Clips are bound to the approved
 * revision and reuse the shared cache only on an exact text and voice match.
 * Generation needs a preflight the user confirmed and a free allowance that
 * covers it; there is no paid fallback.
 */
export class MappedAudioService {
  private readonly cache: AudioCache;
  private readonly dataDirectory: string;
  private readonly queue = new SerialQueue();
  private readonly preflights = new Map<
    string,
    { signature: string; expires: number }
  >();

  private readonly providerSource: () => SpeechProvider | null;
  private readonly readAllowance: () => Promise<AudioAllowance>;
  private readonly voiceName: string;

  constructor(
    directory: string,
    private readonly cards: MappedCardStore,
    speech: {
      provider: () => SpeechProvider | null;
      readAllowance: () => Promise<AudioAllowance>;
      voiceName?: string;
    },
  ) {
    this.providerSource = speech.provider;
    this.readAllowance = speech.readAllowance;
    this.voiceName = speech.voiceName ?? 'Sarah';
    this.dataDirectory = dataRootOf(directory);
    this.cache = new AudioCache(this.dataDirectory);
  }

  async review(id: string, input: Expected): Promise<MappedAudioReview> {
    return this.cards.withApprovedCard(id, toExpected(input), (approved) =>
      this.reviewCard(approved.card, approved.mapping),
    );
  }

  async prepare(id: string, input: Expected): Promise<MappedAudioPreflight> {
    return this.cards.withApprovedCard(
      id,
      toExpected(input),
      async ({ card, mapping }) => {
        const provider = this.requireProvider();
        const pending = await this.pendingItems(card, mapping);
        const uncached = await this.uncachedCharacters(pending, provider);
        const allowance = await this.readAllowance();
        checkAllowance(allowance, uncached);
        for (const [key, value] of this.preflights)
          if (value.expires < Date.now()) this.preflights.delete(key);
        const preflightId = randomUUID();
        this.preflights.set(preflightId, {
          signature: `${card.id}:${card.revision}:${card.contentHash}`,
          expires: Date.now() + 300_000,
        });
        return {
          id: preflightId,
          clipCount: pending.length,
          uncachedCharacters: uncached,
          allowance: {
            tier: allowance.tier,
            used: allowance.used,
            limit: allowance.limit,
          },
          voiceName: this.voiceName,
        };
      },
    );
  }

  /** Generates the selected clips that are missing or failed, after a confirmed preflight. */
  async generate(
    id: string,
    input: Expected & { preflightId: string },
  ): Promise<MappedAudioReview> {
    return this.cards.withApprovedCard(
      id,
      toExpected(input),
      async ({ card, mapping }) => {
        const provider = this.requireProvider();
        const preflight = this.preflights.get(input.preflightId);
        if (
          !preflight ||
          preflight.expires < Date.now() ||
          preflight.signature !==
            `${card.id}:${card.revision}:${card.contentHash}`
        )
          throw new Error('Audio preview expired. Prepare the batch again.');
        this.preflights.delete(input.preflightId);
        const pending = await this.pendingItems(card, mapping);
        checkAllowance(
          await this.readAllowance(),
          await this.uncachedCharacters(pending, provider),
        );
        await this.queue.run(async () => {
          let paused = false;
          for (const item of pending) {
            const record: Record = {
              cardId: card.id,
              revision: card.revision,
              contentHash: card.contentHash,
              placementId: item.placementId,
              requestKey: audioCacheKey(item.text, provider.configuration),
              artifactKey: null,
              state: 'paused',
              error: 'quota-or-configuration',
            };
            if (!paused)
              try {
                record.artifactKey = (
                  await this.cache.generate(item.text, provider)
                ).key;
                record.state = 'complete';
                record.error = null;
              } catch (error) {
                record.state = 'failed';
                record.error =
                  error instanceof SpeechFailure
                    ? error.kind
                    : 'generation-or-storage';
                paused =
                  record.error === 'quota' || record.error === 'configuration';
              }
            writeDatabase(this.dataDirectory, (db) =>
              insertClip(db, {
                ...recordSchema.parse(record),
                text: null,
                configuration: null,
                purpose: 'standard',
              }),
            );
          }
        });
        return this.reviewCard(card, mapping);
      },
    );
  }

  /** Saves which clips go to Anki; only clips of the approved revision count. */
  async select(
    id: string,
    input: Expected & { placementIds: readonly string[] },
  ): Promise<MappedWorkspace> {
    const allowed = await this.cards.withApprovedCard(
      id,
      toExpected(input),
      ({ card, mapping }) =>
        mappedAudioPlan(mapping, card.fields).map((item) => item.placementId),
    );
    if (
      new Set(input.placementIds).size !== input.placementIds.length ||
      input.placementIds.some((placementId) => !allowed.includes(placementId))
    )
      throw new MappedCardError('Invalid audio selection.');
    return this.cards.saveAudioSelection(
      id,
      toExpected(input),
      allowed.filter((placementId) => input.placementIds.includes(placementId)),
    );
  }

  /**
   * The selected clips, for delivery inside withApprovedCard. Every selected
   * clip must be complete for this exact revision.
   */
  async deliveryClips(approved: ApprovedMappedCard): Promise<MappedClip[]> {
    const review = await this.reviewCard(approved.card, approved.mapping);
    const clips: MappedClip[] = [];
    for (const item of review.items.filter((entry) => entry.selected)) {
      if (item.state !== 'complete' || !item.artifactKey)
        throw new MappedCardError(
          `Audio for ${item.sourceField} (${item.audioField}) is not ready. Generate it, or leave it out, before sending.`,
        );
      const media = await this.cache.read(item.artifactKey);
      if (!media) throw new MappedCardError('Selected audio is unavailable.');
      clips.push({
        audioField: item.audioField,
        placementId: item.placementId,
        key: item.artifactKey,
        ...media,
      });
    }
    return clips;
  }

  /** A clip's bytes, only for clips this service recorded. */
  async media(key: string) {
    const manifest = { records: this.records() };
    if (!manifest.records.some((record) => record.artifactKey === key))
      return null;
    return this.cache.read(key);
  }

  private requireProvider(): SpeechProvider {
    const provider = this.providerSource();
    if (!provider) throw new Error('Speech provider is not configured.');
    return provider;
  }

  private async pendingItems(card: MappedCard, mapping: Mapping) {
    const review = await this.reviewCard(card, mapping);
    return review.items.filter(
      (item) => item.selected && item.state !== 'complete',
    );
  }

  private async uncachedCharacters(
    items: readonly { text: string; characterCount: number }[],
    provider: SpeechProvider,
  ) {
    const seen = new Set<string>();
    let total = 0;
    for (const item of items) {
      const key = audioCacheKey(item.text, provider.configuration);
      if (seen.has(key)) continue;
      seen.add(key);
      if (!(await this.readCached(key))) total += item.characterCount;
    }
    return total;
  }

  private async readCached(key: string) {
    try {
      return await this.cache.read(key);
    } catch (error) {
      if (error instanceof AudioIntegrityError) return null;
      throw error;
    }
  }

  private async reviewCard(
    card: MappedCard,
    mapping: Mapping,
  ): Promise<MappedAudioReview> {
    const manifest = { records: this.records() };
    const provider = this.providerSource();
    const selected = card.audioSelection?.placementIds;
    const items = [];
    for (const item of mappedAudioPlan(mapping, card.fields)) {
      const requestKey = provider
        ? audioCacheKey(item.text, provider.configuration)
        : null;
      const latest = [...manifest.records]
        .reverse()
        .find(
          (record) =>
            record.cardId === card.id &&
            record.placementId === item.placementId &&
            record.revision === card.revision &&
            record.contentHash === card.contentHash &&
            (!requestKey || record.requestKey === requestKey),
        );
      let state: MappedAudioItem['state'] = latest?.state ?? 'missing';
      let artifactKey = latest?.artifactKey ?? null;
      if (artifactKey && !(await this.readCached(artifactKey))) {
        state = 'failed';
        artifactKey = null;
      }
      items.push({
        ...item,
        state,
        artifactKey,
        error: latest?.error ?? null,
        selected: selected ? selected.includes(item.placementId) : true,
      });
    }
    return {
      cardId: card.id,
      revision: card.revision,
      contentHash: card.contentHash,
      voiceName: this.voiceName,
      speechConfigured: !!provider,
      items,
    };
  }

  /** Every clip record of note-type cards, oldest first; a malformed row fails closed. */
  private records(): Record[] {
    return withDatabase(this.dataDirectory, (db) =>
      readClips(db, 'note-type'),
    ).map((clip) =>
      recordSchema.parse({
        cardId: clip.cardId,
        revision: clip.revision,
        contentHash: clip.contentHash,
        placementId: clip.placementId,
        requestKey: clip.requestKey,
        artifactKey: clip.artifactKey,
        state: clip.state,
        error: clip.error,
      }),
    );
  }
}

/** Only a confirmed free allowance that covers the request; never a paid fallback. */
function checkAllowance(allowance: AudioAllowance, characters: number) {
  if (
    allowance.tier !== 'free' ||
    allowance.canExtend ||
    !Number.isFinite(allowance.used) ||
    !Number.isFinite(allowance.limit) ||
    allowance.limit - allowance.used < characters
  )
    throw new Error('Confirmed free speech allowance is unavailable.');
}
