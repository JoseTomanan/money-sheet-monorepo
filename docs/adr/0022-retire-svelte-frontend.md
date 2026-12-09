# ADR-0022 — Retire the Svelte frontend

## Context

ADR-0021 kept the Svelte app runnable after the Next.js production cutover. Next.js still imported its TypeScript workflows from the Svelte tree. Maintaining both frontend pipelines split ownership of production regressions and kept archived code on the Pages deployment path. Issue #420 moves ownership to the production package.

## Decision

`frontend/` owns the application, framework-independent workflows, and their automated tests. It continues to consume the canonical GAS wire types and the GAS-free modules that power Mock Mode. The runtime parity suite runs in Next.js CI alongside typecheck, static export, and Chromium checks.

Archive the Svelte source and its test tooling in `legacy/frontend/` for historical reference. Retire its CI jobs and remove the archive from the Pages deploy trigger. This supersedes ADR-0021’s decision to keep Svelte as a maintained comparison app.

## Compatibility

Pages continues serving the Next.js export at the existing project URL. It keeps the `ms_*` browser storage keys, exact-URL queue and cache scopes, recovery journal, and Mutation IDs. The production router translates supported Svelte hash bookmarks. Local previews use isolated storage and can opt into compatible keys for synthetic fixtures. CI exercises the default, fixture-compatible, and Pages exports.

## Test coverage

The framework-independent suites travel with their implementations, including keyboard sequence cancellation, financial workflows, transport, queue ownership, and GAS parity. Next.js browser specs cover the production equivalents of Svelte integration scenarios through public routes and intercepted GAS. In particular, `connection.spec.ts` covers destination changes and recovery, `admission.spec.ts` covers storage refusal, `optimistic-changes.spec.ts` covers confirmed edits during read reconciliation, and `redistribution.spec.ts` covers atomic batches. Svelte component, styling, and live-browser harnesses remain part of the archive.
