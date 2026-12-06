import { DatabaseSync } from 'node:sqlite';
import { existsSync, mkdirSync, renameSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { migrations } from './database-schema';
import { importNoteTypeFiles, noteTypeFiles } from './note-type-import';

/** All app data lives in this file in the data folder (docs/DATABASE.md). */
export const databaseFile = 'app.db';

export type Database = DatabaseSync;

/**
 * Stores under `audio/` and `delivery/` receive their own folder; the
 * database sits in the data folder one level up.
 */
export function dataRootOf(storeDirectory: string): string {
  return dirname(storeDirectory);
}

// One connection per data folder, kept open: opening the file costs far more
// than the work itself. The server closes them when it stops.
const connections = new Map<string, Database>();

function open(folder: string): Database {
  const dataDirectory = resolve(folder);
  const existing = connections.get(dataDirectory);
  if (existing) return existing;
  mkdirSync(dataDirectory, { recursive: true });
  const db = new DatabaseSync(join(dataDirectory, databaseFile));
  try {
    db.exec('PRAGMA journal_mode = WAL');
    db.exec('PRAGMA synchronous = NORMAL');
    db.exec('PRAGMA foreign_keys = ON');
    db.exec('PRAGMA busy_timeout = 5000');
    migrate(db, dataDirectory);
  } catch (error) {
    db.close();
    throw error;
  }
  connections.set(dataDirectory, db);
  return db;
}

/** Runs work against the data folder's database, migrating it on first use. */
export function withDatabase<T>(
  dataDirectory: string,
  work: (db: Database) => T,
): T {
  return work(open(dataDirectory));
}

/** Closes the data folder's connection, so the folder can be moved or deleted. */
export function closeDatabase(folder: string) {
  const dataDirectory = resolve(folder);
  connections.get(dataDirectory)?.close();
  connections.delete(dataDirectory);
}

export function closeAllDatabases() {
  for (const dataDirectory of [...connections.keys()])
    closeDatabase(dataDirectory);
}

/** Runs work in one write transaction; any error rolls everything back. */
export function transaction<T>(db: Database, work: () => T): T {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = work();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

/** Shorthand: one write transaction. */
export function writeDatabase<T>(
  dataDirectory: string,
  work: (db: Database) => T,
): T {
  return withDatabase(dataDirectory, (db) => transaction(db, () => work(db)));
}

/** The earlier JSON files a migration imports, by migration index. */
const imports = new Map([
  [1, { run: importNoteTypeFiles, files: noteTypeFiles }],
]);

/** Renames imported files to `<name>.imported`, so they are kept but not read again. */
function keepAsBackup(
  dataDirectory: string,
  files: Readonly<Record<string, string>>,
) {
  for (const name of Object.values(files)) {
    const path = join(dataDirectory, name);
    if (existsSync(path)) renameSync(path, `${path}.imported`);
  }
}

function migrate(db: Database, dataDirectory: string) {
  const { user_version: version } = db.prepare('PRAGMA user_version').get() as {
    user_version: number;
  };
  if (version > migrations.length)
    throw new Error('The data was saved by a newer version of the app.');
  for (let next = version; next < migrations.length; next++) {
    const step = imports.get(next);
    const imported = transaction(db, () => {
      db.exec(migrations[next]!);
      const found = step ? step.run(db, dataDirectory) : false;
      db.exec(`PRAGMA user_version = ${next + 1}`);
      return found;
    });
    // Renamed only once the import is committed, so a failure keeps them.
    if (step && imported) keepAsBackup(dataDirectory, step.files);
  }
}

/** Reads one setting, or null. */
export function readSetting(db: Database, key: string): string | null {
  const row = db
    .prepare('SELECT value FROM settings WHERE key = ?')
    .get(key) as { value: string } | undefined;
  return row?.value ?? null;
}

export function writeSetting(db: Database, key: string, value: string) {
  db.prepare(
    `INSERT INTO settings (key, value) VALUES (?, ?)
     ON CONFLICT (key) DO UPDATE SET value = excluded.value`,
  ).run(key, value);
}

/** SQLite stores booleans as 0 or 1. */
export const flag = (value: boolean) => (value ? 1 : 0);
