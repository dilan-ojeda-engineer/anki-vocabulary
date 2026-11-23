import { withDatabase } from '../../src/server/database';

type Value = string | number | null | Uint8Array;

/** Reads rows from a test folder's database. */
export function sql(dataDirectory: string, query: string, ...params: Value[]) {
  return withDatabase(dataDirectory, (db) =>
    db.prepare(query).all(...params),
  ) as Record<string, unknown>[];
}

/**
 * Changes a test folder's database directly, to simulate damage. Foreign keys
 * are off for the statement, as a file deleted on disk would ignore them.
 */
export function tamper(
  dataDirectory: string,
  query: string,
  ...params: Value[]
) {
  withDatabase(dataDirectory, (db) => {
    db.exec('PRAGMA foreign_keys = OFF');
    try {
      db.prepare(query).run(...params);
    } finally {
      db.exec('PRAGMA foreign_keys = ON');
    }
  });
}
