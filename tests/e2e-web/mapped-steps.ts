import type { Page } from '@playwright/test';
import { expect } from './fixtures';
import { openView } from './steps';

export async function chooseRole(page: Page, field: string, role: string) {
  await page
    .getByRole('combobox', { name: `Role for ${field}`, exact: true })
    .selectOption(role);
}

/** Maps Word + sentence the way the other mapped-note tests expect. */
export async function mapWordSentence(page: Page) {
  await openView(page, 'Note types');
  await page
    .getByRole('list', { name: 'Note types' })
    .getByRole('button', { name: /Word \+ sentence/ })
    .click();
  await page.getByRole('button', { name: 'Map fields' }).click();
  await chooseRole(page, 'Word', 'Vocabulary target');
  await chooseRole(page, 'Sentence', 'Examples (one per line)');
  await chooseRole(page, 'Word audio', 'Audio');
  await chooseRole(page, 'Sentence audio', 'Audio');
  await chooseRole(page, 'Notes', 'Not managed by the app');
  await page
    .getByRole('combobox', { name: 'Word audio voices' })
    .selectOption('Word');
  await page
    .getByRole('combobox', { name: 'Sentence audio voices' })
    .selectOption('Sentence');
  const definition = page.getByRole('row', { name: /Definition/ });
  await definition.getByRole('checkbox', { name: 'Required' }).check();
  await page.getByRole('button', { name: 'Save mapping' }).click();
  await expect(
    page.getByText('Mapping saved in the app. Nothing in Anki changed.'),
  ).toBeVisible();
}

/** Maps Word + sentence, imports the two valid fixture cards, and approves the first. */
export async function importAndApproveMapped(page: Page, json: string) {
  await mapWordSentence(page);
  await page.getByRole('button', { name: /Import cards/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Import cards' });
  await dialog
    .getByRole('combobox', { name: 'Card type' })
    .last()
    .selectOption({ label: 'Word + sentence (mapped)' });
  await dialog.getByRole('textbox', { name: 'JSON' }).fill(json);
  await dialog.getByRole('button', { name: 'Preview import' }).click();
  await dialog.getByRole('button', { name: 'Save selected cards' }).click();
  await page.getByRole('button', { name: 'Approve this revision' }).click();
  await expect(page.getByText('Approved revision 1')).toBeVisible();
}
