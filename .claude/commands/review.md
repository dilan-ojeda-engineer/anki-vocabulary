---
description: Read-only review of the current branch (or a given range) against its task and project rules
argument-hint: '[AV-ID] [git range or PR]'
---

Review: $ARGUMENTS

This review is read-only: do not edit files, commit, push, or post remote reviews.

1. Identify the task from the arguments or the branch name, and read its acceptance criteria in `docs/BACKLOG.md`.
2. Determine the range to review. Default: from the merge base with `main` to `HEAD`, plus uncommitted changes.
3. Use the `requesting-code-review` skill to dispatch an independent reviewer with the acceptance criteria, the AGENTS.md rules, and the exact range.
4. Also check, and report with file references:
   - evidence for each acceptance criterion, and criteria without evidence
   - AGENTS.md safety rules: approval enforced outside the UI, no credentials in code, logs, or cards, delivery receipts and reconciliation intact
   - architecture: changes follow `docs/ARCHITECTURE.md` (layers, request flow, where new code goes); a change to a layer rule, lint limit, or coverage floor has a `docs/DECISIONS.md` entry; the known-debt list in `eslint.config.js` did not grow
   - Code principles: any abstraction, option, file, or extension point the task did not need
   - tests for changed behavior, and documentation that should have changed
   - `docs/USER_MANUAL.md` matches any changed screens, labels, messages, prerequisites, steps, or results
5. Report findings with severity (Critical, Important, Minor), missing evidence, and checks not run. If there are no findings, say so and name any validation gaps.

AI review supports the human reviewer; it does not replace the required human approval.
