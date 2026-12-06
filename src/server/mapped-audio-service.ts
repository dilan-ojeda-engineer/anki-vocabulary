import { randomUUID } from 'node:crypto';
import {
  AudioCache,
  AudioIntegrityError,
  audioCacheKey,
  SpeechFailure,
} from './audio-cache';
import type { CachedAudio, SpeechProvider } from './audio-cache';
import type { AudioAllowance } from './audio-service';
import { insertClip } from './audio-rows';
import { SerialQueue } from './serial-queue';
import { dataRootOf, writeDatabase } from './database';
import {
  latestRecord,
  previousRecord,
  readRecords,
  recordSchema,
} from './mapped-audio-records';
import type { ClipRecord, StoredRecord } from './mapped-audio-records';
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

/** Which clips a prepare or generate request covers; by default every missing one. */
type AudioRequest = Expected & {
  mode?: 'missing' | 'explicit' | 'replacement';
  placementIds?: readonly string[];
};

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

  async prepare(
    id: string,
    input: AudioRequest,
  ): Promise<MappedAudioPreflight> {
    return this.cards.withApprovedCard(
      id,
      toExpected(input),
      async ({ card, mapping }) => {
        const provider = this.requireProvider();
        const pending = await this.chosen(card, mapping, input);
        const uncached = await this.uncachedCharacters(
          pending,
          provider,
          input.mode === 'replacement',
        );
        const allowance = await this.readAllowance();
        checkAllowance(allowance, uncached);
        for (const [key, value] of this.preflights)
          if (value.expires < Date.now()) this.preflights.delete(key);
        const preflightId = randomUUID();
        this.preflights.set(preflightId, {
          signature: signatureOf(card, input),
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

  /**
   * Generates the clips the confirmed preflight covered. A replacement is a
   * new rendition; the earlier clip stays to compare.
   */
  async generate(
    id: string,
    input: AudioRequest & { preflightId: string },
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
          preflight.signature !== signatureOf(card, input)
        )
          throw new Error('Audio preview expired. Prepare the batch again.');
        this.preflights.delete(input.preflightId);
        const fresh = input.mode === 'replacement';
        const pending = await this.chosen(card, mapping, input);
        checkAllowance(
          await this.readAllowance(),
          await this.uncachedCharacters(pending, provider, fresh),
        );
        let keptClips = 0;
        await this.queue.run(async () => {
          let paused = false;
          for (const item of pending) {
            const record: ClipRecord = {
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
                  await (fresh
                    ? this.cache.generateReplacement(item.text, provider)
                    : this.cache.generate(item.text, provider))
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
            // A failed replacement keeps the current clip instead of replacing it.
            if (fresh && record.state !== 'complete') {
              keptClips += 1;
              continue;
            }
            writeDatabase(this.dataDirectory, (db) =>
              insertClip(db, {
                ...recordSchema.parse(record),
                text: null,
                configuration: null,
                purpose: fresh ? 'replacement' : 'standard',
              }),
            );
          }
        });
        if (keptClips)
          throw new MappedCardError(
            'The replacement could not be generated, so the current clip is kept. Check the speech key and free allowance, then try again.',
          );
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
    const records = readRecords(this.dataDirectory);
    if (!records.some((record) => record.artifactKey === key)) return null;
    return this.cache.read(key);
  }

  private requireProvider(): SpeechProvider {
    const provider = this.providerSource();
    if (!provider) throw new Error('Speech provider is not configured.');
    return provider;
  }

  /** The clips a request covers; a replacement covers exactly one finished clip. */
  private async chosen(
    card: MappedCard,
    mapping: Mapping,
    input: AudioRequest,
  ): Promise<MappedAudioItem[]> {
    const review = await this.reviewCard(card, mapping);
    const placementIds = input.placementIds ?? [];
    if ((input.mode ?? 'missing') === 'missing')
      return review.items.filter(
        (item) => item.selected && item.state !== 'complete',
      );
    const ids = new Set(placementIds);
    const items = review.items.filter((item) => ids.has(item.placementId));
    if (!items.length || items.length !== placementIds.length)
      throw new MappedCardError('Invalid audio placement.');
    if (
      input.mode === 'replacement' &&
      (items.length !== 1 || items[0]!.state !== 'complete')
    )
      throw new MappedCardError('Only one finished clip can be replaced.');
    return items;
  }

  /** Characters the provider will be asked for; a replacement always counts. */
  private async uncachedCharacters(
    items: readonly { text: string; characterCount: number }[],
    provider: SpeechProvider,
    fresh = false,
  ) {
    if (fresh) return items.reduce((sum, item) => sum + item.characterCount, 0);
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
    const records = readRecords(this.dataDirectory);
    const provider = this.providerSource();
    const selected = card.audioSelection?.placementIds;
    const items = [];
    for (const item of mappedAudioPlan(mapping, card.fields)) {
      const requestKey = provider
        ? audioCacheKey(item.text, provider.configuration)
        : null;
      const latest = latestRecord(records, card, item.placementId, requestKey);
      const { state, artifactKey } = await this.playable(latest);
      const previous = previousRecord(
        records,
        card.id,
        item.placementId,
        artifactKey,
      );
      items.push({
        ...item,
        state,
        artifactKey,
        error: latest?.error ?? null,
        selected: selected ? selected.includes(item.placementId) : true,
        previousKey: previous?.artifactKey ?? null,
        previousText: previous?.text ?? null,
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

  /** The record's state and clip, or failed when its file no longer reads. */
  private async playable(latest: StoredRecord | undefined): Promise<{
    state: MappedAudioItem['state'];
    artifactKey: string | null;
  }> {
    if (!latest) return { state: 'missing', artifactKey: null };
    if (latest.artifactKey && !(await this.readCached(latest.artifactKey)))
      return { state: 'failed', artifactKey: null };
    return { state: latest.state, artifactKey: latest.artifactKey };
  }
}

/** Binds a preflight to the card revision and the exact clips it covers. */
function signatureOf(card: MappedCard, input: AudioRequest): string {
  return JSON.stringify([
    card.id,
    card.revision,
    card.contentHash,
    input.mode ?? 'missing',
    [...(input.placementIds ?? [])].sort(),
  ]);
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
