import { readFile } from 'node:fs/promises';
import { z } from 'zod';
import { coachFieldSchema } from '../../src/shared/card-display';

/** The five accepted AV-036 English Coach cards (awkward, draining, went, put off, fuel). */
export async function loadFixtureCards() {
  return z
    .array(coachFieldSchema)
    .parse(
      JSON.parse(
        await readFile(
          new URL('../fixtures/av036-cards.json', import.meta.url),
          'utf8',
        ),
      ),
    );
}
