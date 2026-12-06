import { approveCardRequestSchema } from '../shared/card-import';
import {
  mappedAudioGenerateSchema,
  mappedAudioRequestSchema,
  mappedAudioSelectionSchema,
} from '../shared/mapped-cards';
import type { z } from 'zod';
import { SpeechAllowanceError } from './elevenlabs';
import { MappedCardError } from './mapped-card-store';
import type { MappedCardRoute } from './mapped-card-routes';
import type { MappedAudioService } from './mapped-audio-service';

/** Speech failures as messages the browser can show; others pass through. */
const speechMessages: Record<string, string> = {
  'Speech provider is not configured.':
    'Open Speech settings and validate/save your ElevenLabs key. No audio was generated.',
  'Speech allowance could not be verified.':
    'Could not verify the ElevenLabs allowance. Check the connection and try again. No audio was generated.',
  'Confirmed free speech allowance is unavailable.':
    'Available free allowance could not cover this request. No paid fallback was used.',
  'Audio preview expired. Prepare the batch again.':
    'Audio preview expired. Prepare the audio again.',
};

async function withSpeechMessages<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    if (error instanceof SpeechAllowanceError)
      throw new MappedCardError(
        'ElevenLabs refused the account check. Check the key in Speech settings. No audio was generated.',
      );
    const message = error instanceof Error ? error.message : '';
    if (speechMessages[message])
      throw new MappedCardError(speechMessages[message]);
    throw error;
  }
}

/** Audio actions on a mapped card, run with the speech credentials held. */
export function mappedAudioRoutes(
  audio: MappedAudioService,
  withCredentials: <T>(work: () => Promise<T>) => Promise<T>,
): MappedCardRoute[] {
  const speech = <T>(work: () => Promise<T>) =>
    withCredentials(() => withSpeechMessages(work));
  return [
    {
      action: 'audio',
      schema: approveCardRequestSchema,
      run: (id, input: z.infer<typeof approveCardRequestSchema>) =>
        audio.review(id, input),
    },
    {
      action: 'audio-prepare',
      schema: mappedAudioRequestSchema,
      run: (id, input: z.infer<typeof mappedAudioRequestSchema>) =>
        speech(() => audio.prepare(id, input)),
    },
    {
      action: 'audio-generate',
      schema: mappedAudioGenerateSchema,
      run: (id, input: z.infer<typeof mappedAudioGenerateSchema>) =>
        speech(() => audio.generate(id, input)),
    },
    {
      action: 'audio-selection',
      schema: mappedAudioSelectionSchema,
      run: (id, input: z.infer<typeof mappedAudioSelectionSchema>) =>
        audio.select(id, input),
    },
  ];
}
