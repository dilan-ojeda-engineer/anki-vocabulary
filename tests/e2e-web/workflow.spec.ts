import { loadFixtureCards } from '../helpers/fixture-cards';
import { expect, test } from './fixtures';
import {
  approveCurrentCard,
  chooseDeck,
  deliverOneCard,
  deliveryArea,
  editedMeaning,
  generateQueuedAudio,
  importApprovedCard,
  prepareDelivery,
  prepareMeaningUpdate,
  previewDelivery,
  previewImport,
  reviewArea,
} from './steps';

test('import previews every entry and saves only the valid ones', async ({
  page,
}) => {
  const [first, second] = await loadFixtureCards();
  const preview = await previewImport(page, [
    first,
    { target: 'broken' },
    second,
  ]);

  await expect(preview.getByText('3 detected card(s)')).toBeVisible();
  await expect(
    preview.getByRole('checkbox', { name: 'Card 1: awkward' }),
  ).toBeChecked();
  const invalid = preview.getByRole('checkbox', {
    name: 'Card 2: Needs attention',
  });
  await expect(invalid).toBeDisabled();
  await expect(invalid).not.toBeChecked();
  await expect(preview.getByText(/^meaning: /)).toBeVisible();

  await preview.getByRole('button', { name: 'Save selected cards' }).click();
  await expect(page.getByText('2 card(s) saved locally')).toBeVisible();
  await expect(reviewArea(page).getByText('Card 1 of 2')).toBeVisible();
});

test('editing a card saves a new revision and clears its approval', async ({
  page,
}) => {
  await importApprovedCard(page);
  const review = reviewArea(page);
  await expect(review.getByRole('textbox', { name: 'Target' })).toHaveValue(
    'awkward',
  );
  await expect(
    deliveryArea(page).getByRole('checkbox', { name: 'awkward · revision 1' }),
  ).toBeVisible();

  await review.getByRole('textbox', { name: 'Meaning:' }).fill(editedMeaning);
  await expect(review.getByRole('article').nth(1)).toContainText(editedMeaning);
  await expect(review.getByText('Save your changes first.')).toBeVisible();
  await review.getByRole('button', { name: 'Save changes' }).click();

  await expect(
    review.getByRole('button', { name: 'Approve this revision' }),
  ).toBeEnabled();
  await expect(
    review.getByText('Approved for this exact revision.'),
  ).toHaveCount(0);
  await expect(
    deliveryArea(page).getByRole('checkbox', {
      name: 'awkward · revision 2 · needs approval',
    }),
  ).toBeVisible();

  await page.reload();
  await expect(
    reviewArea(page).getByRole('textbox', { name: 'Meaning:' }),
  ).toHaveValue(editedMeaning);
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
  ).toHaveCount(5);

  await review.getByRole('button', { name: 'Retry this item' }).click();
  await review.getByRole('button', { name: 'Confirm generation' }).click();
  await expect(
    review.getByRole('button', { name: 'Generate replacement' }),
  ).toHaveCount(6);
  await expect(review.getByText('Audio issue: temporary')).toHaveCount(0);
  // Five first-pass clips, one failure, one retry: no clip was generated twice.
  expect(world.speech.calls).toBe(7);
});

test('delivery needs an explicit confirmation and a repeat creates no duplicate', async ({
  page,
  world,
}) => {
  const preview = await prepareDelivery(page);
  await expect(
    preview.getByText('Profile: Disposable · Deck: English::Test · ID: 2'),
  ).toBeVisible();
  await expect(
    preview.getByText('awkward · revision 1 · create'),
  ).toBeVisible();
  const confirm = preview.getByRole('button', { name: 'Confirm send to Anki' });
  await expect(confirm).toBeDisabled();
  expect(world.anki.notes).toHaveLength(0);

  await preview.getByRole('checkbox', { name: /I reviewed/ }).check();
  await confirm.click();
  await expect(
    deliveryArea(page)
      .getByText(
        'Created and verified in Anki. Anki note 100. 6 audio placements.',
      )
      .first(),
  ).toBeVisible();
  expect(world.anki.notes).toHaveLength(1);

  await page.reload();
  await chooseDeck(page, 'English::Test');
  const repeat = await previewDelivery(page, 'awkward');
  await expect(
    repeat.getByText('awkward · revision 1 · unchanged · complete'),
  ).toBeVisible();
  await repeat.getByRole('checkbox', { name: /I reviewed/ }).check();
  await repeat.getByRole('button', { name: 'Confirm send to Anki' }).click();
  await expect(
    deliveryArea(page).getByText('Delivery attempt finished.', {
      exact: false,
    }),
  ).toBeVisible();
  expect(world.anki.notes).toHaveLength(1);
  expect(world.anki.calls.filter((call) => call === 'notes.create')).toEqual([
    'notes.create',
  ]);
  expect(world.anki.calls).not.toContain('notes.update');
});

test('a delivered note is loaded and updated in place', async ({
  page,
  world,
}) => {
  await deliverOneCard(page);
  const { area, preview } = await prepareMeaningUpdate(page);
  await expect(
    preview.getByText(/1 text field and 0 audio clips change/),
  ).toBeVisible();
  const update = preview.getByRole('button', { name: 'Update in Anki' });
  await expect(update).toBeDisabled();

  await preview
    .getByRole('checkbox', { name: /I reviewed the changes/ })
    .check();
  await update.click();
  await expect(area.getByRole('alert')).toContainText('verified in place');
  expect(world.anki.notes).toHaveLength(1);
  expect(world.anki.notes[0]!.id).toBe('100');
  expect(world.anki.notes[0]!.fields.Meaning).toBe(editedMeaning);
  expect(world.anki.updateCount).toBe(1);
});

test('a partial audio failure while updating a note is not shown as success', async ({
  page,
  world,
}) => {
  await deliverOneCard(page);
  const area = page.getByRole('region', { name: 'Update existing Anki notes' });
  await area
    .getByRole('button', { name: 'Load supported notes from deck' })
    .click();
  await area.getByRole('button', { name: 'Load awkward' }).click();
  await area
    .getByRole('textbox', { name: 'Example', exact: true })
    .fill('There was a very awkward silence after his comment.');
  await area.getByRole('button', { name: 'Save and continue' }).click();

  const audio = area.getByRole('region', { name: '2. Prepare audio' });
  await audio
    .getByRole('button', { name: /^Generate audio for 1 changed sentence/ })
    .click();
  world.speech.failNext = 1;
  await audio.getByRole('button', { name: 'Confirm audio generation' }).click();

  const outcome = audio.getByText(/still needs audio/);
  await expect(outcome).toBeVisible();
  await expect(outcome).toHaveClass(/warning/);
  await expect(audio.locator('.status.success')).toHaveCount(0);
  expect(world.anki.updateCount).toBe(0);
});

test('an update blocked by an open Anki editor is reported and changes nothing', async ({
  page,
  world,
}) => {
  await deliverOneCard(page);
  const { area, preview } = await prepareMeaningUpdate(page);
  await preview
    .getByRole('checkbox', { name: /I reviewed the changes/ })
    .check();

  world.anki.editorConflictOnUpdate = true;
  await preview.getByRole('button', { name: 'Update in Anki' }).click();
  await expect(area.getByRole('alert')).toContainText(
    'an affected editor is open',
  );
  expect(world.anki.updateCount).toBe(0);
  expect(world.anki.notes[0]!.fields.Meaning).not.toBe(editedMeaning);
});

test('cards are imported, approved, and voiced while Anki is unavailable', async ({
  page,
  world,
}) => {
  // A fresh page load with Anki closed, the usual way the app is opened.
  world.anki.unavailable = true;
  await page.reload();
  const connection = page.getByRole('status').first();
  await expect(connection).toContainText('Anki is unavailable');
  // A warning, never the success style.
  await expect(connection).toHaveClass(/warning/);
  await expect(page.getByLabel('Destination deck')).toHaveCount(0);

  await importApprovedCard(page);
  await generateQueuedAudio(page);
  await expect(
    reviewArea(page).getByRole('button', { name: 'Generate replacement' }),
  ).toHaveCount(6);
  await expect(
    deliveryArea(page).getByRole('button', { name: 'Preview Anki delivery' }),
  ).toBeDisabled();
  await expect(
    deliveryArea(page).getByText(/^Anki is not running/),
  ).toBeVisible();

  world.anki.unavailable = false;
  await page.getByRole('button', { name: 'Refresh', exact: true }).click();
  await expect(connection).toContainText('Connected to Anki fake · Disposable');
  await expect(connection).toHaveClass(/success/);
  await expect(
    deliveryArea(page).getByText('Choose a destination deck above.'),
  ).toBeVisible();
  await expect(page.getByLabel('Destination deck')).toBeVisible();
  expect(world.anki.notes).toHaveLength(0);
});
