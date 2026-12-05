import { addNoteType, wordSentenceType } from '../helpers/fake-anki';
import { expect, test } from './fixtures';
import { openView } from './steps';

test('Note types lists the collection read only, with fields, templates, and cards per note', async ({
  page,
  world,
}) => {
  addNoteType(world.anki, wordSentenceType);
  addNoteType(world.anki, {
    name: 'Cloze',
    kind: 'cloze',
    fields: ['Text'],
    templates: [
      { name: 'Cloze', questionHtml: '{{cloze:Text}}', answerHtml: '' },
    ],
  });
  await openView(page, 'Note types');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText([
    'Note types',
  ]);
  const list = page.getByRole('list', { name: 'Note types' });
  await expect(list.getByRole('button')).toHaveCount(2);
  await expect(list.getByRole('button', { name: /Cloze/ })).toContainText(
    'Not supported',
  );

  await list.getByRole('button', { name: /Word \+ sentence/ }).click();
  const detail = page.getByRole('region', { name: 'Word + sentence' });
  await expect(detail.getByRole('listitem')).toHaveText([
    ...wordSentenceType.fields,
    'Recognize',
    'Recall',
  ]);
  await expect(detail).toContainText('Up to 2 cards per note');
  const writes = world.anki.calls.filter((call) =>
    /create|update|store/.test(call),
  );
  expect(writes).toEqual([]);
});

test('Note types shows Anki as unavailable instead of an empty list', async ({
  page,
  world,
}) => {
  world.anki.unavailable = true;
  await openView(page, 'Settings');
  await page.getByRole('button', { name: 'Reconnect' }).click();
  await openView(page, 'Note types');
  // The closed Import panel holds the same notice, so look in the view only.
  await expect(
    page
      .getByRole('main')
      .getByText(/reconnect in Settings to see its note types/),
  ).toBeVisible();
  await expect(page.getByRole('list', { name: 'Note types' })).toHaveCount(0);
});

test('the template preview applies template CSS but blocks scripts, network requests, and navigation', async ({
  page,
  world,
}) => {
  addNoteType(world.anki, {
    name: 'Hostile',
    fields: ['Front'],
    templates: [
      {
        name: 'Card 1',
        questionHtml:
          '<div class="word">{{Front}}</div><script>document.body.dataset.ran = "yes"</script><img src="http://evil.test/i.png" onerror="document.body.dataset.ran = \'img\'"><a id="away" href="http://evil.test/">away</a>',
        answerHtml:
          '{{FrontSide}}<meta http-equiv="refresh" content="0;url=http://evil.test/">',
      },
    ],
    css: '@import url(http://evil.test/x.css); .word { font-size: 31px; color: rgb(1, 2, 3); }',
  });
  // Chromium reports each blocked attempt as a failed request with its reason.
  const outside: string[] = [];
  page.on('requestfailed', (request) => {
    if (!request.url().startsWith('http://127.0.0.1'))
      outside.push(request.failure()?.errorText ?? 'unknown');
  });
  page.on('requestfinished', (request) => {
    if (!request.url().startsWith('http://127.0.0.1'))
      outside.push(`sent: ${request.url()}`);
  });
  await openView(page, 'Note types');
  await page.getByRole('textbox', { name: 'Front' }).fill('cope');
  await page.getByRole('button', { name: 'Show preview' }).click();

  const front = page.frameLocator('iframe[title="Front of Card 1"]');
  const word = front.locator('.word');
  await expect(word).toHaveText('cope');
  await expect(word).toHaveCSS('font-size', '31px');
  await expect(word).toHaveCSS('color', 'rgb(1, 2, 3)');
  await expect(front.locator('body')).not.toHaveAttribute('data-ran', /.*/);
  const back = page.frameLocator('iframe[title="Back of Card 1"]');
  await expect(back.locator('.word')).toHaveText('cope');

  // Clicking a link cannot leave the app: the app's policy blocks other sites.
  await front.locator('#away').click();
  await page.waitForTimeout(500);
  expect(outside.length).toBeGreaterThan(0);
  expect(new Set(outside)).toEqual(new Set(['csp']));
  await expect(page.getByRole('heading', { level: 1 })).toHaveText([
    'Note types',
  ]);
  await expect(page.getByText(/scripts and media are not shown/)).toBeVisible();
});
