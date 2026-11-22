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

export function importPanel(page: Page) {
  return page.getByRole('dialog', { name: 'Import cards' });
}

export function importButton(page: Page) {
  return page.getByRole('button', { name: 'Import cards', exact: true });
}

/** Opens the import panel from the header. */
export async function openImport(page: Page) {
  await importButton(page).click();
  await expect(importPanel(page)).toBeVisible();
  return importPanel(page);
}

export async function previewImport(page: Page, entries: unknown[]) {
  const panel = await openImport(page);
  await panel.getByLabel('Input format').selectOption('json');
  await panel
    .getByLabel('Card text or file contents')
    .fill(JSON.stringify(entries));
  await panel.getByRole('button', { name: 'Preview import' }).click();
  return panel.getByLabel('Import preview');
}

/** Imports through the panel, which closes after saving. */
export async function importCards(page: Page, entries: unknown[]) {
  const preview = await previewImport(page, entries);
  await preview.getByRole('button', { name: 'Save selected cards' }).click();
  await expect(importPanel(page)).toBeHidden();
}

export function reviewArea(page: Page) {
  return page.getByRole('region', { name: 'Card detail' });
}

/** Opens the card's fields; until then the detail shows only the preview. */
export async function editFields(page: Page) {
  const review = reviewArea(page);
  await review.getByRole('button', { name: 'Edit fields' }).click();
  return review;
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

export function batchBar(page: Page) {
  return page.getByRole('region', { name: 'Batch actions' });
}

/** Generates missing and failed clips for approved cards from the batch bar. */
export async function generateQueuedAudio(page: Page) {
  const bar = batchBar(page);
  await bar
    .getByRole('button', { name: 'Generate missing and retry failed' })
    .click();
  await bar.getByRole('button', { name: 'Confirm batch generation' }).click();
  await expect(
    bar.getByText(/^(Generated audio for|Paused after)/),
  ).toBeVisible();
}

export async function chooseDeck(page: Page, name: string) {
  await page.getByLabel('Destination deck').selectOption({ label: name });
}

export function deliveryArea(page: Page) {
  return page.getByRole('region', { name: 'Send cards to Anki' });
}

/** Opens the send confirmation for every ready card. */
export async function previewDelivery(page: Page) {
  await batchBar(page)
    .getByRole('button', { name: 'Send ready cards' })
    .click();
  return deliveryArea(page).getByRole('region', {
    name: 'Anki delivery preview',
  });
}

/** Approves and voices the first card (its clips are included automatically) and previews delivery. */
export async function prepareDelivery(page: Page) {
  await importApprovedCard(page);
  await generateQueuedAudio(page);
  await chooseDeck(page, 'English::Test');
  return previewDelivery(page);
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
  name: 'Cards' | 'Note types' | 'In Anki' | 'Settings',
) {
  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('button', { name })
    .click();
}

/** Re-reads the Anki connection from Settings, then returns to Cards. */
export async function refreshAnkiConnection(page: Page) {
  await openView(page, 'Settings');
  await page.getByRole('button', { name: 'Reconnect', exact: true }).click();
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
