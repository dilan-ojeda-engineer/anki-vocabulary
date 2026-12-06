import type { Page } from '@playwright/test';
import { expect } from './fixtures';
import { openView } from './steps';

/** One field's row in the structure table on the Note types page. */
export function fieldRow(page: Page, field: string) {
  return page.getByRole('row').filter({
    has: page.getByRole('rowheader', { name: field, exact: true }),
  });
}

/** Ticks Needs audio for a field and chooses where its sound goes. */
export async function needsAudio(
  page: Page,
  field: string,
  soundGoesIn: string,
) {
  await fieldRow(page, field)
    .getByRole('checkbox', { name: 'Needs audio' })
    .check();
  await page
    .getByRole('combobox', { name: `Sound for ${field} goes in` })
    .selectOption(soundGoesIn);
}

/** Saves the Word + sentence structure the way the other note-type tests expect. */
export async function mapWordSentence(page: Page) {
  await openView(page, 'Note types');
  await page
    .getByRole('list', { name: 'Note types' })
    .getByRole('button', { name: /Word \+ sentence/ })
    .click();
  await page.getByRole('button', { name: 'Set up fields' }).click();
  await needsAudio(page, 'Word', 'Word audio');
  await needsAudio(page, 'Sentence', 'Sentence audio');
  await fieldRow(page, 'Definition')
    .getByRole('checkbox', { name: 'Required' })
    .check();
  await page.getByRole('button', { name: 'Save structure' }).click();
  await expect(
    page.getByText('Structure saved in the app. Nothing in Anki changed.'),
  ).toBeVisible();
}

/** Maps Word + sentence, imports the two valid fixture cards, and approves the first. */
export async function importAndApproveMapped(page: Page, json: string) {
  await mapWordSentence(page);
  await page.getByRole('button', { name: /Import cards/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Import cards' });
  await dialog
    .getByRole('combobox', { name: 'Note type' })
    .last()
    .selectOption({ label: 'Word + sentence' });
  await dialog
    .getByRole('combobox', { name: 'Input format' })
    .last()
    .selectOption({ label: 'JSON array' });
  await dialog
    .getByRole('textbox', { name: 'Card text or file contents' })
    .last()
    .fill(json);
  await dialog.getByRole('button', { name: 'Preview import' }).click();
  await dialog.getByRole('button', { name: 'Save selected cards' }).click();
  await page.getByRole('button', { name: 'Approve this revision' }).click();
  await expect(
    page.getByText('Approved for this exact revision.'),
  ).toBeVisible();
}
