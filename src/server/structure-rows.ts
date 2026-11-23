import { mappingSchema } from '../shared/mappings';
import type { Mapping } from '../shared/mappings';
import { flag } from './database';
import type { Database } from './database';

/** Every saved structure version, oldest first; a malformed row fails closed. */
export function readStructures(db: Database): Mapping[] {
  const structures = db
    .prepare('SELECT * FROM note_type_structures ORDER BY saved_at, rowid')
    .all() as Record<string, unknown>[];
  const fields = db.prepare(
    'SELECT * FROM structure_fields WHERE structure_id = ? ORDER BY position',
  );
  const templates = db.prepare(
    'SELECT name FROM structure_templates WHERE structure_id = ? ORDER BY position',
  );
  return structures.map((row) =>
    mappingSchema.parse({
      id: row.id,
      name: row.note_type_name,
      ankiProfile: row.anki_profile,
      noteTypeId: row.note_type_id,
      noteTypeName: row.note_type_name,
      fingerprint: row.fingerprint,
      fields: (fields.all(row.id as string) as Record<string, unknown>[]).map(
        (field) => ({
          name: field.name,
          required: field.required === 1,
          needsAudio: field.needs_audio === 1,
          soundField: field.sound_field,
        }),
      ),
      templates: (templates.all(row.id as string) as { name: string }[]).map(
        (template) => template.name,
      ),
      savedAt: row.saved_at,
    }),
  );
}

/** Saves a new structure version; versions are never changed afterwards. */
export function insertStructure(db: Database, mapping: Mapping) {
  db.prepare(
    `INSERT INTO note_type_structures (id, anki_profile, note_type_id,
       note_type_name, fingerprint, saved_at) VALUES (?, ?, ?, ?, ?, ?)`,
  ).run(
    mapping.id,
    mapping.ankiProfile,
    mapping.noteTypeId,
    mapping.noteTypeName,
    mapping.fingerprint,
    mapping.savedAt,
  );
  const field = db.prepare(
    `INSERT INTO structure_fields (structure_id, position, name, required,
       needs_audio, sound_field) VALUES (?, ?, ?, ?, ?, ?)`,
  );
  mapping.fields.forEach((item, position) =>
    field.run(
      mapping.id,
      position,
      item.name,
      flag(item.required),
      flag(item.needsAudio),
      item.soundField,
    ),
  );
  const template = db.prepare(
    'INSERT INTO structure_templates (structure_id, position, name) VALUES (?, ?, ?)',
  );
  mapping.templates.forEach((name, position) =>
    template.run(mapping.id, position, name),
  );
}
