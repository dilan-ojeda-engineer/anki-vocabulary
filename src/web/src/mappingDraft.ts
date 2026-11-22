import { mappingIssues } from '../../shared/mappings';
import type { FieldRole, Mapping, MappingField } from '../../shared/mappings';

/** One editor row; role is '' until the user chooses one. */
export type DraftRow = {
  name: string;
  role: FieldRole | '';
  required: boolean;
  source: string;
};

/**
 * Rows for the editor. Remapping keeps the old role of every field whose name
 * still matches; new fields wait for a choice. A first mapping starts as text.
 */
export function initialRows(
  fieldNames: readonly string[],
  previous: Mapping | null,
): DraftRow[] {
  return fieldNames.map((name, index) => {
    const old = previous?.fields.find((field) => field.name === name);
    if (!old)
      return {
        name,
        role: previous ? '' : 'text',
        required: index === 0,
        source: '',
      };
    return {
      name,
      role: old.role,
      required: 'required' in old ? old.required : false,
      source: old.role === 'audio' ? old.source : '',
    };
  });
}

function toField(row: DraftRow & { role: FieldRole }): MappingField {
  if (row.role === 'audio')
    return { name: row.name, role: 'audio', source: row.source };
  if (row.role === 'ignored') return { name: row.name, role: 'ignored' };
  return { name: row.name, role: row.role, required: row.required };
}

/** The mapping to save, or the reasons it cannot be saved yet. */
export function draftResult(
  fieldNames: readonly string[],
  rows: readonly DraftRow[],
): { fields: MappingField[]; issues: string[] } {
  const unset = rows.filter((row) => row.role === '');
  if (unset.length)
    return {
      fields: [],
      issues: unset.map((row) => `“${row.name}” has no role yet.`),
    };
  const fields = rows.map((row) =>
    toField(row as DraftRow & { role: FieldRole }),
  );
  return { fields, issues: mappingIssues(fieldNames, fields) };
}

/** How each role is named in the editor and summaries. */
export const roleLabels: Record<FieldRole, string> = {
  text: 'Text',
  list: 'List (one per line)',
  target: 'Vocabulary target',
  example: 'Examples (one per line)',
  audio: 'Audio',
  ignored: 'Not managed by the app',
};
