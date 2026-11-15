# Shared contracts rules

Layer map and request flow: [docs/ARCHITECTURE.md](../../docs/ARCHITECTURE.md).

- Code here runs in both the browser and the server: pure functions, types, and Zod schemas only. No Node APIs, React, Vite, network, or file access (lint enforces this).
- Every value crossing the browser/server boundary has a Zod schema here, used on both sides.
- Changing a schema changes a contract. Update both sides and their tests in the same change, and keep stored data readable (add a migration instead of breaking old records).
- English Coach fields and headings belong to that profile, not to every future note type.
- Keep functions small and deterministic so they are easy to test without fakes.
