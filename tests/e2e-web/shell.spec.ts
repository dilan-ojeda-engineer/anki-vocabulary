import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import {
  chooseDeck,
  definitionBox,
  deliverOneCard,
  editFields,
  firstCard,
  importButton,
  importCards,
  openDeliveredNote,
  openImport,
  openView,
  reviewArea,
} from './steps';

test.use({ wordSentence: true });

function rail(page: Page) {
  return page.getByRole('navigation', { name: 'Main' });
}

function visibleViewHeadings(page: Page) {
  return page.getByRole('heading', { level: 1 });
}

test('the rail switches views by keyboard and marks the current one', async ({
  page,
}) => {
  const cards = rail(page).getByRole('button', { name: 'Cards' });
  await expect(cards).toHaveAttribute('aria-current', 'page');
  await expect(visibleViewHeadings(page)).toHaveText(['Cards']);

  await cards.focus();
  await page.keyboard.press('Tab');
  const noteTypes = rail(page).getByRole('button', { name: 'Note types' });
  await expect(noteTypes).toBeFocused();
  await page.keyboard.press('Tab');
  const inAnki = rail(page).getByRole('button', { name: 'In Anki' });
  await expect(inAnki).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(inAnki).toHaveAttribute('aria-current', 'page');
  await expect(cards).not.toHaveAttribute('aria-current', 'page');
  // Only the active view is shown and announced; focus moves to its heading.
  await expect(visibleViewHeadings(page)).toHaveText(['In Anki']);
  await expect(page.getByRole('heading', { name: 'In Anki' })).toBeFocused();
  await expect(page.getByRole('dialog', { name: 'Import cards' })).toBeHidden();

  // Shift+Tab walks back to the rail, past the In Anki view's own controls.
  // When the content area scrolls, the browser adds it as one extra stop.
  for (let press = 0; press < 10; press++) {
    if (await cards.evaluate((node) => node === document.activeElement)) break;
    await page.keyboard.press('Shift+Tab');
  }
  await expect(cards).toBeFocused();
  await page.keyboard.press('Space');
  await expect(visibleViewHeadings(page)).toHaveText(['Cards']);
});

test('the header opens connection settings and import', async ({ page }) => {
  await page
    .getByRole('status')
    .first()
    .getByRole('button', { name: /Connected to Anki fake/ })
    .click();
  await expect(visibleViewHeadings(page)).toHaveText(['Settings']);
  await expect(
    page.getByRole('heading', { name: 'Anki connection' }),
  ).toBeFocused();

  // Import opens a panel over Cards with focus on its heading; Esc closes it.
  await importButton(page).click();
  const panel = page.getByRole('dialog', { name: 'Import cards' });
  await expect(panel).toBeVisible();
  await expect(
    panel.getByRole('heading', { name: 'Import cards' }),
  ).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(panel).toBeHidden();
  await expect(visibleViewHeadings(page)).toHaveText(['Cards']);
});

test('unsaved card edits block navigation and explain why', async ({
  page,
}) => {
  await importCards(page, [firstCard()]);
  const review = await editFields(page);
  await definitionBox(review).fill('Uncomfortable in a social situation.');

  const settings = rail(page).getByRole('button', { name: 'Settings' });
  await expect(settings).toBeDisabled();
  await expect(
    rail(page).getByText(/Save or discard your edits/),
  ).toBeVisible();
  // Blocked items stay focusable and announce why.
  await settings.focus();
  await expect(settings).toBeFocused();
  await expect(settings).toHaveAccessibleDescription(
    /Save or discard your edits/,
  );
  await page.keyboard.press('Enter');
  await expect(visibleViewHeadings(page)).toHaveText(['Cards']);
  await expect(importButton(page)).toBeDisabled();
  await expect(importButton(page)).toHaveAccessibleDescription(
    /Save or discard your edits/,
  );

  await review.getByRole('button', { name: 'Discard edits' }).click();
  await expect(settings).toBeEnabled();
  await settings.click();
  await expect(visibleViewHeadings(page)).toHaveText(['Settings']);
});

test('the last deck is only a hint and never preselected', async ({ page }) => {
  await chooseDeck(page, 'English::Test');
  await page.reload();
  const deck = page.getByLabel('Destination deck');
  await expect(deck).toHaveValue('');
  await expect(page.getByText('Last used: English::Test')).toBeVisible();
});

test('the shell has no developer labels', async ({ page }) => {
  await expect(page.getByText('Next workspace step')).toHaveCount(0);
  await expect(page.getByText(/^AV-\d+$/)).toHaveCount(0);
  await expect(page.getByText('Foundation', { exact: true })).toHaveCount(0);
});

test('at phone width the rail is a bottom bar without sideways scrolling', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 740 });
  await importCards(page, [firstCard()]);
  await page.mouse.wheel(0, 2000);

  const box = await rail(page).boundingBox();
  expect(box).not.toBeNull();
  expect(box!.y + box!.height).toBeCloseTo(740, 0);
  expect(box!.width).toBeCloseTo(375, 0);
  await expect(
    rail(page).getByRole('button', { name: 'Settings' }),
  ).toBeInViewport();

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});

test('on desktop the header and rail stay in view while content scrolls', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 700 });
  await importCards(page, [firstCard()]);
  // The card detail scrolls on its own; its title leaves the view.
  await reviewArea(page).hover();
  await page.mouse.wheel(0, 3000);
  await expect(
    reviewArea(page).getByRole('heading', { level: 2 }),
  ).not.toBeInViewport();
  await expect(
    page.getByRole('heading', { name: 'Cards', level: 1 }),
  ).toBeInViewport();

  const header = await page.getByRole('banner').boundingBox();
  expect(header?.y).toBe(0);
  await expect(
    rail(page).getByRole('button', { name: 'Settings' }),
  ).toBeInViewport();
  await expect(importButton(page)).toBeInViewport();
});

test('reloading or closing with unsaved card edits asks first', async ({
  page,
}) => {
  await importCards(page, [firstCard()]);
  const meaning = definitionBox(await editFields(page));
  await meaning.fill('Uncomfortable in a social situation.');

  const dialog = page.waitForEvent('dialog');
  await page.close({ runBeforeUnload: true });
  const prompt = await dialog;
  expect(prompt.type()).toBe('beforeunload');
  await prompt.dismiss();
  expect(page.isClosed()).toBe(false);
  await expect(meaning).toHaveValue('Uncomfortable in a social situation.');
});

// English Coach notes can no longer be imported; In Anki's note update is
// replaced for every note type in AV-066 on this branch.
test.fixme('unsaved note edits in In Anki block navigation and the deck', async ({
  page,
}) => {
  await deliverOneCard(page);
  const area = await openDeliveredNote(page);
  await area
    .getByRole('textbox', { name: 'Meaning:' })
    .fill('Uncomfortable in a social situation.');

  const cards = rail(page).getByRole('button', { name: 'Cards' });
  await expect(cards).toBeDisabled();
  await expect(cards).toHaveAccessibleDescription(/Save or discard your edits/);
  await expect(importButton(page)).toBeDisabled();
  await expect(page.getByLabel('Destination deck')).toBeDisabled();

  await area.getByRole('button', { name: 'Discard edits' }).click();
  await expect(cards).toBeEnabled();
  await expect(page.getByLabel('Destination deck')).toBeEnabled();
});

test('Settings shows connection, defaults, data, shortcuts, and About', async ({
  page,
}) => {
  await openView(page, 'Settings');
  const categories = page.getByRole('navigation', {
    name: 'Settings categories',
  });
  for (const name of [
    'Anki connection',
    'Speech',
    'Cards & review',
    'Data & storage',
    'Keyboard shortcuts',
    'About',
  ])
    await expect(categories.getByRole('link', { name })).toBeVisible();

  const connection = page.getByRole('region', { name: 'Anki connection' });
  await expect(
    connection.getByText('http://127.0.0.1:8765/api/v1'),
  ).toBeVisible();
  await expect(
    connection.getByRole('button', { name: 'Reconnect', exact: true }),
  ).toBeEnabled();
  await expect(
    page
      .getByRole('region', { name: 'Data & storage' })
      .getByText('Workspace folder'),
  ).toBeVisible();
  await expect(
    page.getByRole('region', { name: 'About' }).getByText(/^\d+\.\d+\.\d+/),
  ).toBeVisible();

  // The default format is used by the next import, which still shows it.
  await page.getByLabel('Default import format').selectOption('csv');
  const panel = await openImport(page);
  await panel
    .getByRole('combobox', { name: 'Note type' })
    .selectOption({ label: 'Word + sentence' });
  await expect(panel.getByLabel('Input format')).toHaveValue('csv');
});
