import { addNoteType, wordSentenceType } from '../helpers/fake-anki';
import { expect, test } from './fixtures';
import { openView } from './steps';
import { chooseRole, mapWordSentence } from './mapped-steps';

test('maps a note type, explains blocked saves, and marks it stale after a change in Anki', async ({
  page,
  world,
}) => {
  addNoteType(world.anki, wordSentenceType);
  await openView(page, 'Note types');
  await page.getByRole('button', { name: 'Map fields' }).click();

  // Audio without a source cannot be saved; the reason is listed.
  await chooseRole(page, 'Word audio', 'Audio');
  const save = page.getByRole('button', { name: 'Save mapping' });
  await expect(save).toBeDisabled();
  await expect(
    page.getByRole('list', { name: 'Mapping checks' }),
  ).toContainText(
    'Word audio must voice a vocabulary target or examples field.',
  );
  await page.getByRole('button', { name: 'Cancel' }).click();

  await mapWordSentence(page);
  const row = page
    .getByRole('list', { name: 'Note types' })
    .getByRole('button', { name: /Word \+ sentence/ });
  await expect(row).toContainText('Mapped');
  await expect(page.getByText('Word audio: Audio, voices Word')).toBeVisible();
  expect(
    world.anki.calls.filter((call) => /create|update|store/.test(call)),
  ).toEqual([]);

  // A field added in Anki makes the mapping stale; remapping keeps old roles.
  const model = world.anki.models[0]!;
  model.fields = [...(model.fields as object[]), { name: 'Picture' }];
  await page.getByRole('button', { name: 'Reload note types' }).click();
  await expect(row).toContainText('Mapping out of date');
  await page.getByRole('button', { name: 'Remap fields' }).click();
  await expect(
    page.getByRole('combobox', { name: 'Role for Word', exact: true }),
  ).toHaveValue('target');
  await expect(
    page.getByRole('combobox', { name: 'Role for Picture' }),
  ).toHaveValue('');
  await expect(
    page.getByRole('button', { name: 'Save new mapping version' }),
  ).toBeDisabled();
  await expect(page.getByText('“Picture” has no role yet.')).toBeVisible();
  await chooseRole(page, 'Picture', 'Not managed by the app');
  await page.getByRole('button', { name: 'Save new mapping version' }).click();
  await expect(row).toContainText('Mapped');
});
