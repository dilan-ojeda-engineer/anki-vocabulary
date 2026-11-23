import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it } from 'vitest';
import {
  currentMapping,
  mappingIssues,
  mappingSchema,
} from '../../src/shared/mappings';
import type { MappingField } from '../../src/shared/mappings';
import { MappingService } from '../../src/server/mapping-service';
import { NoteTypeService } from '../../src/server/note-type-service';
import { noteTypeListSchema } from '../../src/shared/note-types';
import { addNoteType, fakeAnki, wordSentenceType } from '../helpers/fake-anki';
import { noteTypeServices, startApi } from '../helpers/api-server';
import { wordSentenceFields } from '../helpers/mapped-fixtures';
import { removeFolder } from '../helpers/temp';

const cleanups: (() => Promise<void>)[] = [];
afterEach(async () => {
  for (const cleanup of cleanups.splice(0)) await cleanup();
});

const names = wordSentenceType.fields;
const replace = (index: number, field: MappingField) =>
  wordSentenceFields.map((item, at) => (at === index ? field : item));

it('accepts a complete mapping and explains each broken rule', () => {
  expect(mappingIssues(names, wordSentenceFields)).toEqual([]);
  expect(mappingIssues(names, wordSentenceFields.slice(1))).toEqual([
    'Every field of the note type must be mapped once, in order.',
  ]);
  expect(
    mappingIssues(
      names,
      replace(0, { name: 'Word', role: 'target', required: false }),
    ),
  ).toEqual([expect.stringContaining('The first field (Word) must be')]);
  expect(
    mappingIssues(names, replace(0, { name: 'Word', role: 'ignored' }))[0],
  ).toContain('first field');
  expect(
    mappingIssues(
      names,
      replace(1, { name: 'Definition', role: 'target', required: true }),
    ),
  ).toEqual(['Choose at most one vocabulary target.']);
  expect(
    mappingIssues(
      names,
      replace(4, {
        name: 'Sentence audio',
        role: 'audio',
        source: 'Definition',
      }),
    ),
  ).toEqual([
    'Sentence audio must voice a vocabulary target or examples field.',
  ]);
  expect(
    mappingIssues(
      names,
      replace(4, { name: 'Sentence audio', role: 'audio', source: 'Word' }),
    ),
  ).toEqual(['Only one audio field can voice Word.']);
});

async function setup() {
  const directory = await mkdtemp(join(tmpdir(), 'mappings-'));
  cleanups.push(() => removeFolder(directory));
  const { client, state } = fakeAnki();
  const id = addNoteType(state, wordSentenceType);
  const noteTypes = new NoteTypeService(client);
  const service = new MappingService(directory, noteTypes);
  const list = noteTypeListSchema.parse(await noteTypes.list());
  const fingerprint = list.noteTypes[0]!.fingerprint;
  return { directory, client, state, id, noteTypes, service, fingerprint };
}

it('saves mappings that survive a restart, reusing the ID only for an identical mapping', async () => {
  const { directory, state, id, noteTypes, service, fingerprint } =
    await setup();
  const request = { noteTypeId: id, fingerprint, fields: wordSentenceFields };
  const first = mappingSchema.parse(await service.save(request));
  expect(first).toMatchObject({
    ankiProfile: 'Disposable',
    noteTypeId: id,
    noteTypeName: 'Word + sentence',
  });
  expect((await service.save(request)).id).toBe(first.id);
  const changed = await service.save({
    ...request,
    fields: replace(1, { name: 'Definition', role: 'text', required: false }),
  });
  expect(changed.id).not.toBe(first.id);

  const restarted = new MappingService(directory, noteTypes);
  const saved = (await restarted.list()).mappings;
  expect(saved.map((mapping) => mapping.id)).toEqual([first.id, changed.id]);
  expect(currentMapping(saved, 'Disposable', { id, fingerprint })?.id).toBe(
    changed.id,
  );
  expect((await restarted.requireCurrent(changed.id)).mapping.id).toBe(
    changed.id,
  );
  expect(
    state.calls.filter((call) => /create|update|store/.test(call)),
  ).toEqual([]);
});

it('marks a mapping stale when the note type changes, and keeps it read only', async () => {
  const { state, id, service, fingerprint } = await setup();
  const saved = await service.save({
    noteTypeId: id,
    fingerprint,
    fields: wordSentenceFields,
  });
  const model = state.models[0]!;
  model.fields = [...(model.fields as object[]), { name: 'Picture' }];
  await expect(service.requireCurrent(saved.id)).rejects.toMatchObject({
    code: 'note-type-changed',
  });
  // A save against the old fingerprint is refused too.
  await expect(
    service.save({ noteTypeId: id, fingerprint, fields: wordSentenceFields }),
  ).rejects.toMatchObject({ code: 'note-type-changed' });
  expect((await service.list()).mappings).toHaveLength(1);
});

it('refuses cloze note types and invalid mappings', async () => {
  const { state, service, fingerprint, id } = await setup();
  const cloze = addNoteType(state, {
    name: 'Cloze',
    kind: 'cloze',
    fields: ['Text'],
    templates: [
      { name: 'Cloze', questionHtml: '{{cloze:Text}}', answerHtml: '' },
    ],
  });
  await expect(
    service.save({
      noteTypeId: cloze,
      fingerprint,
      fields: [{ name: 'Text', role: 'text', required: true }],
    }),
  ).rejects.toMatchObject({ code: 'not-mappable' });
  await expect(
    service.save({
      noteTypeId: id,
      fingerprint,
      fields: wordSentenceFields.slice(0, 2),
    }),
  ).rejects.toMatchObject({ code: 'invalid' });
});

it('fails closed on a malformed mappings file', async () => {
  const { directory, service } = await setup();
  await writeFile(
    join(directory, 'mappings.json'),
    '{"version":1,"mappings":[{"id":1}]}',
  );
  await expect(service.list()).rejects.toThrow();
  expect(await readFile(join(directory, 'mappings.json'), 'utf8')).toContain(
    '"id":1',
  );
});

it('saves over HTTP only with the session token and reports why a mapping is refused', async () => {
  const { directory, client, id, fingerprint } = await setup();
  const api = await startApi({
    noteTypes: noteTypeServices(client, directory),
  });
  cleanups.push(api.stop);
  const body = { noteTypeId: id, fingerprint, fields: wordSentenceFields };
  expect((await api.send('/api/mappings', body, 'POST', false)).status).toBe(
    403,
  );
  expect(
    (await api.send('/api/mappings', { ...body, extra: true })).status,
  ).toBe(400);
  const refused = await api.send('/api/mappings', {
    ...body,
    fields: wordSentenceFields.slice(1),
  });
  expect(refused.status).toBe(400);
  expect(await refused.json()).toMatchObject({ error: 'mapping-invalid' });
  expect((await api.send('/api/mappings', body)).status).toBe(200);
  const list = (await (await api.get('/api/mappings')).json()) as {
    mappings: unknown[];
  };
  expect(list.mappings).toHaveLength(1);
});
