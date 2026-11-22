# Project instructions for coding assistants

## Task and context

- Implement the task explicitly assigned by the user, normally an `AV-...` ID. Do not choose or start the next backlog task automatically. Ordinary questions and documentation requests need no invented task ID.
- Read that task's scope, dependencies, and acceptance criteria in [docs/BACKLOG.md](docs/BACKLOG.md), or the linked live issue once a tracker is adopted. If issue and document disagree, identify the conflict and follow the user's current authorized direction.
- Read only the relevant specifications and code. Use [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the local web layers, dependency rules, and where new code goes, [docs/PROJECT.md](docs/PROJECT.md) for product scope and the earlier Electron design, [docs/CARD_SPEC.md](docs/CARD_SPEC.md) for English Coach, and [docs/PROTOTYPE_PLAN.md](docs/PROTOTYPE_PLAN.md) / [docs/AI_EVALUATION.md](docs/AI_EVALUATION.md) for prototype evidence. Do not reread every document before each edit.
- Check prerequisites against actual files/results, not the existence of a backlog row. Use agreed fixtures or perform independent in-scope work when possible; report missing dependencies rather than claiming integration works.
- Explain intended material changes before editing, then proceed within the authorized scope. Ask for clarification only when a missing decision prevents safe progress; do not require repeated approval for already authorized work.

## Quick reference

- Environment: Windows, PowerShell, Node.js 26.13.0 and npm 11.20.0 ([docs/DEVELOPMENT.md](docs/DEVELOPMENT.md)).
- Layout: `src/server` local web server and services; `src/web` React local web UI; `src/shared` contracts and schemas; `src/integrations` Anki and provider clients; `src/profiles` card profiles; `src/main`, `src/preload`, `src/renderer` the earlier Electron shell. Tests are in `tests/unit`, `tests/e2e` (Electron only), `tests/e2e-web` (local web browser tests), and `tests/fixtures`.
- Checks: `npm run check` runs typecheck, lint (including layer boundaries, async safety, and size limits), format check, unit tests with a coverage floor, and both builds; CI runs it plus `npm run test:e2e` and `npm run test:e2e:web` (local web browser tests with fake Anki and speech; run it after UI changes). Single steps: `npm test`, `npm run typecheck`, `npm run lint`, `npm run format:check`.
- Run: `npm run dev:web` serves the local web app on `127.0.0.1:43110`. `npm run dev:web:sandbox` serves it on `127.0.0.1:43120` with disposable data in `.tools/web-sandbox` and no speech key; use it for checks and previews. `npm run anki:test` opens the real Anki app with the disposable collection in `.tools/anki-av004` (close Anki first).
- Claude Code workflow: `/implement AV-ID`, `/review`, and `/resume AV-ID` (in `.claude/commands`). Project hooks format edited files with Prettier and run typecheck and lint before a turn that changed `src` or `tests` ends.
- Safe local data: by default `dev:web` uses the owner's real workspace (`%LOCALAPPDATA%\AnkiVocabularyStudio`) and credential store. For experiments and checks, set `LOCAL_WEB_DATA_DIR` and `LOCAL_WEB_CREDENTIAL_DIR` to disposable folders and `LOCAL_WEB_PORT` to a free port. `ANKI_CONNECT_URL` points at another AnkiConnect. Do not set `ELEVENLABS_API_KEY` or use real speech without the owner's authorization.

## Code principles

- Prefer the simplest design that meets the acceptance criteria. When principles conflict, KISS and YAGNI win: add no abstraction, option, file, or extension point the current task does not need.
- Give each module one responsibility: a service owns one concern (store, audio, delivery), a React component owns one part of the screen. Keep data access out of components and UI concerns out of services.
- Extend through profiles and adapter interfaces, not scattered `if` checks on a profile or provider name.
- Pass dependencies in through constructors or parameters so tests can use fakes. Fakes and real adapters must honor the same contract and pass the same contract tests.
- Keep interfaces narrow: the browser receives typed commands, and functions receive only the data they use.
- Prefer plain functions and data over classes, generics, and inheritance unless they clearly reduce complexity.
- Remove duplication after the third repetition; two similar blocks are cheaper than a wrong abstraction.
- Readable beats short: clear names, small functions, early returns, no clever tricks. Comment why, not what.

## Implementation boundaries

- Keep custom application code in strict TypeScript, React UI in `.tsx`, and styling in CSS. Piper is an external speech dependency, not a Python application backend.
- Preserve the renderer/preload/main/worker separation: React receives typed application commands and has no direct database, Node, filesystem, or decrypted-key access. Validate process boundaries and provider output at runtime.
- Keep profiles, approval, jobs, providers, and delivery modular. Implement only the assigned phase; preserve future web/custom-profile boundaries without adding their infrastructure/editor now.
- Preserve the archived user prompt. English Coach fields/headings belong to that profile, not every future profile.
- Enforce exact-revision approval outside the UI before audio or Anki delivery. Content edits clear approval; reuse audio only on exact valid cache matches.
- Persist stable source-note identity and per-item delivery receipts. Reconcile ambiguous Anki creation before retrying; update studied notes without deleting/recreating them. Block unresolved collection or cross-mode identity reuse.
- Keep credentials out of Git, logs, learning cards, and backups. Use fake providers in ordinary tests and disposable Anki profiles for integration work. Real provider calls use the account owner's authorized free allowance; no silent paid/provider fallback.

## Collaboration and validation

- Follow [CONTRIBUTING.md](CONTRIBUTING.md). Work in the assigned checkout/branch when Git exists; preserve unrelated edits. Coordinate shared contracts and migrations through the task instead of overwriting another developer's work.
- Keep [docs/USER_MANUAL.md](docs/USER_MANUAL.md) in step with the app. When a change alters what the user sees or does — screens, on-screen labels or messages, a feature's prerequisites, steps, or results, settings, shortcuts, or current limits — update the affected manual sections in the same change, check new labels against the code, and update the manual's version and date. Changes with no user-visible effect need no manual edit.
- Run checks appropriate to the change using scripts that actually exist. Planned commands in the docs are not executable yet; report unavailable checks. Verify documentation links/content for documentation-only work.
- Record actual outcomes and distinguish fake-provider checks, real integration evidence, linguistic review, and unrun scenarios. Do not claim tests passed, quality was reviewed, or a dependency was validated without evidence.
- End with the task/outcome, changes, checks/results, acceptance gaps, and follow-ups. A result prepared for peer review is not automatically Done; a human owner/reviewer manages board status and acceptance.
- Do not merge, publish, or send messages to teammates unless authorized for that action. Do not claim a proposed assignment has been accepted by its human owner.

Reusable assignment, review, and resume prompts are in [docs/AI_TASK_WORKFLOW.md](docs/AI_TASK_WORKFLOW.md). This file supplies shared rules; the user's task prompt selects the current work.
