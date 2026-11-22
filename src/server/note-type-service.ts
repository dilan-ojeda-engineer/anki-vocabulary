import { createHash } from 'node:crypto';
import { z } from 'zod';
import type { AnkiReadClient } from './anki-status';
import {
  collectionSchema,
  entitySummarySchema,
  noteTypeSchema,
} from '../integrations/anki/schemas';
import { noteTypeListSchema } from '../shared/note-types';
import type { NoteTypeInfo, NoteTypeList } from '../shared/note-types';
import { layoutV1, layoutV2 } from './anki-template';

/** The full note type, including template HTML and CSS. Stays on the server. */
export const noteTypeDetailSchema = noteTypeSchema.extend({
  css: z.string(),
});
export type NoteTypeDetail = z.infer<typeof noteTypeDetailSchema>;

export class NoteTypeError extends Error {
  constructor(readonly code: 'anki-unavailable' | 'not-found') {
    super(code);
    this.name = 'NoteTypeError';
  }
}

/**
 * SHA-256 of the canonical structure (MAPPED_NOTE_TYPES.md): kind, field names
 * in order, and template names and HTML in order. CSS and names are excluded,
 * so restyling or renaming a note type never makes its mapping stale.
 */
export function noteTypeFingerprint(noteType: NoteTypeDetail): string {
  const canonical = JSON.stringify({
    kind: noteType.kind,
    fields: noteType.fields.map((field) => field.name),
    templates: noteType.templates.map((template) => ({
      name: template.name,
      questionHtml: template.questionHtml,
      answerHtml: template.answerHtml,
    })),
  });
  return createHash('sha256').update(canonical).digest('hex');
}

const builtInPrefixes = [layoutV1.modelPrefix, layoutV2.modelPrefix];

function support(noteType: NoteTypeDetail): NoteTypeInfo['support'] {
  if (builtInPrefixes.some((prefix) => noteType.name.startsWith(prefix)))
    return 'built-in';
  return noteType.kind === 'cloze' ? 'unsupported' : 'mappable';
}

export function toNoteTypeInfo(noteType: NoteTypeDetail): NoteTypeInfo {
  return {
    id: noteType.id,
    name: noteType.name,
    kind: noteType.kind,
    support: support(noteType),
    fields: noteType.fields.map((field) => field.name),
    templates: noteType.templates.map((template) => ({ name: template.name })),
    fingerprint: noteTypeFingerprint(noteType),
  };
}

/** Reads note types from Anki. Read only: never writes notes, models, or media. */
export class NoteTypeService {
  constructor(private readonly anki: AnkiReadClient) {}

  async list(): Promise<NoteTypeList> {
    return this.connected(async (session, profile) => {
      const listed = await this.anki.call(
        'noteTypes.list',
        { session },
        z.array(entitySummarySchema),
      );
      // One at a time: AnkiConnect refuses connections past a small backlog.
      const details: NoteTypeDetail[] = [];
      for (const summary of listed)
        details.push(await this.get(session, summary.id));
      return noteTypeListSchema.parse({
        profile,
        noteTypes: details
          .map(toNoteTypeInfo)
          .sort((left, right) => left.name.localeCompare(right.name)),
      });
    });
  }

  /** One note type with its templates and CSS, for preview and mapping. */
  async detail(
    id: string,
  ): Promise<{ profile: string; noteType: NoteTypeDetail }> {
    return this.connected(async (session, profile) => ({
      profile,
      noteType: await this.get(session, id),
    }));
  }

  private async get(session: string, id: string): Promise<NoteTypeDetail> {
    const noteType = await this.anki.call(
      'noteTypes.get',
      { noteType: { id }, session },
      noteTypeDetailSchema.nullable(),
    );
    if (!noteType || noteType.id !== id) throw new NoteTypeError('not-found');
    return noteType;
  }

  private async connected<T>(
    work: (session: string, profile: string) => Promise<T>,
  ): Promise<T> {
    let collection: z.infer<typeof collectionSchema>;
    try {
      collection = await this.anki.call('collection.get', {}, collectionSchema);
    } catch {
      throw new NoteTypeError('anki-unavailable');
    }
    try {
      return await work(collection.session, collection.profile);
    } catch (error) {
      if (error instanceof NoteTypeError) throw error;
      throw new NoteTypeError('anki-unavailable');
    }
  }
}
