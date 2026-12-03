export interface CsvColumn<T> {
  header: string;
  key: keyof T;
  numeric?: boolean;
}

const FORMULA_PREFIX_RE = /^[=+\-@\t\r]/;
const RFC4180_NEEDS_QUOTES_RE = /[",\r\n]/;

/**
 * Escapes a single CSV cell per RFC 4180 and neutralises Excel formula injection on non-numeric cells.
 */
export function escapeCsvCell(
  value: string | number | null | undefined,
  numeric = false,
): string {
  if (value === null || value === undefined) {
    return '';
  }

  let text = String(value);
  if (!numeric && FORMULA_PREFIX_RE.test(text)) {
    text = `'${text}`;
  }

  if (RFC4180_NEEDS_QUOTES_RE.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

/**
 * Serialises columns and rows into RFC 4180 CSV (CRLF line endings).
 */
export function toCsv<T extends object>(
  columns: ReadonlyArray<CsvColumn<T>>,
  rows: ReadonlyArray<T>,
): string {
  const headerLine = columns.map((col) => escapeCsvCell(col.header, false)).join(',');
  const dataLines = rows.map((row) =>
    columns
      .map((col) => {
        const raw = row[col.key];
        const cellVal =
          raw === null || raw === undefined
            ? ''
            : typeof raw === 'number' || typeof raw === 'string'
              ? raw
              : String(raw);
        return escapeCsvCell(cellVal, Boolean(col.numeric));
      })
      .join(','),
  );
  return [headerLine, ...dataLines].join('\r\n');
}
