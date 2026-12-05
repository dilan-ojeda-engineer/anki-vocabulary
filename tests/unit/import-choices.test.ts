import { expect, it } from 'vitest';
import type { Mapping } from '../../src/shared/mappings';
import type { NoteTypeInfo } from '../../src/shared/note-types';
import { importChoices } from '../../src/web/src/noteTypeStatus';

const print = (digit: string) => digit.repeat(64);

function noteType(
  id: string,
  name: string,
  support: NoteTypeInfo['support'] = 'mappable',
  fingerprint = print('a'),
): NoteTypeInfo {
  return {
    id,
    name,
    kind: support === 'unsupported' ? 'cloze' : 'normal',
    support,
    fields: ['Front', 'Back'],
    templates: [{ name: 'Card 1' }],
    fingerprint,
  };
}

function structure(id: string, noteTypeId: string, fingerprint: string) {
  return {
    id,
    name: 'Structure',
    ankiProfile: 'User 1',
    noteTypeId,
    noteTypeName: 'Any',
    fingerprint,
    fields: [
      { name: 'Front', required: true, needsAudio: false, soundField: null },
      { name: 'Back', required: false, needsAudio: false, soundField: null },
    ],
    templates: ['Card 1'],
    savedAt: '2026-12-04T00:00:00.000Z',
  } satisfies Mapping;
}

const uuid = (digit: string) =>
  `${digit.repeat(8)}-0000-4000-8000-000000000000`;

it('offers only note types whose structure matches Anki today', () => {
  const list = {
    profile: 'User 1',
    noteTypes: [
      noteType('1', 'English Coach', 'built-in'),
      noteType('2', 'Cloze', 'unsupported'),
      noteType('3', 'Basic'),
      noteType('4', 'Vocab'),
      noteType('5', 'Phrases', 'mappable', print('b')),
    ],
  };
  const mappings = [
    // Vocab: saved for the note type as it is now.
    structure(uuid('1'), '4', print('a')),
    // Phrases: saved before it changed in Anki.
    structure(uuid('2'), '5', print('a')),
  ];

  expect(
    importChoices(list, mappings).map((choice) => [
      choice.name,
      choice.status,
      choice.mapping?.id ?? null,
    ]),
  ).toEqual([
    ['Cloze', 'unsupported', null],
    ['Basic', 'unmapped', null],
    ['Vocab', 'mapped', uuid('1')],
    ['Phrases', 'stale', null],
  ]);
});

it('ignores structures saved for another Anki profile', () => {
  const list = { profile: 'User 2', noteTypes: [noteType('4', 'Vocab')] };
  const [choice] = importChoices(list, [structure(uuid('1'), '4', print('a'))]);
  expect(choice).toMatchObject({ status: 'unmapped', mapping: null });
});

it('uses the newest structure when several match', () => {
  const list = { profile: 'User 1', noteTypes: [noteType('4', 'Vocab')] };
  const [choice] = importChoices(list, [
    structure(uuid('1'), '4', print('a')),
    structure(uuid('2'), '4', print('a')),
  ]);
  expect(choice?.mapping?.id).toBe(uuid('2'));
});
