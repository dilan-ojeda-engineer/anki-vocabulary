---
description: Implement an assigned backlog task (AV-ID) using the project workflow
argument-hint: AV-ID [scope notes]
---

Implement the assigned task: $ARGUMENTS

Follow AGENTS.md and CONTRIBUTING.md throughout.

1. If no `AV-...` ID is given, ask for it. Never choose a backlog task yourself.
2. Read the task's scope, dependencies, and acceptance criteria in `docs/BACKLOG.md` (or its linked issue). Check prerequisites against actual files and results, and report anything missing instead of assuming it works.
3. Read only the relevant specifications and code. If on `main`, create a branch named `<type>/AV-<id>-<short-description>`.
4. Before editing, explain the intended changes: files, approach, and tests. Use plan mode for large or risky changes. Ask only when a missing decision blocks safe progress.
5. Implement only the assigned scope, following the Code principles and the layer rules in AGENTS.md. Add or update tests with fake providers, and update documentation affected by the behavior. If the UI or a workflow changes, update `docs/USER_MANUAL.md` (the feature's Before you start, Steps, and Result, plus troubleshooting and limits) and its version and date.
6. Run `npm run check` and fix failures. Also run `npm run test:e2e` when Electron behavior changes and `npm run test:e2e:web` when the local web UI or server changes. For manual runs use `npm run dev:web:sandbox`, never the owner's real workspace or keys.
7. Run the `simplify` skill on the changed code, then the `requesting-code-review` skill with the acceptance criteria and the exact Git range. Address confirmed findings and rerun checks.
8. Report: task and outcome; changes and files; acceptance criteria met and remaining gaps; checks actually run, their results, and checks not run; decisions and follow-ups.

Do not commit, push, merge, or mark the task Done without the user's explicit instruction.
