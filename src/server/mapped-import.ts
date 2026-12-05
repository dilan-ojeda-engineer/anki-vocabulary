import type { ImportRequest } from '../shared/card-import';
import { rowError, splitCards, splitDelimited } from './delimited-text';

/** One card as read from the input, keyed by field name, before the structure check. */
export type MappedImportItem = {
  originalText: string;
  input: unknown;
  /** A problem with this card's own text; the card can't be saved. */
  error?: string;
};

/**
 * Splits the input into cards for a note type whose fields have these names.
 * A problem with the whole input (invalid JSON, a wrong header row,
 * no cards) throws.
 */
export function mappedImportItems(
  format: ImportRequest['format'],
  text: string,
  fieldNames: readonly string[],
): MappedImportItem[] {
  const items =
    format === 'paste'
      ? cardTextItems(text, fieldNames)
      : format === 'json'
        ? jsonItems(text)
        : delimitedItems(text, format === 'csv' ? ',' : '\t', fieldNames);
  if (!items.length) throw new Error('No cards found in the text.');
  return items;
}

/** The field with this name, in any letter case. */
function fieldNamed(
  label: string,
  fieldNames: readonly string[],
): string | undefined {
  const wanted = label.trim().toLowerCase();
  return fieldNames.find((field) => field.toLowerCase() === wanted);
}

function jsonItems(text: string): MappedImportItem[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('The text is not valid JSON.');
  }
  return (Array.isArray(parsed) ? parsed : [parsed]).map((item) => ({
    originalText: JSON.stringify(item, null, 2),
    input: item,
  }));
}

/** Cards separated by a line of three or more dashes, each field under its name. */
function cardTextItems(
  text: string,
  fieldNames: readonly string[],
): MappedImportItem[] {
  return splitCards(text).map((part) => ({
    originalText: part.trim(),
    ...readCardText(part, fieldNames),
  }));
}

/**
 * A line "Name: value" starts a field when Name is one of the note type's
 * fields (any letter case, bold markers ignored); the lines after it, up to
 * the next field name, belong to it. Other lines with a colon are text.
 */
function readCardText(
  part: string,
  fieldNames: readonly string[],
): { input: unknown; error?: string } {
  const values: Record<string, string[]> = {};
  let current: string | null = null;
  for (const line of part.split(/\r?\n/)) {
    const heading = fieldHeading(line, fieldNames);
    if (heading) {
      if (values[heading.name])
        return failed(`“${heading.name}” appears more than once.`);
      current = heading.name;
      values[current] = heading.rest ? [heading.rest] : [];
    } else if (current) values[current]!.push(line);
    else if (line.trim())
      return failed(
        `Text before the first field name: “${line.trim()}”. Start each field with its name and a colon, like “${fieldNames[0]}:”.`,
      );
  }
  if (!current)
    return failed(
      `No field names found. Start each field with its name and a colon, like “${fieldNames[0]}:”.`,
    );
  return {
    input: Object.fromEntries(
      Object.entries(values).map(([name, lines]) => [name, lines.join('\n')]),
    ),
  };
}

function failed(error: string) {
  return { input: null, error };
}

function fieldHeading(
  line: string,
  fieldNames: readonly string[],
): { name: string; rest: string } | null {
  const colon = line.indexOf(':');
  if (colon < 0) return null;
  // Bold markers belong to the heading ("**Word:**" or "**Word**:"), never to the value.
  const name = fieldNamed(
    line.slice(0, colon).replaceAll('**', ''),
    fieldNames,
  );
  const rest = line
    .slice(colon + 1)
    .replace(/^\*\*/, '')
    .trim();
  return name ? { name, rest } : null;
}

/** The first row names the fields, in any letter case; each later row is one card. */
function delimitedItems(
  text: string,
  delimiter: string,
  fieldNames: readonly string[],
): MappedImportItem[] {
  const rows = splitDelimited(text, delimiter).filter((row) =>
    row.cells.some((cell) => cell.trim()),
  );
  const header = (rows.shift()?.cells ?? []).map((cell) => {
    const name = fieldNamed(cell, fieldNames);
    if (!name)
      throw headerError(
        `“${cell.trim()}” is not a field of this note type.`,
        fieldNames,
      );
    return name;
  });
  const repeated = header.find((name, at) => header.indexOf(name) !== at);
  if (repeated)
    throw headerError(`“${repeated}” appears more than once.`, fieldNames);
  return rows.map((row) => {
    const error = rowError(row, header.length);
    return {
      originalText: row.raw,
      input: Object.fromEntries(
        header.map((name, at) => [name, row.cells[at] ?? '']),
      ),
      ...(error ? { error } : {}),
    };
  });
}

function headerError(problem: string, fieldNames: readonly string[]): Error {
  return new Error(
    `The first row must name each column with a field of this note type, once. ${problem} Fields: ${fieldNames.join(', ')}.`,
  );
}
