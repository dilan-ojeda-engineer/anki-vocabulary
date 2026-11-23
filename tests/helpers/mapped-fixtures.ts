import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { MappedCardStore } from '../../src/server/mapped-card-store';
import { addNoteType, fakeAnki, wave, wordSentenceType } from './fake-anki';
import type { SpeechFailure } from '../../src/server/audio-cache';
import { noteTypeServices } from './api-server';
import type { MappingField } from '../../src/shared/mappings';
import { removeFolder } from './temp';

/** The mapping the tests save for wordSentenceType (fake-anki.ts). */
export const wordSentenceFields: MappingField[] = [
  { name: 'Word', role: 'target', required: true },
  { name: 'Definition', role: 'text', required: true },
  { name: 'Sentence', role: 'example', required: false },
  { name: 'Word audio', role: 'audio', source: 'Word' },
  { name: 'Sentence audio', role: 'audio', source: 'Sentence' },
  { name: 'Notes', role: 'ignored' },
];

/** Fake Anki with Word + sentence mapped, plus the stores over a temp folder. */
export async function mappedSetup() {
  const directory = await mkdtemp(join(tmpdir(), 'mapped-'));
  const { client, state } = fakeAnki();
  const noteTypeId = addNoteType(state, wordSentenceType);
  const services = noteTypeServices(client, directory);
  const fingerprint = (await services.noteTypes.list()).noteTypes[0]!
    .fingerprint;
  const mapping = await services.mappings.save({
    noteTypeId,
    fingerprint,
    fields: wordSentenceFields,
  });
  const cards = new MappedCardStore(directory, services.mappings);
  return {
    directory,
    client,
    state,
    noteTypeId,
    mapping,
    cards,
    ...services,
    cleanup: () => removeFolder(directory),
  };
}

/** Two valid cards and two with problems, keyed by field name. */
export const wordSentenceJson = JSON.stringify([
  {
    Word: 'resilient',
    Definition: 'able to recover quickly',
    Sentence: ['She stayed resilient.', '  ', 'Towns can be resilient.'],
  },
  { Word: 'thrive', Definition: 'to grow well', Sentence: ['Plants thrive.'] },
  { Word: 'cope', Sentence: ['How do you cope?'] },
  { Word: 'endure', Definition: 'to last', 'Word audio': 'endure.mp3' },
]);

/** A fake speech provider; never calls a real service. */
export function fakeSpeech() {
  const speech = {
    calls: [] as string[],
    failNext: null as SpeechFailure | null,
    allowance: { tier: 'free', used: 0, limit: 10_000, canExtend: false },
    provider: {
      configuration: {
        providerId: 'fake',
        modelId: 'unit',
        modelVersion: '1',
        voiceId: 'fixture',
        voiceVersion: '1',
        settings: {},
        format: 'wav' as const,
      },
      synthesize: async (text: string) => {
        if (speech.failNext) {
          const failure = speech.failNext;
          speech.failNext = null;
          throw failure;
        }
        speech.calls.push(text);
        return wave(speech.calls.length);
      },
    },
  };
  return speech;
}
