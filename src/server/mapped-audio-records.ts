import { z } from 'zod';
import { readClips } from './audio-rows';
import { withDatabase } from './database';
import type { MappedCard } from '../shared/mapped-cards';

const hash = z.string().regex(/^[a-f0-9]{64}$/);
export const recordSchema = z.strictObject({
  cardId: z.uuid(),
  revision: z.number().int().positive(),
  contentHash: hash,
  placementId: z.string(),
  requestKey: hash,
  artifactKey: hash.nullable(),
  state: z.enum(['complete', 'failed', 'paused']),
  error: z.string().nullable(),
});
export type ClipRecord = z.infer<typeof recordSchema>;
export type StoredRecord = ClipRecord & {
  text: string | null;
};

/** Every clip record of note-type cards, oldest first; a malformed row fails closed. */
export function readRecords(dataDirectory: string): StoredRecord[] {
  return withDatabase(dataDirectory, (db) => readClips(db, 'note-type')).map(
    (clip) => ({
      text: clip.text,
      ...recordSchema.parse({
        cardId: clip.cardId,
        revision: clip.revision,
        contentHash: clip.contentHash,
        placementId: clip.placementId,
        requestKey: clip.requestKey,
        artifactKey: clip.artifactKey,
        state: clip.state,
        error: clip.error,
      }),
    }),
  );
}

/** The newest record of this clip for the card's exact revision and current voice. */
export function latestRecord(
  records: readonly StoredRecord[],
  card: MappedCard,
  placementId: string,
  requestKey: string | null,
): StoredRecord | undefined {
  return [...records]
    .reverse()
    .find(
      (record) =>
        record.cardId === card.id &&
        record.placementId === placementId &&
        record.revision === card.revision &&
        record.contentHash === card.contentHash &&
        (!requestKey || record.requestKey === requestKey),
    );
}

/**
 * The newest earlier clip of this field, for comparison. Its file is not
 * read here; a missing file shows as a player that does not play.
 */
export function previousRecord(
  records: readonly StoredRecord[],
  cardId: string,
  placementId: string,
  currentKey: string | null,
): StoredRecord | null {
  for (let index = records.length - 1; index >= 0; index--) {
    const record = records[index]!;
    if (
      record.cardId === cardId &&
      record.placementId === placementId &&
      record.artifactKey &&
      record.artifactKey !== currentKey
    )
      return record;
  }
  return null;
}
