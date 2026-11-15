---
description: Resume an in-progress backlog task from its branch and recorded evidence
argument-hint: AV-ID
---

Resume task: $ARGUMENTS

1. Find the task branch (for example with `git branch --list "*AV-<id>*"`). Switch to it only when the working tree is clean; otherwise ask how to handle the existing changes.
2. Read the task's acceptance criteria in `docs/BACKLOG.md` and any recorded evidence or handoff notes (backlog evidence paragraphs, PR, or issue).
3. Establish the actual state yourself; do not rely on earlier chats. Inspect `git log main..HEAD`, `git status`, and the diff, and run `npm run check`.
4. Summarize which criteria are done and which remain, explain the next material changes, then continue within scope using steps 5 to 8 of `/implement`.
5. Preserve unrelated changes and do not assume another session's work was merged.

Do not commit, push, merge, or mark the task Done without the user's explicit instruction.
