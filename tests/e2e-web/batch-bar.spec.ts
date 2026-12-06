import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import {
  approveCurrentCard,
  batchBar,
  chooseDeck,
  deliverOneCard,
  deliveryArea,
  definitionBox,
  editedMeaning,
  editFields,
  fixtureCards,
  generateQueuedAudio,
  importCards,
  openView,
  previewDelivery,
  reviewArea,
} from './steps';

test.use({ wordSentence: true });

function summary(page: Page) {
  return batchBar(page).getByText(/ to review · /);
}

function cardRow(page: Page, target: string) {
  return page
    .getByRole('list', { name: 'Card list' })
    .getByRole('button', { name: new RegExp(target) });
}

async function importTwoCards(page: Page) {
  await importCards(page, fixtureCards);
  await expect(cardRow(page, 'draining')).toBeVisible();
}

async function approveBoth(page: Page) {
  await approveCurrentCard(page);
  await cardRow(page, 'draining').click();
  await approveCurrentCard(page);
  // Wait until both cards' audio status has loaded before batching.
  await expect(summary(page)).toHaveText(
    '0 to review · 4 missing clips · 0 failed · 0 ready to send',
  );
}

test('the bar counts work and generated clips are included automatically', async ({
  page,
}) => {
  await importTwoCards(page);
  await approveCurrentCard(page);
  await expect(summary(page)).toHaveText(
    '1 to review · 2 missing clips · 0 failed · 0 ready to send',
  );

  const bar = batchBar(page);
  await bar
    .getByRole('button', { name: 'Generate missing and retry failed' })
    .click();
  const preview = bar.getByRole('region', { name: 'Batch audio preview' });
  await expect(
    preview.getByText(/^1 card\(s\) · 2 clips · \d+ new characters$/),
  ).toBeVisible();
  await expect(
    preview.getByText(
      'Voice: Sarah. Provider report: 0 used / 10000 limit (free).',
    ),
  ).toBeVisible();
  await preview
    .getByRole('button', { name: 'Confirm batch generation' })
    .click();

  await expect(
    bar.getByText(/^Generated audio for 1 of 1 card\(s\)\./),
  ).toHaveClass(/success/);
  await expect(summary(page)).toHaveText(
    '1 to review · 0 missing clips · 0 failed · 1 ready to send',
  );
  const boxes = reviewArea(page).getByRole('list').getByRole('checkbox');
  await expect(boxes).toHaveCount(2);
  for (const box of await boxes.all()) await expect(box).toBeChecked();
});

test('a failed clip is counted, its successes kept, and the batch retries it', async ({
  page,
  world,
}) => {
  await importTwoCards(page);
  await approveCurrentCard(page);
  world.speech.failNext = 1;
  await generateQueuedAudio(page);

  await expect(
    batchBar(page).getByText(/1 clip\(s\) failed; successes are kept/),
  ).toHaveClass(/warning/);
  await expect(summary(page)).toHaveText(
    '1 to review · 0 missing clips · 1 failed · 0 ready to send',
  );
  await expect(
    reviewArea(page).getByRole('button', { name: 'Generate replacement' }),
  ).toHaveCount(1);

  await generateQueuedAudio(page);
  await expect(summary(page)).toHaveText(
    '1 to review · 0 missing clips · 0 failed · 1 ready to send',
  );
  // Two clips, one failure, one retry: no clip was generated twice.
  expect(world.speech.calls).toBe(3);
});

test('the batch keeps running while another card is reviewed, and can stop', async ({
  page,
  world,
}) => {
  await importTwoCards(page);
  await approveBoth(page);
  world.speech.delayMs = 250;

  const bar = batchBar(page);
  await bar
    .getByRole('button', { name: 'Generate missing and retry failed' })
    .click();
  await bar.getByRole('button', { name: 'Confirm batch generation' }).click();
  await expect(
    bar.getByText(/^Generating audio for card 1 of 2/),
  ).toBeVisible();

  // Reviewing other cards stays possible during the batch.
  await cardRow(page, 'awkward').click();
  await expect(reviewArea(page).getByRole('heading', { level: 2 })).toHaveText(
    'awkward',
  );
  await bar.getByRole('button', { name: 'Stop after this card' }).click();

  await expect(
    bar.getByText(/^Generated audio for 1 of 2 card\(s\)\./),
  ).toContainText('Stopped on request.');
  await expect(summary(page)).toHaveText(
    '0 to review · 2 missing clips · 0 failed · 1 ready to send',
  );
});

test('disabled batch actions say why', async ({ page }) => {
  await importTwoCards(page);
  const bar = batchBar(page);
  await expect(
    bar.getByRole('button', { name: 'Generate missing and retry failed' }),
  ).toBeDisabled();
  await expect(
    bar.getByText('Generate: No clips need generating.'),
  ).toBeVisible();
  await expect(
    bar.getByText('Send: Choose a destination deck in the header.'),
  ).toBeVisible();

  await chooseDeck(page, 'English::Test');
  await expect(
    bar.getByText('Send: No cards are ready to send.'),
  ).toBeVisible();

  await definitionBox(await editFields(page)).fill(editedMeaning);
  await expect(
    bar.getByText('Generate: Save or discard your edits first.'),
  ).toBeVisible();
  await expect(
    bar.getByText('Send: Save or discard your edits first.'),
  ).toBeVisible();
  await expect(
    bar.getByRole('button', { name: 'Send ready cards' }),
  ).toHaveAccessibleDescription('Send: Save or discard your edits first.');
});

test('sending ready cards shows the destination and exact items and waits for confirmation', async ({
  page,
  world,
}) => {
  await importTwoCards(page);
  await approveBoth(page);
  await generateQueuedAudio(page);
  await chooseDeck(page, 'English::Test');
  await expect(summary(page)).toHaveText(
    '0 to review · 0 missing clips · 0 failed · 2 ready to send',
  );

  const preview = await previewDelivery(page);
  await expect(
    preview.getByText('Disposable · English::Test', { exact: true }),
  ).toBeVisible();
  await expect(
    preview.getByText(/^Word \+ sentence: up to 2 card/),
  ).toBeVisible();
  const items = preview.getByRole('listitem');
  await expect(items.filter({ hasText: 'awkward' })).toContainText(
    'Word + sentence · revision 1 · New note',
  );
  await expect(items.filter({ hasText: 'draining' })).toContainText(
    'Word + sentence · revision 1 · New note',
  );
  await expect(
    preview.getByRole('button', { name: 'Confirm send to Anki' }),
  ).toBeDisabled();

  await preview.getByRole('button', { name: 'Cancel' }).click();
  await expect(
    deliveryArea(page).getByRole('region', { name: 'Anki delivery preview' }),
  ).toHaveCount(0);
  expect(world.anki.notes).toHaveLength(0);
  expect(world.anki.calls).not.toContain('notes.create');
});

test('a selection made on a queued card during the batch is kept', async ({
  page,
  world,
}) => {
  await importTwoCards(page);
  await approveBoth(page);
  world.speech.delayMs = 400;

  const bar = batchBar(page);
  await bar
    .getByRole('button', { name: 'Generate missing and retry failed' })
    .click();
  await bar.getByRole('button', { name: 'Confirm batch generation' }).click();
  await expect(
    bar.getByText(/^Generating audio for card 1 of 2/),
  ).toBeVisible();

  // While the first card generates, leave one clip out on the queued card.
  await cardRow(page, 'draining').click();
  const sentence = reviewArea(page)
    .getByRole('list')
    .getByRole('checkbox', { name: /^Sentence/ });
  await sentence.click();
  await expect(sentence).not.toBeChecked({ timeout: 10_000 });

  await expect(
    bar.getByText(/^Generated audio for 2 of 2 card\(s\)\./),
  ).toBeVisible({
    timeout: 20_000,
  });
  await expect(cardRow(page, 'draining')).toContainText('1/1 clips');
  await expect(cardRow(page, 'awkward')).toContainText('2/2 clips');
});

test('a batch keeps running while In Anki is shown', async ({
  page,
  world,
}) => {
  await deliverOneCard(page);
  await importCards(page, [fixtureCards[1]]);
  await cardRow(page, 'draining').click();
  await approveCurrentCard(page);
  world.speech.delayMs = 300;

  const bar = batchBar(page);
  await bar
    .getByRole('button', { name: 'Generate missing and retry failed' })
    .click();
  await bar.getByRole('button', { name: 'Confirm batch generation' }).click();
  await expect(
    bar.getByText(/^Generating audio for card 1 of 1/),
  ).toBeVisible();

  await openView(page, 'In Anki');
  await page.getByRole('button', { name: 'Load mapped notes' }).click();
  await expect(
    page.getByRole('list', { name: 'Mapped notes in Anki' }),
  ).toContainText('awkward');
  await openView(page, 'Cards');
  await expect(
    bar.getByText(/^Generated audio for 1 of 1 card\(s\)\./),
  ).toBeVisible({
    timeout: 20_000,
  });
  await expect(cardRow(page, 'draining')).toContainText('2/2 clips');
  expect(world.speech.calls).toBe(4);
});
