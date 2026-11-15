# Browser UI rules

Layer map and request flow: [docs/ARCHITECTURE.md](../../docs/ARCHITECTURE.md).

- Talk to the server only through functions in `src/api.ts`; components never call `fetch` directly.
- No Node APIs and no imports from `src/server` or `src/integrations` (lint enforces this).
- The UI never decides approval or delivery. It shows server state, and disabled actions state the reason.
- One component per part of the screen. Keep data loading and state in small hooks or the parent view, not spread across siblings.
- Use semantic HTML and labelled controls; every action must work with the keyboard.
- Styling lives in `src/styles.css`. Prefer shared classes over inline styles.
- Check UI changes in the sandbox preview (`npm run dev:web:sandbox`).
