import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { tamper } from '../helpers/database';
import { afterEach, expect, it } from 'vitest';
import {
  currentMapping,
  mappingIssues,
  mappingSchema,
} from '../../src/shared/mappings';
import type { MappingField } from '../../src/shared/mappings';
import { MappingService } from '../../src/server/mapping-service';
import {
  changeRow,
  describeField,
  initialRows,
} from '../../src/web/src/mappingDraft';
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

const plain = (name: string, required = false): MappingField => ({
  name,
  required,
  needsAudio: false,
  soundField: null,
});

it('accepts a complete structure and explains each broken rule', () => {
  expect(mappingIssues(names, wordSentenceFields)).toEqual([]);
  expect(mappingIssues(names, wordSentenceFields.slice(1))).toEqual([
    'Every field of the note type must be listed once, in order.',
  ]);
  expect(
    mappingIssues(
      names,
      replace(0, { ...wordSentenceFields[0]!, required: false }),
    ),
  ).toEqual([
    expect.stringContaining('The first field (Word) must be required'),
  ]);
  // The first field can't put its sound in itself.
  expect(
    mappingIssues(
      names,
      replace(0, { ...wordSentenceFields[0]!, soundField: null }),
    ),
  ).toEqual([
    "The first field's sound must go in another field, not in Word itself, so its text stays plain for Anki's duplicate check. If no field is free, add one to the note type in Anki.",
  ]);
  // Another field can: Sentence keeps its sound after its text.
  expect(
    mappingIssues(
      names,
      replace(2, { ...wordSentenceFields[2]!, soundField: null }),
    ),
  ).toEqual([]);
  // A sound field can't be required or need audio itself.
  expect(mappingIssues(names, replace(3, plain('Word audio', true)))).toEqual([
    "Word audio holds Word's sound, so it can't be required or need audio.",
  ]);
  // Two fields can't share one sound field.
  expect(
    mappingIssues(
      names,
      replace(2, { ...wordSentenceFields[2]!, soundField: 'Word audio' }),
    ),
  ).toEqual(["Word audio can hold only one field's sound."]);
  // The sound goes into a real, different field.
  expect(
    mappingIssues(
      names,
      replace(2, { ...wordSentenceFields[2]!, soundField: 'Sentence' }),
    ),
  ).toEqual(["Choose where Sentence's sound goes."]);
  expect(
    mappingIssues(
      names,
      replace(1, { ...plain('Definition', true), soundField: 'Notes' }),
    ),
  ).toEqual(["Definition doesn't need audio, so its sound can't go anywhere."]);
  // The first field can't hold another field's sound.
  expect(
    mappingIssues(
      names,
      replace(2, { ...wordSentenceFields[2]!, soundField: 'Word' }),
    ),
  ).toEqual(expect.arrayContaining([expect.stringContaining('first field')]));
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
    fields: replace(1, plain('Definition')),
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
      fields: [plain('Text', true)],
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

it('fails closed on a damaged saved structure', async () => {
  const { directory, service, id, fingerprint } = await setup();
  await service.save({
    noteTypeId: id,
    fingerprint,
    fields: wordSentenceFields,
  });
  tamper(directory, "UPDATE note_type_structures SET fingerprint = 'damaged'");
  await expect(service.list()).rejects.toThrow();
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

it('keeps settings by field name and clears a field that starts holding sound', () => {
  const previous = mappingSchema.parse({
    id: crypto.randomUUID(),
    name: 'Word + sentence',
    ankiProfile: 'Disposable',
    noteTypeId: '1',
    noteTypeName: 'Word + sentence',
    fingerprint: 'f'.repeat(64),
    fields: wordSentenceFields,
    templates: ['Recognition'],
    savedAt: new Date().toISOString(),
  });
  // A field added in Anki starts unticked; the others keep their settings.
  const rows = initialRows([...names, 'Picture'], previous);
  expect(rows.slice(0, -1)).toEqual(wordSentenceFields);
  expect(rows.at(-1)).toEqual(plain('Picture'));
  // Choosing Picture for Definition's sound makes Picture sound only.
  const required = changeRow(rows, 6, plain('Picture', true));
  const voiced = changeRow(required, 1, {
    ...plain('Definition', true),
    needsAudio: true,
    soundField: 'Picture',
  });
  expect(voiced[6]).toEqual(plain('Picture'));
  expect(mappingIssues([...names, 'Picture'], voiced)).toEqual([]);
  // Unticking Needs audio forgets where the sound went.
  expect(changeRow(voiced, 1, { ...voiced[1]!, needsAudio: false })[1]).toEqual(
    plain('Definition', true),
  );
  expect(describeField(voiced[6]!, voiced)).toBe("holds Definition's sound");
  expect(describeField(voiced[2]!, voiced)).toBe(
    'optional, needs audio, sound goes in Sentence audio',
  );
});
