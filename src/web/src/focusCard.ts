import { coachFieldSchema } from '../../shared/card-display';

/** One line of the card; sentences that can have audio carry their placement. */
export type FocusLine = { text: string; placementId?: string };
export type FocusSection = { heading: string; lines: FocusLine[] };

/**
 * The English Coach card laid out like the Anki note: front lines, then the
 * back's sections in the same order as the card preview. Returns null for a
 * card whose fields are not valid yet.
 */
export function focusCard(
  fields: unknown,
): { front: FocusLine[]; back: FocusSection[] } | null {
  const parsed = coachFieldSchema.safeParse(fields);
  if (!parsed.success) return null;
  const f = parsed.data as Record<string, string | string[] | null>;
  const text = (key: string) => String(f[key] ?? '');
  const list = (key: string) =>
    (f[key] as string[]).map((item) => ({ text: `- ${item}` }));
  return {
    front: [
      { text: text('target'), placementId: 'target' },
      { text: `“${text('frontExample')}”`, placementId: 'frontExample' },
      { text: 'What does this expression mean?' },
    ],
    back: [
      { heading: 'Meaning', lines: [{ text: text('meaning') }] },
      { heading: 'Category', lines: [{ text: text('category') }] },
      ...(f.irregularForms
        ? [
            {
              heading: 'Irregular Forms',
              lines: [{ text: text('irregularForms') }],
            },
          ]
        : []),
      {
        heading: 'Pronunciation tip',
        lines: [
          { text: `Native English: ${text('nativePronunciation')}` },
          { text: `For Spanish speakers: ${text('spanishPronunciation')}` },
        ],
      },
      {
        heading: 'More examples',
        lines: (f.examples as string[]).map((item, index) => ({
          text: `- ${item}`,
          placementId: `examples:${index}`,
        })),
      },
      { heading: 'Common collocations/chunks', lines: list('chunks') },
      {
        heading: 'Common mistake and usage note',
        lines: [{ text: text('usageNote') }],
      },
      { heading: 'Natural alternatives', lines: list('alternatives') },
      {
        heading: 'Spanish Translation',
        lines: [{ text: text('spanishTranslation') }],
      },
    ],
  };
}
