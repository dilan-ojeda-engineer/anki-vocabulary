import { addNoteType, wordSentenceType } from '../helpers/fake-anki';
import { expect, test } from './fixtures';
import { openView } from './steps';
import { fieldRow, mapWordSentence } from './mapped-steps';

test('saves a note type structure, explains blocked saves, and asks for review after a change in Anki', async ({
  page,
  world,
}) => {
  addNoteType(world.anki, wordSentenceType);
  await openView(page, 'Note types');
  await page.getByRole('button', { name: 'Set up fields' }).click();

  // The first field's sound needs a field to go in; the reason is listed.
  await fieldRow(page, 'Word')
    .getByRole('checkbox', { name: 'Needs audio' })
    .check();
  const save = page.getByRole('button', { name: 'Save structure' });
  await expect(save).toBeDisabled();
  await expect(
    page.getByRole('list', { name: 'Structure checks' }),
  ).toContainText(
    "The first field's sound must go in another field, not in Word itself, so its text stays plain for Anki's duplicate check.",
  );
  await page.getByRole('button', { name: 'Cancel' }).click();

  await mapWordSentence(page);
  const row = page
    .getByRole('list', { name: 'Note types' })
    .getByRole('button', { name: /Word \+ sentence/ });
  await expect(row).toContainText('Structure saved');
  await expect(page.getByText("Word audio: holds Word's sound")).toBeVisible();
  expect(
    world.anki.calls.filter((call) => /create|update|store/.test(call)),
  ).toEqual([]);

  // A field added in Anki asks for review; settings are kept by field name.
  const model = world.anki.models[0]!;
  model.fields = [...(model.fields as object[]), { name: 'Picture' }];
  await page.getByRole('button', { name: 'Reload note types' }).click();
  await expect(row).toContainText('Changed in Anki – review');
  await page.getByRole('button', { name: 'Review structure' }).click();
  await expect(
    fieldRow(page, 'Word').getByRole('checkbox', { name: 'Needs audio' }),
  ).toBeChecked();
  await expect(
    fieldRow(page, 'Picture').getByRole('checkbox', { name: 'Required' }),
  ).not.toBeChecked();
  await page
    .getByRole('button', { name: 'Save new structure version' })
    .click();
  await expect(row).toContainText('Structure saved');
});
