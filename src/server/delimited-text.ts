/** Text splitting shared by every import: cards in card text, rows in CSV and TSV. */

export type DelimitedRow = { cells: string[]; raw: string; error?: string };

/** Cards in card text are separated by a line of three or more dashes. */
export function splitCards(text: string): string[] {
  return text.split(/^\s*-{3,}\s*$/m).filter((part) => part.trim());
}

/** A problem with this row's own text, or undefined. */
export function rowError(
  row: DelimitedRow,
  headerLength: number,
): string | undefined {
  if (row.error) return row.error;
  if (row.cells.length !== headerLength)
    return 'This row has a different number of columns than the first row.';
  return undefined;
}

/**
 * Rows of CSV or TSV with standard double-quote escaping; a quoted cell may
 * span lines. Each row keeps its source text.
 */
export function splitDelimited(
  text: string,
  delimiter: string,
): DelimitedRow[] {
  const rows: DelimitedRow[] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  let rowStart = 0;
  const endRow = (end: number, next: number) => {
    row.push(cell);
    rows.push({ cells: row, raw: text.slice(rowStart, end) });
    row = [];
    cell = '';
    rowStart = next;
  };
  for (let i = 0; i < text.length; i++) {
    const char = text[i]!;
    if (char === '"') {
      if (quoted && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (cell === '' || quoted) quoted = !quoted;
      else cell += char;
    } else if (quoted) cell += char;
    else if (char === delimiter) {
      row.push(cell);
      cell = '';
    } else if (lineBreakLength(text, i)) {
      const lineEnd = lineBreakLength(text, i);
      endRow(i, i + lineEnd);
      i += lineEnd - 1;
    } else cell += char;
  }
  if (cell || row.length) {
    endRow(text.length, text.length);
    if (quoted) rows[rows.length - 1]!.error = 'Unclosed quoted field.';
  }
  return rows;
}

/** 2 for CRLF, 1 for a lone LF or CR, 0 for any other character. */
function lineBreakLength(text: string, at: number): number {
  if (text[at] === '\r' && text[at + 1] === '\n') return 2;
  return text[at] === '\n' || text[at] === '\r' ? 1 : 0;
}
