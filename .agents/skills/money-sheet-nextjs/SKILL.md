---
name: money-sheet-nextjs
description: Work on the staging Next.js frontend: find App Router pages, React components and shared financial workflows; preview Mock Mode and choose unit, static export, or browser checks.
---

# Next.js frontend

Read `CONTEXT.md`, `DESIGN.md`, and `frontend-nextjs/README.md` first. The README is the source of truth for setup, ports, static export, fixture-only storage compatibility, intercepted GAS, and same-clock comparison with the Svelte reference. Use Node 24 and install dependencies separately in each package. The Next package is a staging sibling, not the deployed Svelte app.

## Locate and change

1. Find the route in `frontend-nextjs/app/` and its React view in `components/` or `features/`. Use `app/globals.css` for the current Next styling and existing React/Radix primitives. `app/layout.tsx` and `components/shell.tsx` provide shared layout/navigation. Use native Next navigation and the `lib/routing.mjs` legacy boundary.
2. Financial behavior is composed once by `lib/financial.tsx` from plain TypeScript modules in `frontend/src/lib/`; avoid a second owner. Consult ADRs 0002, 0011, 0017 and 0018 before transport, metrics, Connection, admission or delivery changes. Preserve scoped browser storage and existing parity guards.
3. For a UI change, start `npm run dev` from `frontend-nextjs/`, open `http://localhost:3111/` in a fresh browser context and inspect Mock Mode. Compare Svelte using its distinct port and base path as described in the README. Use synthetic data only for fixture runs.
4. Run `npm run typecheck` and `npm test` from `frontend-nextjs/`. For a changed interaction or navigation, build with `npm run build`, install Chromium and run `npm run test:e2e` against the static export. Use the fixture-compatible build and targeted Connection test when changing storage compatibility. Use `interceptGas` and `seedConnection` for connected behavior without credentials. For a change to shared workflows, also run applicable Svelte checks. See `money-sheet-validation-and-qa` for gates.

Recheck commands and scripts against `frontend-nextjs/package.json`, `playwright.config.ts` and `.github/workflows/nextjs-ci.yml` when they change. Run no live-sheet tests without explicit authorization.
