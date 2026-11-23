# Local server rules

Layer map and request flow: [docs/ARCHITECTURE.md](../../docs/ARCHITECTURE.md).

- Every route in `http.ts` validates its body with a schema from `src/shared` and keeps the host, origin, and session-token checks.
- Approval, revision, and identity checks happen here, never in the browser. Audio and delivery work runs inside `WorkspaceStore.withApprovedCard`.
- Services receive their dependencies through the constructor; wire them in `local-server.ts` (real external clients come from `dev.ts`). Provide a fake for every external system in tests.
- Persist through `database.ts` (one SQLite file, schema in docs/DATABASE.md): change data inside `writeDatabase` so it commits as one transaction, and parse rows with the shared Zod schemas. A malformed row fails closed. Add schema changes as a new migration in `database-schema.ts` and keep docs/DATABASE.md identical (a unit test compares them). The mapped note-type stores still use JSON files until AV-060.
- Never log, return, or persist credentials. Read the speech key only through `SpeechSettingsService`.
- Map provider and Anki failures to the existing error classes; do not leak raw messages to the browser.
- For manual runs use `npm run dev:web:sandbox`, never the owner's real workspace.
