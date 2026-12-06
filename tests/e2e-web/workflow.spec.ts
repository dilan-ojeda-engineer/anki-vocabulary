import { expect, test } from './fixtures';
import {
  approveCurrentCard,
  batchBar,
  definitionBox,
  deliveryArea,
  editedMeaning,
  editFields,
  fixtureCards,
  generateQueuedAudio,
  importApprovedCard,
  refreshAnkiConnection,
  prepareDelivery,
  previewDelivery,
  previewImport,
  reviewArea,
} from './steps';

test.use({ wordSentence: true });

test('import previews every entry and saves only the valid ones', async ({
  page,
}) => {
  const [first, second] = fixtureCards;
  const preview = await previewImport(page, [
    first,
    { Word: 'broken' },
    second,
  ]);

  await expect(preview.getByText('3 detected card(s)')).toBeVisible();
  await expect(
    preview.getByRole('checkbox', { name: 'Card 1: awkward' }),
  ).toBeChecked();
  const invalid = preview.getByRole('checkbox', { name: /^Card 2:/ });
  await expect(invalid).toBeDisabled();
  await expect(invalid).not.toBeChecked();
  await expect(
    preview.getByText('Definition is required but empty.'),
  ).toBeVisible();

  await preview.getByRole('button', { name: 'Save selected cards' }).click();
  await expect(page.getByRole('dialog', { name: 'Import cards' })).toBeHidden();
  await expect(
    page.getByText('Saved 2 card(s). They are in the list as To review', {
      exact: false,
    }),
  ).toBeVisible();
  await expect(page.getByText('2 card(s) saved locally')).toBeVisible();
  await expect(reviewArea(page).getByText('Card 1 of 2')).toBeVisible();
});

test('editing a card saves a new revision and clears its approval', async ({
  page,
}) => {
  await importApprovedCard(page);
  const review = await editFields(page);
  await expect(review.getByRole('textbox', { name: /^Word/ })).toHaveValue(
    'awkward',
  );
  await expect(
    review.getByText('Word + sentence · revision 1 · Audio', { exact: false }),
  ).toBeVisible();

  await definitionBox(review).fill(editedMeaning);
  // The field list beside the editor shows the edit as it is typed.
  await expect(review.getByRole('definition').nth(1)).toHaveText(editedMeaning);
  await expect(review.getByText('Save your changes first.')).toBeVisible();
  await review.getByRole('button', { name: 'Save changes' }).click();

  await expect(
    review.getByRole('button', { name: 'Approve this revision' }),
  ).toBeEnabled();
  await expect(
    review.getByText('Approved for this exact revision.'),
  ).toHaveCount(0);
  await expect(
    review.getByText('Word + sentence · revision 2 · To review', {
      exact: false,
    }),
  ).toBeVisible();

  await page.reload();
  await expect(definitionBox(await editFields(page))).toHaveValue(
    editedMeaning,
  );
  await approveCurrentCard(page);
});

test('audio generation keeps successes, reports a failure, and retries it', async ({
  page,
  world,
}) => {
  await importApprovedCard(page);

  world.speech.failNext = 1;
  await generateQueuedAudio(page);
  const review = reviewArea(page);
  await expect(review.getByText('Audio issue: temporary')).toBeVisible();
  await expect(
    review.getByRole('button', { name: 'Generate replacement' }),
  ).toHaveCount(1);

  await review.getByRole('button', { name: 'Retry this item' }).click();
  await review.getByRole('button', { name: 'Confirm generation' }).click();
  await expect(
    review.getByRole('button', { name: 'Generate replacement' }),
  ).toHaveCount(2);
  await expect(review.getByText('Audio issue: temporary')).toHaveCount(0);
  // Two first-pass clips, one failure, one retry: no clip was generated twice.
  expect(world.speech.calls).toBe(3);
});

test('delivery needs an explicit confirmation and a lost response is reconciled without a duplicate', async ({
  page,
  world,
}) => {
  const preview = await prepareDelivery(page);
  await expect(
    preview.getByText('Disposable · English::Test', { exact: true }),
  ).toBeVisible();
  await expect(preview.getByRole('listitem')).toContainText(
    'awkward · Word + sentence · revision 1 · New note',
  );
  const confirm = preview.getByRole('button', { name: 'Confirm send to Anki' });
  await expect(confirm).toBeDisabled();
  expect(world.anki.notes).toHaveLength(0);

  // Anki writes the note, but its response is lost on the way back.
  world.anki.lost = 'after';
  await preview.getByRole('checkbox', { name: /I reviewed/ }).check();
  await confirm.click();
  await expect(
    deliveryArea(page).getByRole('region', { name: 'Anki delivery preview' }),
  ).toHaveCount(0);
  // The send ends unresolved rather than claiming success.
  await expect(
    deliveryArea(page).getByText(
      /Delivery attempt finished|Delivery was interrupted/,
    ),
  ).toBeVisible();
  await expect(
    deliveryArea(page).getByText(/^Created and verified in Anki/),
  ).toHaveCount(0);
  expect(world.anki.notes).toHaveLength(1);

  // The card is not confirmed as sent, so it stays ready; sending again reconciles.
  await expect(batchBar(page).getByText(/ · 1 ready to send$/)).toBeVisible();
  const repeat = await previewDelivery(page);
  await expect(repeat.getByRole('listitem')).toContainText(
    'awkward · Word + sentence · revision 1',
  );
  await repeat.getByRole('checkbox', { name: /I reviewed/ }).check();
  await repeat.getByRole('button', { name: 'Confirm send to Anki' }).click();
  await expect(
    deliveryArea(page).getByText(/Delivery attempt finished/),
  ).toBeVisible();
  await expect(
    batchBar(page).getByText('Send: No cards are ready to send.'),
  ).toBeVisible();
  expect(world.anki.notes).toHaveLength(1);
  expect(world.anki.calls.filter((call) => call === 'notes.create')).toEqual([
    'notes.create',
  ]);
  expect(world.anki.calls).not.toContain('notes.update');
});

test('saved cards stay readable and sending explains why while Anki is unavailable', async ({
  page,
  world,
}) => {
  // Importing and approving check the note type in Anki, so they happen first.
  await importApprovedCard(page);
  await generateQueuedAudio(page);

  // A fresh page load with Anki closed, the usual way the app is opened.
  world.anki.unavailable = true;
  await page.reload();
  const connection = page.getByRole('status').first();
  await expect(connection).toContainText('Anki is unavailable');
  // A warning, never the success style.
  await expect(connection).toHaveClass(/warning/);
  await expect(page.getByLabel('Destination deck')).toHaveCount(0);
  // The saved card and its fields stay readable.
  await expect(
    reviewArea(page).getByRole('heading', { name: 'awkward' }),
  ).toBeVisible();
  await expect(reviewArea(page).getByRole('definition').first()).toHaveText(
    'awkward',
  );
  await expect(
    batchBar(page).getByRole('button', { name: 'Send ready cards' }),
  ).toBeDisabled();
  await expect(
    batchBar(page).getByText(/^Send: Anki is not running/),
  ).toBeVisible();

  world.anki.unavailable = false;
  await refreshAnkiConnection(page);
  await expect(connection).toContainText('Connected to Anki fake · Disposable');
  await expect(connection).toHaveClass(/success/);
  await expect(
    batchBar(page).getByText('Send: Choose a destination deck in the header.'),
  ).toBeVisible();
  await expect(page.getByLabel('Destination deck')).toBeVisible();
  expect(world.anki.notes).toHaveLength(0);
});
