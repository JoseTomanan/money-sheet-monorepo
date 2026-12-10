# ADR-0021: Next.js production cutover on GitHub Pages

[ADR-0022](0022-retire-svelte-frontend.md) supersedes the decision to keep Svelte runnable and share its source. The Pages storage and URL compatibility decisions below still apply.

## Context

Issue #219 promotes the verified Next.js port to production. The Svelte deployment's GitHub Pages origin already holds users' Connections, preferences, cached snapshots, and pending financial work. ADR-0020 kept the Next.js staging app's storage isolated while both implementations were in use.

## Decision

Publish `frontend/out/` from `main` to the existing GitHub Pages project URL. The Pages workflow supplies the configured project path to Next.js at build time. Native navigation and the legacy hash translator both use the App Router, which adds the path prefix.

The Pages build continues using the previous deployment's `ms_*` browser storage keys. It reads the existing records in place using the shared workflows and the original exact-URL scoping, recovery journal, and Mutation IDs from ADR-0017 and ADR-0018. Default local and preview builds keep the staging `next_` prefix. Synthetic compatibility tests still have a separate opt-in.

The Svelte app lives at `legacy/frontend/`. It remains runnable for comparison and retains the plain TypeScript modules used by both apps.

## Consequences

Existing browsers keep their saved Connection and pending work at the same Pages URL. Keeping the previous storage keys also lets a rollback to Svelte read pending work admitted by Next.js. The Pages-shaped export is verified in CI with static files and intercepted GAS requests.
