import { z } from 'zod';
import type { AnkiConnectClient } from '../integrations/anki/client';
import {
  collectionSchema,
  deckSchema,
  noteSchema,
  searchPageSchema,
} from '../integrations/anki/schemas';
import { sourceTag } from '../shared/mapped-delivery';
import { MappedCardError } from './mapped-card-store';

export type Collection = z.infer<typeof collectionSchema>;
export type Note = z.infer<typeof noteSchema>;

/** Escapes text for use inside a double-quoted Anki search term. */
const quoted = (text: string) => text.replace(/["\\]/g, (char) => `\\${char}`);

/**
 * Notes of this note type carrying exactly this card's tag. Anki's tag
 * search ignores case and matches child tags, so results are filtered.
 */
export async function findTagged(
  anki: AnkiConnectClient,
  source: { cardId: string; noteTypeId: string; noteTypeName: string },
  collection: Collection,
): Promise<Note[]> {
  const tag = sourceTag(source.cardId);
  const page = await anki.call(
    'notes.search',
    {
      query: `"note:${quoted(source.noteTypeName)}" tag:${tag}`,
      limit: 2,
      session: collection.session,
    },
    searchPageSchema,
  );
  const notes = await Promise.all(
    page.ids.map((id) => readNote(anki, id, collection)),
  );
  const matching = notes.filter(
    (note) => note.noteType.id === source.noteTypeId && note.tags.includes(tag),
  );
  if (page.nextCursor !== null && matching.length)
    return [...matching, ...matching];
  return matching;
}

/**
 * Whether a note of this note type already has this first field, by Anki's
 * own duplicate search, the same rule Anki applies when it refuses a note.
 * `html` is the field as written to Anki; Anki compares it with the stored
 * field after stripping HTML on both sides, case and all.
 */
export async function firstFieldTaken(
  anki: AnkiConnectClient,
  noteTypeId: string,
  html: string,
  collection: Collection,
): Promise<boolean> {
  const page = await anki.call(
    'notes.search',
    {
      query: `"dupe:${noteTypeId},${quoted(html)}"`,
      limit: 1,
      session: collection.session,
    },
    searchPageSchema,
  );
  return page.ids.length > 0;
}

export async function readNote(
  anki: AnkiConnectClient,
  id: string,
  collection: Collection,
): Promise<Note> {
  const note = await anki.call(
    'notes.get',
    { id, session: collection.session },
    noteSchema,
  );
  if (note.id !== id) throw new MappedCardError('Anki note identity mismatch.');
  return note;
}

export async function readCollection(
  anki: AnkiConnectClient,
): Promise<Collection> {
  return anki.call('collection.get', {}, collectionSchema);
}

/** The chosen deck must still be a normal deck of the same collection session. */
export async function normalDeck(
  anki: AnkiConnectClient,
  expected: Collection,
  deckId: string,
) {
  const actual = await readCollection(anki);
  if (
    actual.profile !== expected.profile ||
    actual.session !== expected.session
  )
    throw new MappedCardError(
      'The Anki profile or session changed; prepare and confirm again.',
    );
  const decks = await anki.call(
    'decks.list',
    { session: expected.session },
    z.array(deckSchema),
  );
  const deck = decks.find(
    (item) => item.id === deckId && item.kind === 'normal',
  );
  if (!deck)
    throw new MappedCardError(
      'Choose an existing normal deck; filtered decks cannot receive new notes.',
    );
  return deck;
}
