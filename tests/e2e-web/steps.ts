import type { Page } from '@playwright/test';
import { loadFixtureCards } from '../helpers/fixture-cards';
import { expect } from './fixtures';

// User steps shared by the browser tests. They locate controls by accessible
// role and name only; when the layout changes (AV-041 to AV-048), update the
// navigation inside these steps rather than every test.

export const editedMeaning = 'Uncomfortable in a social situation.';

/** The first fixture card; its target word is "awkward". */
export async function firstCard() {
  const [card] = await loadFixtureCards();
  return card!;
}

export async function previewImport(page: Page, entries: unknown[]) {
  await page.getByLabel('Input format').selectOption('json');
  await page
    .getByLabel('Card text or file contents')
    .fill(JSON.stringify(entries));
  await page.getByRole('button', { name: 'Preview import' }).click();
  return page.getByLabel('Import preview');
}

export async function importCards(page: Page, entries: unknown[]) {
  const preview = await previewImport(page, entries);
  await preview.getByRole('button', { name: 'Save selected cards' }).click();
}

export function reviewArea(page: Page) {
  return page.getByRole('region', { name: 'Card detail' });
}

export async function approveCurrentCard(page: Page) {
  const review = reviewArea(page);
  await review.getByRole('button', { name: 'Approve this revision' }).click();
  await expect(
    review.getByText('Approved for this exact revision.'),
  ).toBeVisible();
}

/** Imports and approves the first fixture card. */
export async function importApprovedCard(page: Page) {
  await importCards(page, [await firstCard()]);
  await approveCurrentCard(page);
}

/** Generates every missing clip for the approved cards through the queue. */
export async function generateQueuedAudio(page: Page) {
  await page
    .getByRole('button', { name: 'Prepare all missing audio in queue' })
    .click();
  await page.getByRole('button', { name: 'Confirm queue generation' }).click();
  await expect(page.getByText(/^Processed \d+ of \d+ cards/)).toBeVisible();
}

export async function chooseDeck(page: Page, name: string) {
  await page.getByLabel('Destination deck').selectOption({ label: name });
}

export function deliveryArea(page: Page) {
  return page.getByRole('region', { name: 'Send cards to Anki' });
}

export async function previewDelivery(page: Page, target: string) {
  const send = deliveryArea(page);
  await send.getByRole('checkbox', { name: new RegExp(`^${target} `) }).check();
  await send.getByRole('button', { name: 'Preview Anki delivery' }).click();
  return send.getByRole('region', { name: 'Anki delivery preview' });
}

/** Approves and voices the first card, selects its clips, and previews delivery. */
export async function prepareDelivery(page: Page) {
  await importApprovedCard(page);
  await generateQueuedAudio(page);
  const boxes = reviewArea(page).getByRole('list').getByRole('checkbox');
  for (const box of await boxes.all()) {
    // Each click saves the selection on the server before the box updates.
    // Boxes are disabled while the previous selection saves.
    await expect(box).toBeEnabled();
    await box.click();
    await expect(box).toBeChecked({ timeout: 10_000 });
  }
  await chooseDeck(page, 'English::Test');
  return previewDelivery(page, 'awkward');
}

export async function deliverOneCard(page: Page) {
  const preview = await prepareDelivery(page);
  await preview.getByRole('checkbox', { name: /I reviewed/ }).check();
  await preview.getByRole('button', { name: 'Confirm send to Anki' }).click();
  await expect(
    deliveryArea(page)
      .getByText(/Created and verified in Anki/)
      .first(),
  ).toBeVisible();
}

/** Opens a view from the main navigation rail. */
export async function openView(
  page: Page,
  name: 'Cards' | 'In Anki' | 'Settings',
) {
  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('button', { name })
    .click();
}

/** Re-reads the Anki connection from Settings, then returns to Cards. */
export async function refreshAnkiConnection(page: Page) {
  await openView(page, 'Settings');
  await page.getByRole('button', { name: 'Refresh', exact: true }).click();
  await openView(page, 'Cards');
}

/** Opens In Anki and loads the delivered "awkward" note for updating. */
export async function openDeliveredNote(page: Page) {
  await openView(page, 'In Anki');
  const area = page.getByRole('region', { name: 'Update existing Anki notes' });
  await area
    .getByRole('button', { name: 'Load supported notes from deck' })
    .click();
  await area.getByRole('button', { name: 'Load awkward' }).click();
  await expect(
    area.getByRole('heading', { name: 'Loaded: awkward' }),
  ).toBeVisible();
  return area;
}

/** Loads the delivered note, edits its meaning, and opens the reviewed update preview. */
export async function prepareMeaningUpdate(page: Page) {
  const area = await openDeliveredNote(page);
  await area.getByRole('textbox', { name: 'Meaning:' }).fill(editedMeaning);
  await area.getByRole('button', { name: 'Save and continue' }).click();
  await area.getByRole('button', { name: 'Review changes' }).click();
  const preview = area.getByRole('region', {
    name: 'Existing note update preview',
  });
  return { area, preview };
}
