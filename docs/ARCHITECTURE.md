# Local web architecture

**Version:** 0.2

**Date:** November 22, 2026

**Status:** Describes the local web app as built through AV-036. The layer rules below are enforced by `eslint.config.js`. [PROJECT.md](PROJECT.md) §4 describes the earlier Electron design; the `src/main`, `src/preload`, and `src/renderer` folders belong to that shell.

The app runs only on the user's computer: a local Node.js server bound to `127.0.0.1` serves a React UI to the browser and owns all data, credentials, and Anki access.

## Layers

| Folder                                | Role                                                                                                     | May import                                                                    | Must not import                                    |
| ------------------------------------- | -------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- | -------------------------------------------------- |
| `src/web`                             | React browser UI. Displays state and sends typed commands.                                               | `react`, `src/shared`                                                         | Node APIs, `src/server`, `src/integrations`, Electron |
| `src/shared`, `src/profiles`          | Contracts, Zod schemas, pure card and audio-plan logic, the English Coach profile. Used by both sides.   | `zod`, each other                                                             | Node APIs, React, server, integrations, Electron, Vite |
| `src/server`                          | Local HTTP server, request guards, services, stores, speech provider adapters.                            | Node APIs, `zod`, `src/shared`, `src/profiles`, `src/integrations`, Vite (dev) | `src/web`, React, Electron                          |
| `src/integrations`                    | External system clients: AnkiConnect client, schemas, and reconciliation.                               | Node APIs, `zod`, `src/shared`                                                | `src/server`, `src/web`, React, Electron            |
| `src/main`, `src/preload`, `src/renderer` | Earlier Electron shell (historical).                                                                  | See PROJECT.md §4                                                              |                                                    |
| `src/experiments`                     | Feasibility scripts. Not part of the app.                                                                | Anything                                                                      | Must not be imported by app code                    |

`src/shared` and `src/profiles` form one pure layer: shared code imports the English Coach profile, and the profile imports shared contracts. Keep both free of side effects so they run in the browser and on the server.

## Request flow

```mermaid
flowchart LR
    UI[src/web components] --> API[src/web/src/api.ts]
    API -->|fetch /api/...| HTTP[src/server/http.ts]
    HTTP -->|validated with src/shared schemas| SVC[Services]
    SVC --> STORE[Workspace store, audio cache, receipts]
    SVC --> ANKI[src/integrations/anki client]
    SVC --> TTS[Speech adapter]
```

1. A component calls a function in `src/web/src/api.ts`. Components never call `fetch` directly.
2. `src/server/http.ts` rejects unexpected hosts and origins, requires the session token for mutations, and validates every request body with a schema from `src/shared`.
3. A service performs the work: `WorkspaceStore`, `AudioService`, `DeliveryService`, `NoteUpdateService`, or `SpeechSettingsService` for English Coach; `NoteTypeService`, `NoteTypePreviewService`, `MappingService`, `MappedCardStore`, `MappedAudioService`, `MappedDeliveryService`, and `MappedUpdateService` for mapped note types. Their routes live in `note-type-routes.ts` and `mapped-card-routes.ts`, called from `http.ts`.
4. Services persist to one SQLite database, `app.db` in the local data folder (schema and rules in [DATABASE.md](DATABASE.md)), or call AnkiConnect and the speech provider. The mapped note-type stores still use JSON files until AV-060.
5. The browser validates the response with the same shared schema.

`src/server/local-server.ts` builds the services and passes their dependencies in through constructors; `src/server/dev.ts` supplies the real Anki client and speech settings. Unit tests use the same seams with fakes, and the browser tests in `tests/e2e-web` start `local-server.ts` with fake Anki and speech. `src/server/start-sandbox.ts` starts the same server with disposable data.

## Safety rules owned by the server

- **Approval:** `WorkspaceStore.withApprovedCard` checks the exact revision and content hash. Audio generation and delivery run inside it. Browser state never counts as approval, and any edit clears approval.
- **Delivery:** a bound preview, then an explicit send. Identities are revalidated before each write, receipts are stored per item, and ambiguous creation is reconciled before any retry.
- **Credentials:** the speech key is stored with Windows encryption in a separate folder, never sent to the browser, logged, or written to cards or backups.
- **Network:** listeners are loopback-only; host and origin are checked on every request.

## Where new code goes

| Change                         | Location                                                                                                                       |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------ |
| New screen or UI part          | A component in `src/web/src`, placed in one of the views in `App.tsx` (Cards, Note types, In Anki, Settings). Data comes only through `api.ts`. |
| New command or query           | Schema in `src/shared`, route in `src/server/http.ts`, method on the owning service, client function in `api.ts`, unit tests. |
| New business rule              | The owning server service. Use a pure function in `src/shared` only when both sides need it.                                    |
| New external system            | An adapter behind an interface (Anki clients in `src/integrations`, speech adapters in `src/server`) plus a fake for tests.    |
| New note type or profile       | `src/profiles` for app-owned profiles; user note types are mapped at run time (design in [MAPPED_NOTE_TYPES.md](MAPPED_NOTE_TYPES.md)). |
| Change to a layer rule         | A decision entry in [DECISIONS.md](DECISIONS.md), then `eslint.config.js` and this document.                                    |

## Enforced checks

`npm run check` (and CI) runs:

- **Layer boundaries:** `no-restricted-imports` rules per folder.
- **Async safety:** no un-awaited promises, no async functions where a plain callback is expected, and exhaustive `switch` statements.
- **Size and complexity:** complexity 15, nesting depth 4, 4 parameters, 400 lines per file.
- **Coverage floor** for `src/server` and `src/shared`, configured in `vitest.config.ts`.

## Known debt

On November 15, 2026, 17 files already exceeded the size or complexity limits. They are listed in `eslint.config.js` and excluded from those limits only. Remove a file from the list when it is split; never add one. The largest items:

- `src/server/http.ts`: one request handler with complexity 155. Split it into one handler per route.
- `src/server/delivery-service.ts` (897 lines) and `src/server/note-update-service.ts` (785 lines).
- The large web components (`CardReview.tsx`, `ExistingNotesPanel.tsx`), which AV-043 to AV-046 replace. `App.tsx` was split in AV-042 and now meets the limits.
