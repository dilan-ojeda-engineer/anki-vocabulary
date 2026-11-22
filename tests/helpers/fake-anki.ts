import { createHash } from 'node:crypto';
import { z } from 'zod';
import { AnkiConnectClient } from '../../src/integrations/anki/client';

const noteTypeRef = z.object({ id: z.string() });
type FakeNote = {
  id: string;
  noteType: { id: string; name: string };
  fields: Record<string, string>;
  tags: string[];
  cardIds: string[];
  modifiedAt: string;
};
export function fakeAnki() {
  const state = {
    session: 'session-one',
    profile: 'Disposable',
    lost: 'none' as 'none' | 'before' | 'after',
    lostUpdate: 'none' as 'none' | 'before' | 'after',
    updateCount: 0,
    patches: [] as Record<string, string>[],
    cardFlags: 0,
    studied: false,
    changeCardOnUpdate: false,
    updateAvailable: true,
    editorConflictOnUpdate: false,
    duplicates: false,
    unavailable: false,
    disconnectDuringMedia: false,
    /** Note types in creation order; ids start at 10. */
    models: [] as Record<string, unknown>[],
    /** The most recently created note type. */
    get model(): Record<string, unknown> | null {
      return this.models.at(-1) ?? null;
    },
    notes: [] as FakeNote[],
    media: new Map<string, string>(),
    operations: new Map<string, unknown>(),
    calls: [] as string[],
  };
  const fetcher: typeof fetch = async (_url, init) => {
    if (state.unavailable) throw new Error('fake-disconnected');
    const request = z
      .object({
        id: z.number(),
        method: z.string(),
        params: z.record(z.string(), z.unknown()),
      })
      .parse(JSON.parse(String(init?.body)));
    const { method, params } = request;
    state.calls.push(method);
    let result: unknown;
    const reply = (value: unknown) =>
      new Response(
        JSON.stringify({ jsonrpc: '2.0', id: request.id, result: value }),
        { headers: { 'Content-Type': 'application/json' } },
      );
    const failure = (type: string) =>
      new Response(
        JSON.stringify({
          jsonrpc: '2.0',
          id: request.id,
          error: { code: -32000, message: 'Fake failure', data: { type } },
        }),
      );
    if (params.session && params.session !== state.session)
      return failure('collectionChanged');
    switch (method) {
      case 'api.describe':
        result = {
          apiMajor: 1,
          ankiVersion: 'fake',
          methods: [
            'collection.get',
            'decks.list',
            'noteTypes.list',
            'noteTypes.get',
            'noteTypes.create',
            'notes.search',
            'notes.get',
            'notes.create',
            ...(state.updateAvailable ? ['notes.update'] : []),
            'cards.get',
            'media.get',
            'media.store',
            'operations.get',
          ].map((name) => ({ name, available: true, reason: null })),
        };
        break;
      case 'collection.get':
        result = {
          profile: state.profile,
          session: state.session,
          scheduler: 'fsrs',
        };
        break;
      case 'decks.list':
        result = [
          { id: '2', name: 'English::Test', kind: 'normal', presetId: '1' },
          { id: '3', name: 'Other', kind: 'normal', presetId: '1' },
        ];
        break;
      case 'noteTypes.list':
        result = state.models.map((model) => ({
          id: model.id,
          name: model.name,
        }));
        break;
      case 'noteTypes.get': {
        const { id } = noteTypeRef.parse(params.noteType);
        result = state.models.find((model) => model.id === id) ?? null;
        break;
      }
      case 'noteTypes.create': {
        const model: Record<string, unknown> = {
          ...params,
          id: String(10 + state.models.length),
          templates: (params.templates as object[]).map((template) => ({
            ...template,
            deck: null,
          })),
        };
        delete model.session;
        state.models.push(model);
        result = model;
        break;
      }
      case 'notes.search': {
        const tagged = /^"note:((?:[^"\\]|\\.)*)" tag:(\S+)$/.exec(
          String(params.query),
        );
        if (tagged) {
          const name = tagged[1]!.replace(/\\(.)/g, '$1');
          const tag = tagged[2]!.toLowerCase();
          // Like Anki: case-insensitive, and child tags match too.
          const ids = state.notes
            .filter(
              (note) =>
                note.noteType.name === name &&
                note.tags.some(
                  (item) =>
                    item.toLowerCase() === tag ||
                    item.toLowerCase().startsWith(`${tag}::`),
                ),
            )
            .map((note) => note.id);
          result = {
            ids: ids.slice(0, 2),
            nextCursor: ids.length > 2 ? 'more' : null,
          };
          break;
        }
        const source = String(params.query).slice('AvSourceId:'.length);
        const found = state.notes.filter(
          (note) => note.fields.AvSourceId === source,
        );
        result = {
          ids:
            state.duplicates && found[0]
              ? [found[0].id, found[0].id]
              : found.map((note) => note.id),
          nextCursor: null,
        };
        break;
      }
      case 'notes.get':
        result = state.notes.find((note) => note.id === params.id);
        break;
      case 'notes.create': {
        const lost = state.lost;
        state.lost = 'none';
        if (lost === 'before') throw new Error('response lost before commit');
        const id = String(100 + state.notes.length);
        const cardId = String(200 + state.notes.length);
        const { id: modelId } = noteTypeRef.parse(params.noteType);
        const model = state.models.find((item) => item.id === modelId);
        if (!model) return failure('notFound');
        // One card per template; the first ID keeps the older single-card numbering.
        const templateCount = Array.isArray(model.templates)
          ? model.templates.length
          : 1;
        const cardIds = [
          cardId,
          ...Array.from({ length: templateCount - 1 }, (_, index) =>
            String(9000 + state.notes.length * 10 + index),
          ),
        ];
        const fields = z.record(z.string(), z.string()).parse(params.fields);
        // Like Anki: refuse a duplicate first field within the note type.
        const firstField = Array.isArray(model.fields)
          ? z.object({ name: z.string() }).safeParse(model.fields[0]).data?.name
          : undefined;
        if (
          firstField !== undefined &&
          state.notes.some(
            (other) =>
              other.noteType.id === modelId &&
              other.fields[firstField] === fields[firstField],
          )
        )
          return failure('validationFailed');
        const note: FakeNote = {
          id,
          noteType: { id: modelId, name: String(model.name) },
          fields,
          tags: z.array(z.string()).parse(params.tags ?? []),
          cardIds,
          modifiedAt: '2026-11-03T00:00:00Z',
        };
        state.notes.push(note);
        if (lost === 'after') throw new Error('response lost after commit');
        result = { noteId: id, cardIds };
        break;
      }
      case 'cards.get': {
        const note = state.notes.find((note) =>
          note.cardIds.includes(String(params.id)),
        )!;
        result = {
          id: params.id,
          noteId: note.id,
          deck: { id: '2', name: 'English::Test' },
          homeDeck: null,
          templateIndex: 0,
          flags: state.cardFlags,
          modifiedAt: 'now',
          scheduling: {
            type: state.studied ? 'review' : 'new',
            queue: state.studied ? 'review' : 'new',
            due: state.studied
              ? { kind: 'day', day: 42 }
              : { kind: 'position', position: 1 },
            intervalDays: state.studied ? 17 : 0,
            learningIntervalSeconds: null,
            remainingSteps: 0,
            repetitions: state.studied ? 5 : 0,
            lapses: 0,
            sm2EasePermille: 2500,
            fsrsMemory: null,
            desiredRetention: null,
          },
        };
        break;
      }
      case 'notes.update': {
        if (state.editorConflictOnUpdate) return failure('editorConflict');
        const lost = state.lostUpdate;
        state.lostUpdate = 'none';
        if (lost === 'before')
          throw new Error('response lost before update commit');
        const note = state.notes.find((item) => item.id === params.id);
        if (!note) return failure('notFound');
        const patch = z
          .object({ fields: z.record(z.string(), z.string()) })
          .parse(params.patch);
        state.patches.push(patch.fields);
        state.updateCount++;
        Object.assign(note.fields, patch.fields);
        note.modifiedAt = `update-${state.updateCount}`;
        if (state.changeCardOnUpdate) state.cardFlags++;
        if (lost === 'after')
          throw new Error('response lost after update commit');
        result = note;
        break;
      }
      case 'media.get':
        if (!state.media.has(String(params.filename)))
          return failure('notFound');
        result = {
          filename: params.filename,
          data: state.media.get(String(params.filename)),
        };
        break;
      case 'media.store': {
        const filename = String(params.filename);
        if (state.media.has(filename)) return failure('conflict');
        const data = z.object({ data: z.string() }).parse(params.source).data;
        state.media.set(filename, data);
        if (state.disconnectDuringMedia) {
          state.disconnectDuringMedia = false;
          state.unavailable = true;
        }
        const operationId = `op${state.operations.size}`;
        state.operations.set(operationId, {
          filename,
          status: 'stored',
          sha256: createHash('sha256')
            .update(Buffer.from(data, 'base64'))
            .digest('hex'),
        });
        result = { operationId, method: 'media.store', session: state.session };
        break;
      }
      case 'operations.get':
        result = {
          operationId: params.operationId,
          method: 'media.store',
          session: state.session,
          state: 'succeeded',
          result: state.operations.get(String(params.operationId)),
        };
        break;
      default:
        throw new Error(`Unexpected fake method ${method}`);
    }
    return reply(result);
  };
  return {
    state,
    client: new AnkiConnectClient('http://127.0.0.1:8765/api/v1', fetcher),
  };
}
export function wave(seed = 0) {
  const b = Buffer.alloc(46);
  b.write('RIFF');
  b.writeUInt32LE(38, 4);
  b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(8000, 24);
  b.writeUInt32LE(16000, 28);
  b.writeUInt16LE(2, 32);
  b.writeUInt16LE(16, 34);
  b.write('data', 36);
  b.writeUInt32LE(2, 40);
  b.writeInt16LE(seed, 44);
  return b;
}

/** A user-owned note type, as Anki returns it from noteTypes.get. */
export type FakeNoteType = {
  name: string;
  kind?: 'normal' | 'cloze';
  fields: string[];
  templates: { name: string; questionHtml: string; answerHtml: string }[];
  css?: string;
};

/** Adds a note type the user created in Anki; returns its ID. */
export function addNoteType(
  state: ReturnType<typeof fakeAnki>['state'],
  noteType: FakeNoteType,
): string {
  const id = String(10 + state.models.length);
  state.models.push({
    id,
    name: noteType.name,
    kind: noteType.kind ?? 'normal',
    fields: noteType.fields.map((name) => ({ name })),
    templates: noteType.templates.map((template) => ({
      ...template,
      deck: null,
    })),
    css: noteType.css ?? '.card { font-family: Arial; }',
    sortField: noteType.fields[0],
  });
  return id;
}

/** A two-template note type used by the mapped note-type tests. */
export const wordSentenceType: FakeNoteType = {
  name: 'Word + sentence',
  fields: [
    'Word',
    'Definition',
    'Sentence',
    'Word audio',
    'Sentence audio',
    'Notes',
  ],
  templates: [
    {
      name: 'Recognize',
      questionHtml: '<div class="word">{{Word}}</div>{{Word audio}}',
      answerHtml:
        '{{FrontSide}}<hr id="answer">{{Definition}}<p>{{Sentence}}</p>{{Sentence audio}}',
    },
    {
      name: 'Recall',
      questionHtml: '{{#Definition}}{{Definition}}{{/Definition}}',
      answerHtml: '{{FrontSide}}<hr id="answer">{{Word}}',
    },
  ],
  css: '.card { font-family: Georgia; color: #123456; } .word { font-size: 28px; }',
};
