# CLAUDE.md

A personal finances tracker. Google Apps Script (GAS) backend exposing an HTTP API over a Google Sheets spreadsheet; Svelte 5 frontend deployed to GitHub Pages.

## Repo structure

```
money-sheet-monorepo/
├── clasp/          # GAS TypeScript source — independent package
├── frontend/       # Svelte 5 + Vite + Tailwind v4 — independent package
├── frontend-nextjs/ # Next.js staging sibling, independent package
├── CONTEXT.md      # Domain glossary — read this first
└── docs/adr/       # Architecture decision records
```

Each package has its own `package.json`. There is no root workspace. The frontend
and integration-test packages intentionally import the pure, type-only wire contract
from `clasp/src/lib/application/dispatch.ts`; those imports erase from their built output and
keep the contract canonical. Mock Mode additionally runtime-imports the pure,
GAS-free dispatcher and IO-repository modules so its mutations follow the canonical
contract. That narrow exception must stay free of GAS globals and network behavior;
the frontend type check and production build prove it remains bundle-safe.

## Domain

Read `CONTEXT.md` for canonical term definitions before touching any code. Key rules:

- **Tag is polymorphic**: Category on Incoming entries; on Outgoing entries a Subcategory *or* its bare parent Category (Subcategory is optional — issue #123)
- **GAS never writes to MASTER** — it is entirely formula-driven
- **Entry ID** (col H, INCOMING/OUTGOING) is the stable identifier for edit/delete — written by GAS on insert, never reused; **Mutation ID** (col I) makes new saves idempotent across retries
- **Budget** = Category incoming − outgoing under its subcategories, rolling all-time
- **Per-subcategory breakdown** = outgoing spend only (no incoming at subcategory level)

## Spreadsheet sheet layout

| Sheet | Purpose |
|---|---|
| INCOMING/OUTGOING | All entries. `B=DATE \| C=TAG \| D=[VLOOKUP] MAIN CATEGORY \| E=DESCRIPTION \| F=I/O \| G=AMOUNT \| H=ENTRY ID \| I=MUTATION ID` |
| MASTER | Single formula row: ON HAND + per-Category Budget. Read-only for GAS. |
| Categories | Subcategory→Category mapping. Adding a row here auto-updates VLOOKUP in col D. |

## clasp/

Google Apps Script written in TypeScript, pushed via [clasp](https://github.com/google/clasp).

**Commands** (run from `clasp/`):
```bash
npm install        # install deps
clasp push         # push to GAS (requires clasp login)
npx tsc --noEmit   # type-check locally
```

**API pattern** — `doGet` for reads (unauthenticated), `doPost` for all mutations (require `API_SECRET` in GAS Script Properties):

| Action | Method | Auth |
|---|---|---|
| `getEntries` | GET | none |
| `getMaster` | GET | none |
| `getCategories` | GET | none |
| `getConfig` | GET | none |
| `getStats` | GET | none |
| `addEntry` | POST | secret |
| `addEntries` | POST | secret |
| `updateEntry` | POST | secret |
| `deleteEntry` | POST | secret |

`getStats` reads the STATS sheet — a formula-driven, GAS-read-only sheet mirroring MASTER (per-category current-calendar-month net change, plus a spending-pace table). See ADR-0011: all derived/computed metrics belong in formula-driven sheets, not in code.

MASTER and STATS supply confirmed derived metrics. Home can temporarily estimate
ON HAND and Category Budgets from a confirmed MASTER snapshot plus accepted local
Entry changes (ADR-0011 and ADR-0018). Summary and Statistics render sheet values.
A per-subcategory-level `getStats`/STATS breakdown, with a
`getSubcategoryBreakdown`-equivalent action, remains a fast-follow when a consumer needs it.

`addEntry` reserves and writes `ENTRY ID` from a spreadsheet-bound durable high-water mark, so deleted IDs are never reused. `addEntries` reserves one contiguous block and inserts the ordered array atomically under one document lock (validate-then-write, no partial writes) — see ADR-0008 and ADR-0016.

**Auth**: shared secret passed as `body.secret` in POST requests. Stored in GAS Script Properties as `API_SECRET`. OAuth is deferred.

## frontend/

Svelte 5 + Vite + Tailwind v4. No SvelteKit. Single-page app; view switching via component switcher if multi-view is needed.

Read [DESIGN.md](DESIGN.md) before building or changing frontend UI. It covers design tokens, shared components, and Tailwind conventions.

**Commands** (run from `frontend/`):
```bash
npm install
npm run dev -- --port 1111   # local dev server — port 1111 is dedicated to this project
npm run build                # outputs to dist/
```

**Dev server port**: always use `--port 1111`. If port 1111 is already listening, it is this project's server — do not launch another. Never start a server on a different port.

**Routing**: Views use canonical hash routes (`#/home`, `#/entries/YYYY-MM-DD`,
`#/summary`, and `#/summary/statistics`) through the frontend route boundary.
Keep the route model authoritative for view state and the Entries Sunday week
selection; do not introduce SvelteKit or browser-path routing.

**Key behaviors:**
- I/O selection determines Tag picker domain: Incoming → Categories only; Outgoing → Subcategories only (grouped by Category)
- All data fetching is client-side via `fetch()` to the GAS web app URL
- GAS URL and API secret stored as Vite env vars (`VITE_GAS_URL`, `VITE_API_SECRET`)

## frontend-nextjs/ (staging-nextjs)

The independently installed Next.js App Router sibling is an in-progress port. Read [its contributor guide](frontend-nextjs/README.md), [DESIGN.md](DESIGN.md), and the [money-sheet-nextjs skill](.agents/skills/money-sheet-nextjs/SKILL.md) before changing it. Use Node 24; `npm run dev` serves port 3111. Its export is served at `/` on port 3112 by the browser test server, independently of the Svelte reference at port 1111 and `/money-sheet-monorepo/`. For static checks, fixtures, storage isolation, and same-clock comparisons follow the guide. The existing Svelte deployment remains authoritative until a separate deployment decision.

## Deployment

- **GAS**: after a PR with `clasp/**` changes is merged into `main`, GitHub Actions builds, tests, pushes, redeploys, and smoke-tests both the personal and template-bound Apps Script projects. Target IDs come from the `gas-personal` and `gas-template` GitHub environments; both use the `CLASP_CREDENTIALS` secret. Direct pushes and manual dispatch do not deploy (ADR-0015).
- **Frontend**: GitHub Actions builds `frontend/` and deploys `dist/` to GitHub Pages

## ADRs

- `docs/adr/0001` — Unified INCOMING/OUTGOING sheet (vs per-month sheets)
- `docs/adr/0002` — GAS HTTP API + shared-secret write auth
- `docs/adr/0003` — Plain Svelte 5 + Vite, no SvelteKit
- `docs/adr/0006` — Tailwind CSS usage rules (utilities, `@apply`, `group-*`, inline `style=`)

## Agent skills

### Issue tracker

Issues live in GitHub Issues (`gh` CLI). See `docs/agents/issue-tracker.md`.

### Triage labels

Uses the five default triage label strings. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context repo: one `CONTEXT.md` + `docs/adr/` at the root. See `docs/agents/domain.md`.
