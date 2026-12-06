import type { Page } from '@playwright/test';
import { addNoteType, wordSentenceType } from '../helpers/fake-anki';
import { wordSentenceJson } from '../helpers/mapped-fixtures';
import { expect, test } from './fixtures';
import { importAndApproveMapped } from './mapped-steps';
import { chooseDeck, openView } from './steps';

async function generateAudio(page: Page) {
  await page.getByRole('button', { name: 'Generate all missing' }).click();
  await page.getByRole('button', { name: 'Confirm generation' }).click();
  await expect(
    page.getByRole('list', { name: 'Audio clips' }).getByText(/^complete ·/),
  ).toHaveCount(2);
}

test('updates a delivered mapped note in place and blocks notes edited in Anki', async ({
  page,
  world,
}) => {
  addNoteType(world.anki, wordSentenceType);
  await importAndApproveMapped(page, wordSentenceJson);
  await generateAudio(page);
  await chooseDeck(page, 'English::Test');
  await page.getByRole('button', { name: 'Send ready cards' }).click();
  await page.getByRole('checkbox', { name: /I reviewed these cards/ }).check();
  await page.getByRole('button', { name: 'Confirm send to Anki' }).click();
  await expect(page.getByText('Created and verified in Anki.')).toBeVisible();
  const note = world.anki.notes[0]!;

  // Change the card, approve it again; its audio text is unchanged.
  await page.getByRole('button', { name: 'Edit fields' }).click();
  await page
    .getByRole('textbox', { name: /^Definition/ })
    .fill('able to bounce back');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await page.getByRole('button', { name: 'Approve this revision' }).click();
  await expect(
    page.getByText('Approved for this exact revision.'),
  ).toBeVisible();
  await generateAudio(page);
  await expect(
    page
      .getByRole('list', { name: 'Card list' })
      .getByRole('button', { name: /resilient/ }),
  ).toContainText('Changed after sending');

  await openView(page, 'In Anki');
  await page.getByRole('button', { name: 'Load mapped notes' }).click();
  const notes = page.getByRole('list', { name: 'Mapped notes in Anki' });
  await expect(notes).toContainText('Can update');
  await notes.getByRole('button', { name: 'Review changes' }).click();
  const row = page.getByRole('row', { name: /Definition/ });
  await expect(row).toContainText('able to recover quickly');
  await expect(row).toContainText('able to bounce back');
  const update = page.getByRole('button', { name: 'Update in Anki' });
  await expect(update).toBeDisabled();
  await page.getByRole('checkbox', { name: /I reviewed the changes/ }).check();
  await update.click();
  await expect(page.getByText(/Updated in place in Anki/)).toBeVisible();
  await expect(notes).toContainText('Up to date');
  expect(world.anki.notes).toHaveLength(1);
  expect(note.fields.Definition).toBe('able to bounce back');
  expect(
    world.anki.calls.filter((call) => call === 'notes.create'),
  ).toHaveLength(1);

  // An edit made in Anki is never overwritten.
  note.fields.Sentence = 'Edited by hand in Anki.';
  await page.getByRole('button', { name: 'Load mapped notes' }).click();
  await expect(notes).toContainText('Edited in Anki');
  await expect(
    notes.getByRole('button', { name: 'Review changes' }),
  ).toHaveCount(0);
});
