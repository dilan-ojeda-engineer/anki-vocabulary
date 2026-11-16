import type { Page } from '@playwright/test';
import { loadFixtureCards } from '../helpers/fixture-cards';
import { expect, test } from './fixtures';
import {
  approveCurrentCard,
  chooseDeck,
  deliverOneCard,
  openDeliveredNote,
  deliveryArea,
  editedMeaning,
  editFields,
  generateQueuedAudio,
  importCards,
  openImport,
  previewDelivery,
  reviewArea,
} from './steps';

function cardList(page: Page) {
  return page.getByRole('list', { name: 'Card list' });
}

function filter(page: Page, name: string) {
  return page
    .getByRole('group', { name: 'Filter cards' })
    .getByRole('button', { name: new RegExp(`^${name} \\(\\d+\\)$`) });
}

function detailTitle(page: Page) {
  return reviewArea(page).getByRole('heading', { level: 2 });
}

async function importTwoCards(page: Page) {
  const [first, second] = await loadFixtureCards();
  await importCards(page, [first, second]);
  await expect(cardList(page).getByRole('listitem')).toHaveCount(2);
}

test('filters show live counts from review to sent', async ({
  page,
  world,
}) => {
  await importTwoCards(page);
  await expect(filter(page, 'All')).toHaveText('All (2)');
  await expect(filter(page, 'To review')).toHaveText('To review (2)');
  await expect(filter(page, 'Audio')).toHaveText('Audio (0)');

  await approveCurrentCard(page);
  await expect(filter(page, 'To review')).toHaveText('To review (1)');
  await expect(filter(page, 'Audio')).toHaveText('Audio (1)');
  await expect(
    cardList(page).getByRole('button', { name: /awkward/ }),
  ).toContainText('No clips selected');

  // Batch generation includes the new clips, so the card becomes ready.
  await generateQueuedAudio(page);
  await expect(filter(page, 'Ready')).toHaveText('Ready (1)');
  await expect(
    cardList(page).getByRole('button', { name: /awkward/ }),
  ).toContainText('6/6 clips');
  await expect(
    reviewArea(page).getByRole('button', { name: 'Go to sending' }),
  ).toBeVisible();

  await chooseDeck(page, 'English::Test');
  const preview = await previewDelivery(page);
  await preview.getByRole('checkbox', { name: /I reviewed/ }).check();
  await preview.getByRole('button', { name: 'Confirm send to Anki' }).click();
  await expect(
    deliveryArea(page)
      .getByText(/Created and verified in Anki/)
      .first(),
  ).toBeVisible();
  await expect(filter(page, 'Sent')).toHaveText('Sent (1)');
  expect(world.anki.notes).toHaveLength(1);

  await filter(page, 'To review').click();
  await expect(filter(page, 'To review')).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(cardList(page).getByRole('listitem')).toHaveCount(1);
  await expect(cardList(page)).toContainText('draining');
});

test('search narrows the list across all fields', async ({ page }) => {
  await importTwoCards(page);
  const search = page.getByRole('searchbox', { name: 'Search cards' });
  await search.fill('exhausting');
  await expect(cardList(page).getByRole('listitem')).toHaveCount(1);
  await expect(cardList(page)).toContainText('draining');
  await search.fill('nothing like this');
  await expect(page.getByText('No cards match.')).toBeVisible();
  await search.fill('');
  await expect(cardList(page).getByRole('listitem')).toHaveCount(2);
});

test('unsaved edits keep the open card in place', async ({ page }) => {
  await importTwoCards(page);
  await expect(detailTitle(page)).toHaveText('awkward');
  const meaning = (await editFields(page)).getByRole('textbox', {
    name: 'Meaning:',
  });
  await meaning.fill(editedMeaning);

  const other = cardList(page).getByRole('button', { name: /draining/ });
  await expect(other).toBeDisabled();
  await expect(other).toHaveAccessibleDescription(
    'Save or discard your edits before switching cards.',
  );
  await other.focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('ArrowRight');
  await expect(detailTitle(page)).toHaveText('awkward');

  // A filter that hides the open card does not switch away from the edits.
  await filter(page, 'Sent').click();
  await expect(detailTitle(page)).toHaveText('awkward');
  await expect(meaning).toHaveValue(editedMeaning);
  await expect(reviewArea(page)).toContainText('Hidden by the current filter');
});

test('saving an edit clears approval and returns the card to review', async ({
  page,
}) => {
  await importTwoCards(page);
  await approveCurrentCard(page);
  await expect(filter(page, 'Audio')).toHaveText('Audio (1)');

  const review = await editFields(page);
  await review.getByRole('textbox', { name: 'Meaning:' }).fill(editedMeaning);
  await review.getByRole('button', { name: 'Save changes' }).click();
  await expect(review.getByText(/English Coach · revision 2/)).toBeVisible();
  await expect(filter(page, 'To review')).toHaveText('To review (2)');
  await expect(filter(page, 'Audio')).toHaveText('Audio (0)');
  await expect(
    review.getByRole('button', { name: 'Approve this revision' }),
  ).toBeEnabled();
});

test('keyboard shortcuts move, edit, save, and approve without sending', async ({
  page,
  world,
}) => {
  await importTwoCards(page);
  await cardList(page)
    .getByRole('button', { name: /awkward/ })
    .focus();

  await page.keyboard.press('ArrowRight');
  await expect(detailTitle(page)).toHaveText('draining');
  await page.keyboard.press('ArrowLeft');
  await expect(detailTitle(page)).toHaveText('awkward');

  await page.keyboard.press('e');
  const target = reviewArea(page).getByRole('textbox', { name: 'Target' });
  await expect(target).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(detailTitle(page)).toHaveText('awkward');

  const meaning = reviewArea(page).getByRole('textbox', { name: 'Meaning:' });
  await meaning.fill(editedMeaning);
  await page.keyboard.press('Escape');
  await expect(detailTitle(page)).toBeFocused();

  await page.keyboard.press('Control+s');
  await expect(reviewArea(page).getByText(/revision 2/)).toBeVisible();

  await page.keyboard.press('Control+Enter');
  await expect(
    reviewArea(page).getByText('Approved for this exact revision.'),
  ).toBeVisible();

  expect(world.anki.notes).toHaveLength(0);
  expect(world.anki.calls).not.toContain('notes.create');
});

test('shortcuts do nothing while another view is shown', async ({ page }) => {
  await importTwoCards(page);
  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('button', { name: 'Settings' })
    .click();
  await page.keyboard.press('ArrowRight');
  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('button', { name: 'Cards' })
    .click();
  await expect(detailTitle(page)).toHaveText('awkward');
});

test('card keys stay in the card list and detail and leave audio players alone', async ({
  page,
}) => {
  await importTwoCards(page);
  const review = reviewArea(page);

  // Ctrl+Enter in the import panel must not approve the open card.
  const panel = await openImport(page);
  await panel.getByLabel('Card text or file contents').fill('draft');
  await page.keyboard.press('Control+Enter');
  await panel.getByLabel('Card text or file contents').press('ArrowRight');
  await page.keyboard.press('Escape');
  await expect(panel).toBeHidden();
  await expect(
    review.getByRole('button', { name: 'Approve this revision' }),
  ).toBeEnabled();
  await expect(detailTitle(page)).toHaveText('awkward');

  await approveCurrentCard(page);
  await generateQueuedAudio(page);
  const player = review.locator('audio').first();
  await player.focus();
  await page.keyboard.press('ArrowRight');
  await expect(detailTitle(page)).toHaveText('awkward');
});

test('a sent card edited later is listed separately until updated in Anki', async ({
  page,
  world,
}) => {
  await deliverOneCard(page);
  await expect(filter(page, 'Sent')).toHaveText('Sent (1)');
  const review = await editFields(page);
  await review.getByRole('textbox', { name: 'Meaning:' }).fill(editedMeaning);
  await review.getByRole('button', { name: 'Save changes' }).click();

  await expect(review.getByText(/revision 2/)).toBeVisible();
  await expect(filter(page, 'Sent')).toHaveText('Sent (0)');
  await expect(filter(page, 'Changed after sending')).toHaveText(
    'Changed after sending (1)',
  );
  await expect(
    review.getByText(/^Changed after sending. Anki still has/),
  ).toBeVisible();
  await expect(
    review.getByRole('button', { name: 'Go to sending' }),
  ).toHaveCount(0);

  // Updating the note through In Anki brings it back to Sent.
  const area = await openDeliveredNote(page);
  await area.getByRole('button', { name: 'Save and continue' }).click();
  await area.getByRole('button', { name: 'Review changes' }).click();
  const preview = area.getByRole('region', {
    name: 'Existing note update preview',
  });
  await preview
    .getByRole('checkbox', { name: /I reviewed the changes/ })
    .check();
  await preview.getByRole('button', { name: 'Update in Anki' }).click();
  await expect(area.getByRole('alert')).toContainText('verified in place');
  expect(world.anki.notes[0]!.fields.Meaning).toBe(editedMeaning);

  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('button', { name: 'Cards' })
    .click();
  await expect(filter(page, 'Sent')).toHaveText('Sent (1)');
  await expect(filter(page, 'Changed after sending')).toHaveText(
    'Changed after sending (0)',
  );
});

test('focus review works by keyboard and returns to the same card', async ({
  page,
  world,
}) => {
  await importTwoCards(page);
  await approveCurrentCard(page);
  await generateQueuedAudio(page);

  await reviewArea(page).getByRole('button', { name: 'Focus review' }).click();
  const focus = page.getByRole('dialog', { name: /^Focus review/ });
  await expect(focus).toHaveAccessibleName(/^Focus review · awkward/);
  await expect(focus.getByRole('article', { name: 'Front' })).toContainText(
    'What does this expression mean?',
  );
  // Approved: each spoken sentence has a player.
  await expect(focus.getByRole('button', { name: 'Approved' })).toBeDisabled();
  await expect(focus.locator('audio')).toHaveCount(6);

  await page.keyboard.press('ArrowRight');
  await expect(focus).toHaveAccessibleName(/^Focus review · draining/);
  await expect(
    focus.getByText('Approve this revision to unlock audio.'),
  ).toBeVisible();
  await expect(focus.locator('audio')).toHaveCount(0);
  await page.keyboard.press('Control+Enter');
  await expect(focus.getByRole('button', { name: 'Approved' })).toBeDisabled();

  await page.keyboard.press('Escape');
  await expect(focus).toBeHidden();
  await expect(detailTitle(page)).toHaveText('draining');
  // Approved cards show their state instead of an Approve button.
  await expect(
    reviewArea(page).getByText('Approved', { exact: true }),
  ).toBeVisible();
  await expect(
    reviewArea(page).getByRole('button', { name: 'Approve this revision' }),
  ).toHaveCount(0);
  expect(world.anki.calls).not.toContain('notes.create');
});

test('focus review is unavailable with unsaved edits, and Edit returns to the editor', async ({
  page,
}) => {
  await importTwoCards(page);
  const review = await editFields(page);
  await review.getByRole('textbox', { name: 'Meaning:' }).fill(editedMeaning);
  await expect(
    review.getByRole('button', { name: 'Focus review' }),
  ).toBeDisabled();
  await expect(
    review.getByText('Save or discard your edits to open focus review.'),
  ).toBeVisible();
  await review.getByRole('button', { name: 'Discard edits' }).click();

  await review.getByRole('button', { name: 'Focus review' }).click();
  const focus = page.getByRole('dialog', { name: /^Focus review/ });
  await focus.getByRole('button', { name: 'Edit' }).click();
  await expect(focus).toBeHidden();
  await expect(review.getByRole('textbox', { name: 'Target' })).toBeFocused();
});
