import { addNoteType, wordSentenceType } from '../helpers/fake-anki';
import { wordSentenceJson } from '../helpers/mapped-fixtures';
import { expect, test } from './fixtures';
import { importAndApproveMapped } from './mapped-steps';

test('generates audio for voiced mapped fields after a confirmed summary', async ({
  page,
  world,
}) => {
  addNoteType(world.anki, wordSentenceType);
  await importAndApproveMapped(page, wordSentenceJson);

  const clips = page.getByRole('list', { name: 'Audio clips' });
  await expect(clips.getByRole('listitem')).toHaveCount(3);
  await expect(clips.getByRole('listitem').nth(1)).toContainText(
    'Sentence 1 → Sentence audio',
  );
  await expect(clips.getByRole('listitem').first()).toContainText(
    'Word → Word audio',
  );
  await page
    .getByRole('button', { name: 'Generate 3 missing clip(s)' })
    .click();
  await expect(page.getByText(/Generate 3 clip\(s\) with Sarah/)).toBeVisible();
  expect(world.speech.calls).toBe(0);
  await page.getByRole('button', { name: 'Confirm generation' }).click();
  await expect(clips.getByText('Ready')).toHaveCount(3);
  expect(world.speech.calls).toBe(3);

  await clips
    .getByRole('listitem')
    .nth(2)
    .getByRole('checkbox', { name: 'Include' })
    .uncheck();
  await expect(
    clips.getByRole('listitem').nth(2).getByRole('checkbox'),
  ).not.toBeChecked();
  await page.reload();
  await page.getByRole('button', { name: 'Mapped note type cards' }).click();
  await expect(
    page
      .getByRole('list', { name: 'Audio clips' })
      .getByRole('listitem')
      .nth(2)
      .getByRole('checkbox'),
  ).not.toBeChecked();
});
