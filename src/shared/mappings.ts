import { z } from 'zod';

/** What a field means to the app (MAPPED_NOTE_TYPES.md). */
export const fieldRoleSchema = z.enum([
  'text',
  'list',
  'target',
  'example',
  'audio',
  'ignored',
]);
export type FieldRole = z.infer<typeof fieldRoleSchema>;

/** Roles whose value the user writes and reviews. */
export const managedRoles: readonly FieldRole[] = [
  'text',
  'list',
  'target',
  'example',
];
/** Roles that can be voiced by an audio field. */
export const voicedRoles: readonly FieldRole[] = ['target', 'example'];

const fieldName = z.string().min(1).max(200);

export const mappingFieldSchema = z.discriminatedUnion('role', [
  z.strictObject({
    name: fieldName,
    role: z.enum(['text', 'list', 'target', 'example']),
    required: z.boolean(),
  }),
  z.strictObject({
    name: fieldName,
    role: z.literal('audio'),
    source: fieldName,
  }),
  z.strictObject({ name: fieldName, role: z.literal('ignored') }),
]);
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

export const mappingsFileSchema = z.strictObject({
  version: z.literal(1),
  mappings: z.array(mappingSchema),
});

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

/**
 * Checks a mapping against the note type's field names. Returns the problems
 * in plain words; an empty list means it can be saved. Used by the server
 * before saving and by the editor to explain a disabled Save.
 */
export function mappingIssues(
  fieldNames: readonly string[],
  fields: readonly MappingField[],
): string[] {
  const issues: string[] = [];
  if (
    fields.length !== fieldNames.length ||
    fields.some((field, index) => field.name !== fieldNames[index])
  )
    return ['Every field of the note type must be mapped once, in order.'];
  const first = fields[0]!;
  if (first.role === 'audio' || first.role === 'ignored' || !first.required)
    issues.push(
      `The first field (${first.name}) must be filled in by the app and required, or Anki rejects the note.`,
    );
  if (fields.filter((field) => field.role === 'target').length > 1)
    issues.push('Choose at most one vocabulary target.');
  const voiced = new Set<string>();
  for (const field of fields) {
    if (field.role !== 'audio') continue;
    const source = fields.find((item) => item.name === field.source);
    if (!source || !voicedRoles.includes(source.role))
      issues.push(
        `${field.name} must voice a vocabulary target or examples field.`,
      );
    else if (voiced.has(field.source))
      issues.push(`Only one audio field can voice ${field.source}.`);
    voiced.add(field.source);
  }
  return issues;
}
