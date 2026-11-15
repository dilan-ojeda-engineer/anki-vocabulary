// PostToolUse hook: format the file Claude just wrote with the project's
// Prettier settings. Files outside the project, ignored by .prettierignore,
// or without a Prettier parser are left alone. Never blocks the edit.
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import * as prettier from 'prettier';

let input = '';
for await (const chunk of process.stdin) input += chunk;

try {
  const data = JSON.parse(input || '{}');
  const file = data?.tool_response?.filePath ?? data?.tool_input?.file_path;
  if (!file) process.exit(0);

  const root = process.env.CLAUDE_PROJECT_DIR ?? process.cwd();
  const absolute = path.resolve(root, file);
  const relative = path.relative(root, absolute);
  if (relative.startsWith('..') || path.isAbsolute(relative)) process.exit(0);

  const info = await prettier.getFileInfo(absolute, {
    ignorePath: path.join(root, '.prettierignore'),
  });
  if (info.ignored || !info.inferredParser) process.exit(0);

  const source = readFileSync(absolute, 'utf8');
  const options = (await prettier.resolveConfig(absolute)) ?? {};
  const formatted = await prettier.format(source, {
    ...options,
    filepath: absolute,
  });
  if (formatted !== source) writeFileSync(absolute, formatted);
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  process.stderr.write(`Prettier hook skipped this file: ${message}\n`);
}
