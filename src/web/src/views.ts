export type View = 'cards' | 'anki' | 'settings';

/** Each view's name, shown in the rail and as the header title. */
export const viewLabels: Record<View, string> = {
  cards: 'Cards',
  anki: 'In Anki',
  settings: 'Settings',
};
