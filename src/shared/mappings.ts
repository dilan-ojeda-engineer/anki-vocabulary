import { z } from 'zod';

const fieldName = z.string().min(1).max(200);

/**
 * The owner's structure validation for one field (DEC-031): whether it must be
 * filled, and whether it needs audio and where the sound goes. A null
 * soundField with needsAudio means "This field": the sound follows the text.
 */
export const mappingFieldSchema = z.strictObject({
  name: fieldName,
  required: z.boolean(),
  needsAudio: z.boolean(),
  soundField: fieldName.nullable(),
});
export type MappingField = z.infer<typeof mappingFieldSchema>;

export const mappingSchema = z.strictObject({
  id: z.uuid(),
  name: z.string().min(1),
  ankiProfile: z.string().min(1),
  noteTypeId: z.string().regex(/^[1-9][0-9]*$/),
  noteTypeName: z.string(),
  fingerprint: z.string().regex(/^[0-9a-f]{64}$/),
  /** In the note type's field order. */
  fields: z.array(mappingFieldSchema).min(1),
  /** Card template names in order; fixed by the fingerprint. */
  templates: z.array(z.string()).min(1),
  savedAt: z.iso.datetime(),
});
export type Mapping = z.infer<typeof mappingSchema>;

/** All saved mappings, oldest first. Old ones stay because cards and receipts point at them. */
export const mappingListSchema = z.strictObject({
  mappings: z.array(mappingSchema),
});
export type MappingList = z.infer<typeof mappingListSchema>;

/**
 * The newest mapping of a note type whose fingerprint still matches, or null.
 * A mapping is stale when its note type's fingerprint changed (or the type is gone).
 */
export function currentMapping(
  mappings: readonly Mapping[],
  profile: string,
  noteType: { id: string; fingerprint: string },
): Mapping | null {
  return (
    [...mappings]
      .reverse()
      .find(
        (mapping) =>
          mapping.ankiProfile === profile &&
          mapping.noteTypeId === noteType.id &&
          mapping.fingerprint === noteType.fingerprint,
      ) ?? null
  );
}

/** The newest mapping of a note type in this profile, current or stale. */
export function latestMapping(
  mappings: readonly Mapping[],
  profile: string,
  noteTypeId: string,
): Mapping | null {
  return (
    [...mappings]
      .reverse()
      .find(
        (mapping) =>
          mapping.ankiProfile === profile && mapping.noteTypeId === noteTypeId,
      ) ?? null
  );
}

export const saveMappingRequestSchema = z.strictObject({
  noteTypeId: z.string().regex(/^[1-9][0-9]*$/),
  /** The fingerprint the user mapped, so a note type changed meanwhile is refused. */
  fingerprint: z.string().regex(/^[0-9a-f]{64}$/),
  fields: z.array(mappingFieldSchema).min(1).max(200),
});
export type SaveMappingRequest = z.infer<typeof saveMappingRequestSchema>;

/** Fields that hold another field's sound; the app fills them, with no text. */
export function soundFields(fields: readonly MappingField[]): Set<string> {
  return new Set(
    fields.flatMap((field) =>
      field.needsAudio && field.soundField ? [field.soundField] : [],
    ),
  );
}

/** Fields the user writes, in note-type order: every field but sound fields. */
export function textFields(mapping: { fields: readonly MappingField[] }) {
  const sound = soundFields(mapping.fields);
  return mapping.fields.filter((field) => !sound.has(field.name));
}

/**
 * Checks a structure against the note type's field names. Returns the problems
 * in plain words; an empty list means it can be saved. Used by the server
 * before saving and by the editor to explain a disabled Save.
 */
export function mappingIssues(
  fieldNames: readonly string[],
  fields: readonly MappingField[],
): string[] {
  if (
    fields.length !== fieldNames.length ||
    fields.some((field, index) => field.name !== fieldNames[index])
  )
    return ['Every field of the note type must be listed once, in order.'];
  const issues: string[] = [];
  const first = fields[0]!;
  const sound = soundFields(fields);
  if (!first.required || sound.has(first.name))
    issues.push(
      `The first field (${first.name}) must be required and can't hold another field's sound, or Anki rejects the note.`,
    );
  if (first.needsAudio && first.soundField === null)
    issues.push(
      `The first field's sound must go in another field, not in ${first.name} itself, so its text stays plain for Anki's duplicate check. If no field is free, add one to the note type in Anki.`,
    );
  const used = new Set<string>();
  for (const field of fields) {
    const issue = soundIssue(fields, field, used);
    if (issue) issues.push(issue);
    if (field.soundField) used.add(field.soundField);
  }
  return issues;
}

/** What is wrong with where a field's sound goes, if anything. */
function soundIssue(
  fields: readonly MappingField[],
  field: MappingField,
  used: ReadonlySet<string>,
): string | null {
  if (!field.needsAudio)
    return field.soundField === null
      ? null
      : `${field.name} doesn't need audio, so its sound can't go anywhere.`;
  if (field.soundField === null) return null;
  const target = fields.find((item) => item.name === field.soundField);
  if (!target || target.name === field.name)
    return `Choose where ${field.name}'s sound goes.`;
  if (target.required || target.needsAudio)
    return `${target.name} holds ${field.name}'s sound, so it can't be required or need audio.`;
  if (used.has(target.name))
    return `${target.name} can hold only one field's sound.`;
  return null;
}
