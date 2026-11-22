import { addNoteType, wordSentenceType } from '../helpers/fake-anki';
import { wordSentenceJson } from '../helpers/mapped-fixtures';
import { expect, test } from './fixtures';
import { importAndApproveMapped } from './mapped-steps';
import { chooseDeck } from './steps';

test('sends approved mapped cards as tagged notes after an explicit confirmation', async ({
  page,
  world,
}) => {
  addNoteType(world.anki, wordSentenceType);
  await importAndApproveMapped(page, wordSentenceJson);
  await page
    .getByRole('button', { name: 'Generate 3 missing clip(s)' })
    .click();
  await page.getByRole('button', { name: 'Confirm generation' }).click();
  await expect(
    page.getByRole('list', { name: 'Audio clips' }).getByText('Ready'),
  ).toHaveCount(3);

  const send = page.getByRole('button', { name: 'Send ready cards' });
  await expect(send).toBeDisabled();
  await expect(
    page.getByText('Choose a destination deck in the header.', { exact: true }),
  ).toBeVisible();
  await chooseDeck(page, 'English::Test');
  await send.click();

  const panel = page.getByRole('region', {
    name: 'Confirm destination and cards',
  });
  await expect(panel).toContainText('Disposable · English::Test');
  await expect(panel).toContainText(
    'Word + sentence: up to 2 card(s) per note (Recognize, Recall)',
  );
  await expect(panel).toContainText('av-source::');
  await expect(
    panel.getByRole('list', { name: 'Cards to send' }),
  ).toContainText('resilient');
  const confirm = page.getByRole('button', { name: 'Confirm send to Anki' });
  await expect(confirm).toBeDisabled();
  expect(world.anki.notes).toHaveLength(0);
  await page.getByRole('checkbox', { name: /I reviewed these cards/ }).check();
  await confirm.click();

  await expect(
    page.getByRole('heading', { name: 'Last delivery result' }),
  ).toBeVisible();
  await expect(page.getByText('Created and verified in Anki.')).toBeVisible();
  expect(world.anki.notes).toHaveLength(1);
  expect(world.anki.notes[0]!.tags).toContain('anki-vocabulary');
  expect(world.anki.notes[0]!.cardIds).toHaveLength(2);
  expect(world.anki.calls).not.toContain('noteTypes.create');
  await expect(
    page
      .getByRole('list', { name: 'Mapped card list' })
      .getByRole('button', { name: /resilient/ }),
  ).toContainText('Sent');
});
