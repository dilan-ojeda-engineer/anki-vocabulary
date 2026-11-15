// Stop hook: when source or test files have uncommitted changes, run the
// typecheck and lint scripts. On failure, Claude is asked once to fix the
// problems before finishing; a second failure is reported, not looped.
import { execSync } from 'node:child_process';
import process from 'node:process';

let input = '';
for await (const chunk of process.stdin) input += chunk;

let data;
try {
  data = JSON.parse(input || '{}');
} catch {
  data = {};
}

const root = process.env.CLAUDE_PROJECT_DIR ?? process.cwd();
const run = (command) =>
  execSync(command, { cwd: root, stdio: 'pipe', encoding: 'utf8' });
const tail = (text, lines = 40) =>
  String(text ?? '')
    .trim()
    .split(/\r?\n/)
    .slice(-lines)
    .join('\n');

let changed = '';
try {
  changed = run('git status --porcelain -- src tests').trim();
} catch {
  process.exit(0);
}
if (!changed) process.exit(0);

const failures = [];
for (const script of ['typecheck', 'lint']) {
  try {
    run(`npm run ${script}`);
  } catch (error) {
    failures.push(
      `npm run ${script} failed:\n${tail(`${error.stdout ?? ''}\n${error.stderr ?? ''}`)}`,
    );
  }
}
if (failures.length === 0) process.exit(0);

const report = failures.join('\n\n');
if (data.stop_hook_active) {
  process.stdout.write(
    JSON.stringify({
      systemMessage: `Typecheck or lint still failing after a fix attempt:\n${report}`,
    }),
  );
  process.exit(0);
}

process.stderr.write(
  `${report}\n\nFix these problems before finishing, or explain why they cannot be fixed now.\n`,
);
process.exit(2);
