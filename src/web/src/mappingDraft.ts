import { soundFields } from '../../shared/mappings';
import type { Mapping, MappingField } from '../../shared/mappings';

/**
 * Rows for the editor. A new structure version keeps the settings of every
 * field whose name still matches; other fields start unticked. A first
 * structure starts with only the first field required.
 */
export function initialRows(
  fieldNames: readonly string[],
  previous: Mapping | null,
): MappingField[] {
  return fieldNames.map((name, index) => {
    const old = previous?.fields.find((field) => field.name === name);
    if (old) return { ...old };
    return {
      name,
      required: index === 0,
      needsAudio: false,
      soundField: null,
    };
  });
}

/**
 * Applies one row's change. A field that now holds another field's sound
 * can't be required or need audio itself, so those settings are cleared.
 */
export function changeRow(
  rows: readonly MappingField[],
  index: number,
  next: MappingField,
): MappingField[] {
  const changed = rows.map((row, at) =>
    at === index
      ? { ...next, soundField: next.needsAudio ? next.soundField : null }
      : row,
  );
  const sound = soundFields(changed);
  return changed.map((row) =>
    sound.has(row.name)
      ? { ...row, required: false, needsAudio: false, soundField: null }
      : row,
  );
}

/** One field in plain words, for the saved-structure summary. */
export function describeField(
  field: MappingField,
  rows: readonly MappingField[],
): string {
  const holder = rows.find(
    (row) => row.needsAudio && row.soundField === field.name,
  );
  if (holder) return `holds ${holder.name}'s sound`;
  const parts = [field.required ? 'required' : 'optional'];
  if (field.needsAudio)
    parts.push(
      field.soundField
        ? `needs audio, sound goes in ${field.soundField}`
        : 'needs audio, sound goes in this field',
    );
  return parts.join(', ');
}
