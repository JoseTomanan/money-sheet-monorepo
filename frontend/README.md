# Next.js contributor guide

`frontend/` is the production Next.js App Router frontend on `main`. The app and its plain TypeScript workflows live in this package. See [ADR-0022](../docs/adr/0022-retire-svelte-frontend.md) for the Svelte retirement. Before changing the frontend, read [DESIGN.md](../DESIGN.md), [CONTEXT.md](../CONTEXT.md), and the [Next.js skill](../.agents/skills/money-sheet-nextjs/SKILL.md). [ADR-0020](../docs/adr/0020-nextjs-staging-frontend.md) records the architecture established during staging.

## Install, run, and check

Use Node 24. Keep the sibling `clasp/` source tree available for the canonical GAS contracts. Install the frontend dependencies in `frontend/`.

```sh
cd frontend
npm ci
npm run dev
# http://localhost:3111/
```

For a parity comparison, run the legacy reference in a separate terminal:

```sh
cd legacy/frontend
npm ci
VITE_MOCK=true npm run dev -- --port 1111
# http://localhost:1111/money-sheet-monorepo/
```

On PowerShell, run `$env:VITE_MOCK = "true"; npm.cmd run dev -- --port 1111` for Svelte so the port argument reaches Vite. Use fresh browser contexts for first-run Mock Mode. Svelte dev credentials can otherwise auto-connect. Port 1111 belongs to Svelte and is strict. Reuse its existing server when occupied. Next dev uses 3111. To run another Next worktree while 3111 is occupied, run `npx next dev -p 3113` from that worktree's `frontend/` directory, choosing any free port. Start each server from the intended worktree and verify its origin before comparing. The Next static browser suite uses port 3112 by default. Set `NEXT_TEST_PORT` for independent test instances.

From `frontend/`:

```sh
npm run typecheck
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

`npm run build` creates `out/` and runs `postbuild` to normalize exported route segments for client navigation on Windows. Use the npm build command so that this step runs. `npm run test:e2e` starts `node tests/static-server.mjs` against that export at `http://127.0.0.1:3112/` and stops it afterward. To inspect the export manually, build first, then run `node tests/static-server.mjs` and open that URL. Set `NEXT_TEST_PORT=3145` (PowerShell: `$env:NEXT_TEST_PORT = "3145"`) before both server and test invocation for another free port. Stop a manually started server before starting a Playwright run on that port. The default export is served at `/` and the test server sends `.txt` route parts as `text/x-component`. The GitHub Pages configuration below tests the project path and `text/plain` route parts.

## GitHub Pages

On `main`, [Deploy Frontend](../.github/workflows/pages-deploy.yml) builds with Node 24 and publishes `out/` to the existing GitHub Pages project URL. It passes the Pages project path as `NEXT_PUBLIC_PAGES_BASE_PATH`, so the exported routes and assets work under `/money-sheet-monorepo/`. The Pages build uses the same `ms_*` browser keys as the previous Svelte deployment on that origin, including Connection credentials, destination-scoped caches and queues, Mock Mode dismissal and keyboard preferences. See [ADR-0021](../docs/adr/0021-nextjs-production-cutover.md).

To verify the production configuration locally, run from `frontend/` with the same setting for both commands:

```sh
NEXT_PUBLIC_PAGES_BASE_PATH=/money-sheet-monorepo npm run build
NEXT_PUBLIC_PAGES_BASE_PATH=/money-sheet-monorepo npx playwright test e2e/pages-export.spec.ts
```

In PowerShell, set `$env:NEXT_PUBLIC_PAGES_BASE_PATH = "/money-sheet-monorepo"` before running both commands. The test server serves this export at `http://127.0.0.1:3112/money-sheet-monorepo/`. Unset the variable and rebuild when returning to an isolated root export.

## Storage and synthetic fixtures

Local default builds isolate Next browser storage using `next_ms_connection`, `next_ms_mock_dismissed`, and `next_ms_cache`/`next_ms_queue` with the destination suffix `:v2:<JSON URL>`. Legacy recovery uses `next_ms_queue_legacy_owner`. For example the synthetic queue key is `next_ms_queue:v2:"https://fixture.invalid/exec"`.

For **synthetic fixtures only**, opt into Svelte-compatible `ms_*` keys at build time. From `frontend/`, with no manual static server running:

```sh
NEXT_PUBLIC_STORAGE_MODE=fixture-svelte npm run build
NEXT_PUBLIC_STORAGE_MODE=fixture-svelte npx playwright test e2e/connection.spec.ts -g 'fixture compatibility'
```

PowerShell: set `$env:NEXT_PUBLIC_STORAGE_MODE = "fixture-svelte"`, then run both commands without the inline assignments. The setting must be present for the build and the test. Afterwards unset it (`Remove-Item Env:NEXT_PUBLIC_STORAGE_MODE` in PowerShell), rebuild, and run the normal suite against that default export. Never use this mode with real Connections.

For connected scenarios without a spreadsheet, `e2e/gas-fixture.ts` exports `interceptGas(page, override?)` and `seedConnection(page, compatible?)`. Call both before navigation. The first intercepts the synthetic `https://fixture.invalid/exec` destination, and the optional override can fulfill selected actions. The second seeds the matching default or fixture-compatible key. See `e2e/connection.spec.ts`. No real GAS URL or secret is needed.

## Where to work

App Router pages live under `app/`, with shared layout and styles in `app/layout.tsx` and `app/globals.css`. `components/` holds React views and shell UI. `features/` registers feature behavior, and `lib/` holds routing and provider seams. Follow existing React components and Radix primitives. The root layout hosts one `FinancialProvider` in `lib/financial.tsx`, which composes the plain TypeScript workflows in `lib/` and owns the Connection lifetime. `lib/shell-contract.tsx` supplies command and overlay registration and focus restoration. Use native Next navigation. `lib/routing.mjs` handles supported legacy hash links. The main routes are `/`, `/entries/?week=YYYY-MM-DD`, `/summary/`, and `/summary/statistics/`.

Browser-to-GAS transport and sheet-derived metrics remain shared architectural constraints: see [ADR-0002](../docs/adr/0002-gas-http-api-with-shared-secret.md), [ADR-0011](../docs/adr/0011-stats-sheet-derived-metrics.md), [ADR-0017](../docs/adr/0017-connection-financial-lifetimes.md), and [ADR-0018](../docs/adr/0018-durable-admission-background-sync.md). Local admission and later delivery are separate. Preserve destination-scoped queue and cache behavior.

## UI primitives

- Use the shared dialog header for the title, labeled close button, and keyboard focus ring in floating panels. Keep search focus and content spacing in the feature.
- Use [SheetContent](components/ui/sheet.tsx) for responsive placement and the mobile handle. Settings and bulk deletion use `useSheetMotion` for reversible exits. For controlled exits in Entry, Fund Redistribution, and Sync, [useAnimatedDismissal](components/ui/use-animated-dismissal.ts) waits for both surfaces before restoring focus.
- Render [CharacterShortcutsSwitch](features/shortcuts.tsx) wherever the character shortcut preference is editable. Each instance owns its own accessible description.
- Show refused submissions inline with the draft or selection. The page supplies Retry on a blocking initial load. Use the [global toast](components/ui/toast.tsx) for background errors and failed refreshes with usable data.
- Use [Dialog](components/ui/dialog.tsx) for floating panels, [Sheet](components/ui/sheet.tsx) for responsive forms, and [AlertDialog](components/ui/alert-dialog.tsx) for confirmations. All three apply the borderless `dialog-surface` in [globals.css](app/globals.css). Keep placement, size, and motion in feature styles. Preserve visible focus and selection cues inside the panel.

- Import glyphs by name from `lucide-react` and render them through `Icon`. Use `inline` (12 px), the default `control` (16 px), or `prominent` (20 px). The component supplies the stroke and hides the SVG from assistive technology. Give icon-only buttons and links an accessible name. [Icon](components/ui/icon.tsx)
- The Entries Week Picker uses Radix Popover for positioning, Escape, outside dismissal, and focus management. Use `Popover.Close` for a recent-week choice. Advanced controls can change the week with the popover open. The Entries route and shared week helpers own Sunday normalization and browser history. [Week Picker](components/week-picker.tsx)
- Entry forms, delete confirmations, Settings, and Fund Redistribution use the shared Vaul Sheet. Entry forms own their drag gestures and mobile keyboard positioning. The shell restores focus after dismissal. Fund Redistribution keeps its draft until the shared workflow accepts local admission. [Sheet](components/ui/sheet.tsx) · [Fund Redistribution](features/redistribution.tsx)

## Generated agent instructions

Read the tracked [Next.js agent instructions](AGENTS.md) alongside the repository instructions. The installed Next CLI manages the marked blocks and can regenerate them during `next dev`. Review any generated changes after a Next.js upgrade. The installed Next documentation is under `frontend/node_modules/next/dist/docs/`.

The [independent walkthrough record](../docs/verification/349-nextjs-contributor-walkthrough.md) lists its task, commands, and results.
