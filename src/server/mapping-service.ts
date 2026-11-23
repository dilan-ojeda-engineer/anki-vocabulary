import { randomUUID } from 'node:crypto';
import { latestMapping, mappingIssues } from '../shared/mappings';
import type {
  Mapping,
  MappingList,
  SaveMappingRequest,
} from '../shared/mappings';
import { withDatabase, writeDatabase } from './database';
import { insertStructure, readStructures } from './structure-rows';
import { noteTypeFingerprint, toNoteTypeInfo } from './note-type-service';
import type { NoteTypeService } from './note-type-service';

export class MappingError extends Error {
  constructor(
    readonly code:
      'not-mappable' | 'note-type-changed' | 'invalid' | 'not-found',
    message: string,
  ) {
    super(message);
    this.name = 'MappingError';
  }
}

/**
 * Saved structure versions of the owner's note types, in the database. A
 * changed structure is saved under a new ID; old versions are kept, read
 * only, for the cards and receipts that use them. Reads Anki only.
 */
export class MappingService {
  constructor(
    private readonly directory: string,
    private readonly noteTypes: NoteTypeService,
  ) {}

  async list(): Promise<MappingList> {
    return { mappings: this.read() };
  }

  async get(id: string): Promise<Mapping> {
    const mapping = this.read().find((item) => item.id === id);
    if (!mapping) throw new MappingError('not-found', 'Structure not found.');
    return mapping;
  }

  /**
   * The mapping with its note type as Anki has it now. Throws when the
   * mapping is stale, so stale mappings are never used to approve or deliver.
   */
  async requireCurrent(id: string) {
    const mapping = await this.get(id);
    const { profile, noteType } = await this.noteTypes.detail(
      mapping.noteTypeId,
    );
    if (
      profile !== mapping.ankiProfile ||
      noteTypeFingerprint(noteType) !== mapping.fingerprint
    )
      throw new MappingError(
        'note-type-changed',
        'The note type changed in Anki. Review its structure and save it again first.',
      );
    return { mapping, noteType };
  }

  async save(input: SaveMappingRequest): Promise<Mapping> {
    const { profile, noteType } = await this.noteTypes.detail(input.noteTypeId);
    const info = toNoteTypeInfo(noteType);
    if (info.support !== 'mappable')
      throw new MappingError('not-mappable', 'This note type cannot be used.');
    if (info.fingerprint !== input.fingerprint)
      throw new MappingError(
        'note-type-changed',
        'The note type changed in Anki while you were editing its structure. Reload and review it again.',
      );
    const issues = mappingIssues(info.fields, input.fields);
    if (issues.length) throw new MappingError('invalid', issues.join(' '));
    return writeDatabase(this.directory, (db) => {
      const latest = latestMapping(readStructures(db), profile, noteType.id);
      if (
        latest &&
        latest.fingerprint === info.fingerprint &&
        JSON.stringify(latest.fields) === JSON.stringify(input.fields)
      )
        return latest;
      const mapping: Mapping = {
        id: randomUUID(),
        name: noteType.name,
        ankiProfile: profile,
        noteTypeId: noteType.id,
        noteTypeName: noteType.name,
        fingerprint: info.fingerprint,
        fields: input.fields,
        templates: info.templates.map((template) => template.name),
        savedAt: new Date().toISOString(),
      };
      insertStructure(db, mapping);
      return mapping;
    });
  }

  private read(): Mapping[] {
    return withDatabase(this.directory, readStructures);
  }
}
