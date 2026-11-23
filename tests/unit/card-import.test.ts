import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { previewImport } from '../../src/server/card-import';
import { WorkspaceStore } from '../../src/server/workspace';
import { createApiHandler } from '../../src/server/http';
import { englishCoachFieldsFixture } from '../../src/shared/fixtures/workflow';
import { cardText } from '../../src/shared/card-display';
import { removeFolder } from '../helpers/temp';
import { sql } from '../helpers/database';

const fields = {
  ...englishCoachFieldsFixture,
  spanishPronunciation:
    'Keep the first syllable stressed; avoid adding a final vowel.',
  examples: [...englishCoachFieldsFixture.examples, 'The timing felt awkward.'],
};
const folders: string[] = [];
const servers: ReturnType<typeof createServer>[] = [];
afterEach(async () => {
  await Promise.all(folders.splice(0).map((folder) => removeFolder(folder)));
  await Promise.all(
    servers
      .splice(0)
      .map(
        (server) =>
          new Promise<void>((resolve, reject) =>
            server.close((error) => (error ? reject(error) : resolve())),
          ),
      ),
  );
});

describe('AV-029 import and offline workspace', () => {
  it('allows import preview when saved workspace data cannot load', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'anki-import-'));
    folders.push(directory);
    await writeFile(join(directory, 'workspace.json'), '{invalid');
    const expectedHosts = new Set<string>();
    const handler = createApiHandler({
      expectedHosts,
      expectedOrigins: new Set(['http://allowed.test']),
      readStatus: async () => ({
        server: { status: 'ready' },
        anki: { status: 'unavailable', reason: 'not-running-or-unreachable' },
      }),
      workspace: new WorkspaceStore(directory),
      sessionToken: 'test-token',
    });
    const server = createServer((request, response) => {
      void handler(request, response).catch(() => {
        response.writeHead(500);
        response.end();
      });
    });
    servers.push(server);
    await new Promise<void>((resolve) =>
      server.listen(0, '127.0.0.1', resolve),
    );
    const address = server.address() as AddressInfo;
    expectedHosts.add(`127.0.0.1:${address.port}`);
    const base = `http://127.0.0.1:${address.port}`;
    const status = await fetch(`${base}/api/status`);
    expect(status.headers.get('x-workspace-token')).toBe('test-token');
    const preview = await fetch(`${base}/api/import/preview`, {
      method: 'POST',
      headers: {
        origin: 'http://allowed.test',
        'content-type': 'application/json',
        'x-workspace-token': 'test-token',
      },
      body: JSON.stringify({
        format: 'json',
        text: JSON.stringify([fields]),
      }),
    });
    expect(preview.status).toBe(200);
    expect(
      ((await preview.json()) as { entries: unknown[] }).entries,
    ).toHaveLength(1);
  });
  it('keeps valid JSON cards while reporting invalid cards separately and survives a store restart', async () => {
    const input = {
      format: 'json' as const,
      text: JSON.stringify([fields, { ...fields, examples: [] }]),
    };
    const preview = previewImport(input);
    expect(preview.entries).toHaveLength(2);
    expect(preview.entries[0]?.issues).toEqual([]);
    expect(
      preview.entries[1]?.issues.some((issue) => issue.path === 'examples'),
    ).toBe(true);
    const directory = await mkdtemp(join(tmpdir(), 'anki-import-'));
    folders.push(directory);
    const store = new WorkspaceStore(directory);
    await expect(store.add(preview, [1, 2])).rejects.toThrow();
    expect((await store.read()).cards).toHaveLength(0);
    await store.add(preview, [1]);
    const recovered = await new WorkspaceStore(directory).read();
    expect(recovered.cards).toHaveLength(1);
    expect(recovered.cards[0]?.fields).toEqual(fields);
    expect(recovered.cards[0]?.originalText).toBe(input.text);
    // Saved once in the database, with its original values kept separately.
    expect(sql(directory, 'SELECT id, target FROM cards')).toEqual([
      { id: recovered.cards[0]!.id, target: fields.target },
    ]);
    expect(
      sql(
        directory,
        "SELECT COUNT(*) AS n FROM card_field_values WHERE version = 'original'",
      )[0]!.n,
    ).toBeGreaterThan(0);
  });

  it('validates official pasted headings and preserves the source', () => {
    const card = [
      fields.target,
      `“${fields.frontExample}”`,
      'What does this expression mean?',
      'Meaning:',
      fields.meaning,
      'Category:',
      fields.category,
      'Pronunciation tip:',
      'Native English:',
      fields.nativePronunciation,
      'For Spanish speakers:',
      fields.spanishPronunciation,
      'More examples:',
      ...fields.examples.map((item) => `- ${item}`),
      'Common collocations/chunks:',
      ...fields.chunks.map((item) => `- ${item}`),
      'Common mistake and usage note:',
      fields.usageNote,
      'Natural alternatives:',
      ...fields.alternatives.map((item) => `- ${item}`),
      'Spanish Translation:',
      fields.spanishTranslation,
    ].join('\n');
    const preview = previewImport({
      format: 'paste',
      text: `${card}\n---\n${card.replace('Spanish Translation:', 'Translation:')}`,
    });
    expect(preview.entries[0]?.fields).toEqual(fields);
    expect(preview.entries[0]?.originalText).toBe(`${card}\n`);
    expect(preview.entries[1]?.issues.length).toBeGreaterThan(0);
  });

  it('imports Markdown-formatted cards with blank front lines and long separators', () => {
    const plain = cardText(fields);
    const markdown = plain
      .replace(
        'awkward\n“I felt awkward asking for help.”\nWhat does this expression mean?',
        '**awkward**\n\n“I felt awkward asking for help.”\n\n**What does this expression mean?**',
      )
      .replace(
        /^(Meaning:|Category:|Pronunciation tip:|Native English:|For Spanish speakers:|More examples:|Common collocations\/chunks:|Common mistake and usage note:|Natural alternatives:|Spanish Translation:)/gm,
        '**$1**',
      )
      .replace(
        '- There was an awkward pause.',
        '- “There was an awkward pause.”',
      )
      .replace('Feeling uncomfortable', 'Feeling **uncomfortable**');
    const input = `${markdown}\n\n-------\n\n${markdown}`;
    const preview = previewImport({ format: 'paste', text: input });
    expect(preview.entries).toHaveLength(2);
    expect(preview.entries.every((entry) => entry.issues.length === 0)).toBe(
      true,
    );
    expect(preview.entries[0]?.fields).toMatchObject({
      target: 'awkward',
      meaning: fields.meaning,
      examples: fields.examples,
    });
    expect(preview.entries[0]?.originalText).toContain('**awkward**');
  });

  it('retains exact quoted CSV source rows and rejects malformed list cells', () => {
    const keys = Object.keys(fields);
    const encode = (value: unknown) =>
      `"${String(Array.isArray(value) ? JSON.stringify(value) : (value ?? '')).replaceAll('"', '""')}"`;
    const row = keys
      .map((key) => encode(fields[key as keyof typeof fields]))
      .join(',');
    const bad = row.replace('"[""There was', '"not-json');
    const preview = previewImport({
      format: 'csv',
      text: `${keys.join(',')}\n${row}\n${bad}`,
    });
    expect(preview.entries[0]?.issues).toEqual([]);
    expect(preview.entries[0]?.originalText).toBe(row);
    expect(preview.entries[1]?.issues.length).toBeGreaterThan(0);
  });

  it('isolates an unclosed quoted row and accepts multiline, non-ASCII TSV', () => {
    const keys = Object.keys(fields);
    const values = keys.map((key) => {
      const value = fields[key as keyof typeof fields];
      return `"${String(Array.isArray(value) ? JSON.stringify(value) : (value ?? '')).replaceAll('"', '""')}"`;
    });
    values[keys.indexOf('meaning')] =
      '"Feeling incómodo\nin a social situation."';
    const valid = values.join('\t');
    const preview = previewImport({
      format: 'tsv',
      text: `${keys.join('\t')}\n${valid}\n"unclosed`,
    });
    expect(preview.entries).toHaveLength(2);
    expect(preview.entries[0]?.issues).toEqual([]);
    expect(preview.entries[0]?.originalText).toBe(valid);
    expect(
      preview.entries[1]?.issues.some((issue) =>
        issue.message.includes('Unclosed'),
      ),
    ).toBe(true);
  });

  it('fails closed on a malformed persisted card without replacing the workspace', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'anki-import-'));
    folders.push(directory);
    const file = join(directory, 'workspace.json');
    const malformed = JSON.stringify({
      version: 1,
      cards: [
        {
          id: '19e90b2a-c9a0-42b7-9551-6b140edb4800',
          profileVersion: 'av005-5',
          originalText: 'bad',
          fields: { target: 'awkward' },
          importedAt: new Date().toISOString(),
        },
      ],
    });
    await writeFile(file, malformed);
    const store = new WorkspaceStore(directory);
    await expect(store.read()).rejects.toThrow();
    await expect(
      store.add(
        previewImport({ format: 'json', text: JSON.stringify([fields]) }),
        [1],
      ),
    ).rejects.toThrow();
    expect(await readFile(file, 'utf8')).toBe(malformed);
  });

  it('ignores an abandoned temporary write and keeps the last committed cards', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'anki-import-'));
    folders.push(directory);
    const store = new WorkspaceStore(directory);
    await store.add(
      previewImport({ format: 'json', text: JSON.stringify([fields]) }),
      [1],
    );
    await writeFile(
      join(directory, 'workspace-interrupted.tmp'),
      '{incomplete',
    );
    expect((await new WorkspaceStore(directory).read()).cards).toHaveLength(1);
  });
});
