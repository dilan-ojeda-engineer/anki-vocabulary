# Browser UI rules

Layer map and request flow: [docs/ARCHITECTURE.md](../../docs/ARCHITECTURE.md).

- Talk to the server only through functions in `src/api.ts`; components never call `fetch` directly.
- No Node APIs and no imports from `src/server` or `src/integrations` (lint enforces this).
- The UI never decides approval or delivery. It shows server state, and disabled actions state the reason.
- One component per part of the screen. Keep data loading and state in small hooks or the parent view, not spread across siblings.
- Use semantic HTML and labelled controls; every action must work with the keyboard.
- Styling lives in `src/styles.css`. Prefer shared classes over inline styles. Use the design tokens (`--color-*`, `--space-*`, `--radius-*`, `--font-*`) instead of literal values, and keep every text/background pair listed in `tests/unit/web-contrast.test.ts` at 4.5:1 or better.
- Show messages through `StatusMessage` with a tone: `success` only for confirmed good outcomes, `warning` for things the user must fix (Anki unavailable, missing key), `error` for failures (including quota), `info` otherwise.
- Buttons are primary by default; add `secondary` (Cancel, Discard, navigation) or `danger` (destructive) by meaning, never by position. A disabled primary action shows its reason with `DisabledReason`, except while a request is running.
- The shell (`App.tsx`) shows one view at a time: Cards, Note types, In Anki, Settings. Inactive views stay mounted but `hidden`, so running work and loaded notes survive a switch. Navigate with `navigate()`, which refuses while edits are unsaved. Add a rail item only when its feature exists.
- Check UI changes in the sandbox preview (`npm run dev:web:sandbox`).
