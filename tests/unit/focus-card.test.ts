import { expect, it } from 'vitest';
import { focusCard } from '../../src/web/src/focusCard';
import { loadFixtureCards } from '../helpers/fixture-cards';

it('lays out the card like Anki and links sentences to their clips', async () => {
  const [card] = await loadFixtureCards();
  const layout = focusCard(card);
  expect(layout).not.toBeNull();
  expect(layout!.front).toEqual([
    { text: 'awkward', placementId: 'target' },
    {
      text: `“${card!.frontExample}”`,
      placementId: 'frontExample',
    },
    { text: 'What does this expression mean?' },
  ]);
  expect(layout!.back.map((section) => section.heading)).toEqual([
    'Meaning',
    'Category',
    'Pronunciation tip',
    'More examples',
    'Common collocations/chunks',
    'Common mistake and usage note',
    'Natural alternatives',
    'Spanish Translation',
  ]);
  const examples = layout!.back.find(
    (section) => section.heading === 'More examples',
  )!;
  expect(examples.lines.map((line) => line.placementId)).toEqual([
    'examples:0',
    'examples:1',
    'examples:2',
    'examples:3',
  ]);
  // Only the spoken sentences carry a clip placement.
  const chunks = layout!.back.find(
    (section) => section.heading === 'Common collocations/chunks',
  )!;
  expect(chunks.lines.every((line) => !line.placementId)).toBe(true);
});

it('shows irregular forms only when present and rejects invalid cards', async () => {
  const [card] = await loadFixtureCards();
  const withForms = focusCard({ ...card, irregularForms: 'go, went, gone' });
  expect(withForms!.back[2]).toEqual({
    heading: 'Irregular Forms',
    lines: [{ text: 'go, went, gone' }],
  });
  expect(focusCard({ target: 'broken' })).toBeNull();
});
