import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import {
  latestMapping,
  mappingIssues,
  mappingsFileSchema,
} from '../shared/mappings';
import type {
  Mapping,
  MappingList,
  SaveMappingRequest,
} from '../shared/mappings';
import { readJsonFile, SerialQueue, writeJsonFile } from './json-file';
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
 * Saved field mappings in the workspace folder (mappings.json). A changed
 * mapping is saved under a new ID; old mappings are kept, read only.
 * Reads Anki only.
 */
export class MappingService {
  private readonly queue = new SerialQueue();
  private readonly path: string;

  constructor(
    directory: string,
    private readonly noteTypes: NoteTypeService,
  ) {
    this.path = join(directory, 'mappings.json');
  }

  async list(): Promise<MappingList> {
    return { mappings: (await this.read()).mappings };
  }

  async get(id: string): Promise<Mapping> {
    const mapping = (await this.read()).mappings.find((item) => item.id === id);
    if (!mapping) throw new MappingError('not-found', 'Mapping not found.');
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
        'The note type changed in Anki. Save a new mapping for it first.',
      );
    return { mapping, noteType };
  }

  async save(input: SaveMappingRequest): Promise<Mapping> {
    const { profile, noteType } = await this.noteTypes.detail(input.noteTypeId);
    const info = toNoteTypeInfo(noteType);
    if (info.support !== 'mappable')
      throw new MappingError(
        'not-mappable',
        'This note type cannot be mapped.',
      );
    if (info.fingerprint !== input.fingerprint)
      throw new MappingError(
        'note-type-changed',
        'The note type changed in Anki while you were mapping it. Reload and review the mapping again.',
      );
    const issues = mappingIssues(info.fields, input.fields);
    if (issues.length) throw new MappingError('invalid', issues.join(' '));
    return this.queue.run(async () => {
      const file = await this.read();
      const latest = latestMapping(file.mappings, profile, noteType.id);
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
      await writeJsonFile(
        this.path,
        mappingsFileSchema.parse({
          version: 1,
          mappings: [...file.mappings, mapping],
        }),
      );
      return mapping;
    });
  }

  private read() {
    return readJsonFile(this.path, mappingsFileSchema, {
      version: 1,
      mappings: [],
    });
  }
}
