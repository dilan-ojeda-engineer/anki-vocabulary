import { createHash } from 'node:crypto';
import { digest } from './digest';
import { ankiFieldValues } from './mapped-anki';
import type { MappedClip } from './mapped-audio-service';
import type { ApprovedMappedCard } from './mapped-card-store';
import type { Note } from './mapped-anki-lookup';
import type { Mapping } from '../shared/mappings';

export const sha = (value: string) =>
  createHash('sha256').update(value).digest('hex');

/** What would be written for a card: fields, clips, and their hash. */
export type Payload = {
  fields: Record<string, string>;
  clips: (MappedClip & { filename: string; checksum: string })[];
  hash: string;
};

/**
 * Every field as written to Anki, with each audio field holding the sound
 * tags of its selected clips in entry order. Media file names include the
 * workspace namespace, so they never collide with another workspace's files.
 */
export function buildPayload(
  approved: ApprovedMappedCard,
  clips: readonly MappedClip[],
  namespace: string,
): Payload {
  const named = clips.map((clip) => ({
    ...clip,
    filename: `av_${sha(`${namespace}:${clip.key}:${clip.record.checksum}`)}.${clip.record.format}`,
    checksum: clip.record.checksum,
  }));
  const sounds: Record<string, string> = {};
  for (const clip of named)
    sounds[clip.audioField] =
      `${sounds[clip.audioField] ?? ''}[sound:${clip.filename}]`;
  const fields = ankiFieldValues(
    approved.mapping,
    approved.card.fields,
    sounds,
  );
  return { fields, clips: named, hash: sha(JSON.stringify(fields)) };
}

/** A structure's field names, in the note type's order. */
export const fieldNames = (mapping: Mapping) =>
  mapping.fields.map((field) => field.name);

/**
 * Hash of the named fields' values, in order. Receipts keep only this, so a
 * note is compared with what was sent without storing its text. Fields added
 * to the note type later are not part of it.
 */
export function fieldsDigest(
  fields: Readonly<Record<string, string>>,
  names: readonly string[],
): string {
  return digest(names.map((name) => [name, fields[name] ?? '']));
}

/** True when the note holds exactly these field values. */
export const sameFields = (note: Note, fields: Record<string, string>) =>
  Object.entries(fields).every(([name, value]) => note.fields[name] === value);
