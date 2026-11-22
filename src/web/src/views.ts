export type View = 'cards' | 'noteTypes' | 'anki' | 'settings';

/** Each view's name, shown in the rail and as the header title. */
export const viewLabels: Record<View, string> = {
  cards: 'Cards',
  noteTypes: 'Note types',
  anki: 'In Anki',
  settings: 'Settings',
};
