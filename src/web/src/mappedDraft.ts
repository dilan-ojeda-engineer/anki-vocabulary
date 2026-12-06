import type { MappedFields } from '../../shared/mapped-cards';
import { textFields } from '../../shared/mappings';
import type { Mapping } from '../../shared/mappings';

/** Editor text per text field, in field order. */
export type MappedDraft = Record<string, string>;

/** The structure's text fields with their values; missing ones are empty. */
export function draftFrom(
  mapping: Mapping,
  fields: Readonly<Record<string, string>>,
): MappedFields {
  return Object.fromEntries(
    textFields(mapping).map((field) => [field.name, fields[field.name] ?? '']),
  );
}
