import { addNoteType, wordSentenceType } from '../helpers/fake-anki';
import { wordSentenceJson } from '../helpers/mapped-fixtures';
import { expect, test } from './fixtures';
import { chooseRole, mapWordSentence } from './mapped-steps';
import { openView } from './steps';

test('imports mapped cards from JSON, edits and approves them outside the browser, and previews them', async ({
  page,
  world,
}) => {
  addNoteType(world.anki, wordSentenceType);
  await mapWordSentence(page);

  await page.getByRole('button', { name: /Import cards/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Import cards' });
  await dialog
    .getByRole('combobox', { name: 'Card type' })
    .last()
    .selectOption({ label: 'Word + sentence (mapped)' });
  await dialog.getByRole('textbox', { name: 'JSON' }).fill(wordSentenceJson);
  await dialog.getByRole('button', { name: 'Preview import' }).click();
  await expect(
    dialog.getByText('Definition is required but empty.'),
  ).toBeVisible();
  await expect(
    dialog.getByText('“Word audio” is filled in by the app. Remove it.'),
  ).toBeVisible();
  await dialog.getByRole('button', { name: 'Save selected cards' }).click();
  await expect(page.getByText('Saved 2 mapped card(s).')).toBeVisible();

  const list = page.getByRole('list', { name: 'Mapped card list' });
  await expect(list.getByRole('button')).toHaveCount(2);
  await expect(page.getByRole('heading', { name: 'resilient' })).toBeVisible();
  const sentence = page.getByRole('textbox', { name: /^Sentence/ });
  await expect(sentence).toHaveValue(
    'She stayed resilient.\nTowns can be resilient.',
  );

  // Editing blocks other cards and views until saved; saving clears approval.
  await page
    .getByRole('textbox', { name: /^Definition/ })
    .fill('able to recover');
  await expect(list.getByRole('button', { name: /thrive/ })).toHaveAttribute(
    'aria-disabled',
    'true',
  );
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText('revision 2')).toBeVisible();
  await page.getByRole('button', { name: 'Approve this revision' }).click();
  await expect(page.getByText('Approved revision 2')).toBeVisible();
  await expect(list.getByRole('button', { name: /resilient/ })).toContainText(
    'Approved',
  );

  await page
    .getByRole('combobox', { name: 'Card template' })
    .selectOption('Recall');
  await page.getByRole('button', { name: 'Preview saved card' }).click();
  const back = page.frameLocator('iframe[title="Back of Recall"]');
  await expect(back.locator('body')).toContainText('resilient');

  // A required field emptied in an edit blocks approval with the reason.
  await page.getByRole('textbox', { name: /^Definition/ }).fill('');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(
    page.getByText('Definition is required but empty.'),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Approve this revision' }),
  ).toBeDisabled();
  expect(
    world.anki.calls.filter((call) => /create|update|store/.test(call)),
  ).toEqual([]);
});

test('after a remap, cards move to the newest mapping with approval cleared', async ({
  page,
  world,
}) => {
  addNoteType(world.anki, wordSentenceType);
  await mapWordSentence(page);
  await page.getByRole('button', { name: /Import cards/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Import cards' });
  await dialog
    .getByRole('combobox', { name: 'Card type' })
    .last()
    .selectOption({ label: 'Word + sentence (mapped)' });
  await dialog.getByRole('textbox', { name: 'JSON' }).fill(wordSentenceJson);
  await dialog.getByRole('button', { name: 'Preview import' }).click();
  await dialog.getByRole('button', { name: 'Save selected cards' }).click();
  await page.getByRole('button', { name: 'Approve this revision' }).click();
  await expect(page.getByText('Approved revision 1')).toBeVisible();

  const model = world.anki.models[0]!;
  model.fields = [...(model.fields as object[]), { name: 'Picture' }];
  await openView(page, 'Note types');
  await page.getByRole('button', { name: 'Reload note types' }).click();
  await page.getByRole('button', { name: 'Remap fields' }).click();
  await chooseRole(page, 'Picture', 'Text');
  await page.getByRole('button', { name: 'Save new mapping version' }).click();
  await expect(page.getByText('Mapping saved in the app.')).toBeVisible();

  await openView(page, 'Cards');
  await page.getByRole('button', { name: 'Mapped note type cards' }).click();
  await expect(
    page.getByText(/uses an older mapping of Word \+ sentence/),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Approve this revision' }),
  ).toBeDisabled();
  await page
    .getByRole('button', { name: 'Move cards to the newest mapping' })
    .click();
  await expect(
    page.getByText('Cards moved to the newest mapping.'),
  ).toBeVisible();
  await expect(page.getByText('Needs approval')).toBeVisible();
  await expect(page.getByRole('textbox', { name: /^Picture/ })).toHaveValue('');
});
