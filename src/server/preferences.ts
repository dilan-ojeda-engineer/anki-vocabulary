import { preferencesSchema } from '../shared/preferences';
import type { Preferences, PreferencesUpdate } from '../shared/preferences';
import {
  readSetting,
  withDatabase,
  writeDatabase,
  writeSetting,
} from './database';

const keys = { importFormat: 'import.format', lastDeck: 'deck.last' } as const;

/** Preferences kept in the settings table. */
export class PreferencesStore {
  constructor(private readonly dataDirectory: string) {}

  read(): Preferences {
    return withDatabase(this.dataDirectory, (db) =>
      preferencesSchema.parse({
        importFormat: readSetting(db, keys.importFormat),
        lastDeck: readSetting(db, keys.lastDeck),
      }),
    );
  }

  update(change: PreferencesUpdate): Preferences {
    writeDatabase(this.dataDirectory, (db) => {
      for (const [name, value] of Object.entries(change))
        if (value !== undefined)
          writeSetting(db, keys[name as keyof typeof keys], value);
    });
    return this.read();
  }
}
