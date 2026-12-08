# Next.js contributor guide

`frontend-nextjs/` is the independently installed Next.js App Router sibling on `staging-nextjs`. `frontend/` remains the runnable Svelte reference and the deployed GitHub Pages app. The Next port is in progress. Read [DESIGN.md](../DESIGN.md), [CONTEXT.md](../CONTEXT.md), [ADR-0020](../docs/adr/0020-nextjs-staging-frontend.md), and the [repo-specific Next.js skill](../.agents/skills/money-sheet-nextjs/SKILL.md) before changes.

## Install, run, and check

Use Node 24 (the Next CI version), with the complete repository checked out. Install each package separately. There is no root npm workspace. In separate terminals:

```sh
cd frontend
npm ci
VITE_MOCK=true npm run dev -- --port 1111
# http://localhost:1111/money-sheet-monorepo/
```

```sh
cd frontend-nextjs
npm ci
npm run dev
# http://localhost:3111/
```

On PowerShell, run `$env:VITE_MOCK = "true"; npm.cmd run dev -- --port 1111` for Svelte so the port argument reaches Vite. Use fresh browser contexts for first-run Mock Mode. Svelte dev credentials can otherwise auto-connect. Port 1111 belongs to Svelte and is strict. Reuse its existing server when occupied. Next dev uses 3111. To run another Next worktree while 3111 is occupied, run `npx next dev -p 3113` from that worktree's `frontend-nextjs/` directory, choosing any free port. Start each server from the intended worktree and verify its origin before comparing. The Next static browser suite uses port 3112 by default. Set `NEXT_TEST_PORT` for independent test instances.

From `frontend-nextjs/`:

```sh
npm run typecheck
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

`npm run build` creates `out/` and runs `postbuild` to normalize exported route segments for client navigation on Windows. Use the npm build command so that this step runs. `npm run test:e2e` starts `node tests/static-server.mjs` against that export at `http://127.0.0.1:3112/` and stops it afterward. To inspect the export manually, build first, then run `node tests/static-server.mjs` and open that URL. Set `NEXT_TEST_PORT=3145` (PowerShell: `$env:NEXT_TEST_PORT = "3145"`) before both server and test invocation for another free port. Stop a manually started server before starting a Playwright run on that port. The server serves export `.txt` route parts as `text/x-component` for client navigation; do not substitute a generic server without checking that behavior. The static export is served at `/`. The Svelte base path is `/money-sheet-monorepo/`.

## Storage and synthetic fixtures

Normal builds isolate Next browser storage using `next_ms_connection`, `next_ms_mock_dismissed`, and `next_ms_cache`/`next_ms_queue` with the destination suffix `:v2:<JSON URL>`. Legacy recovery uses `next_ms_queue_legacy_owner`. For example the synthetic queue key is `next_ms_queue:v2:"https://fixture.invalid/exec"`. Distinct origins also have separate browser storage. The prefix protects apps sharing an origin. Do not copy real credentials or queue data between apps.

For **synthetic fixtures only**, opt into Svelte-compatible `ms_*` keys at build time. From `frontend-nextjs/`, with no manual static server running:

```sh
NEXT_PUBLIC_STORAGE_MODE=fixture-svelte npm run build
NEXT_PUBLIC_STORAGE_MODE=fixture-svelte npx playwright test e2e/connection.spec.ts -g 'fixture compatibility'
```

PowerShell: set `$env:NEXT_PUBLIC_STORAGE_MODE = "fixture-svelte"`, then run both commands without the inline assignments. The setting must be present for the build and the test. Afterwards unset it (`Remove-Item Env:NEXT_PUBLIC_STORAGE_MODE` in PowerShell), rebuild, and run the normal suite against that default export. Never use this mode with real Connections.

For connected scenarios without a spreadsheet, `e2e/gas-fixture.ts` exports `interceptGas(page, override?)` and `seedConnection(page, compatible?)`. Call both before navigation. The first intercepts the synthetic `https://fixture.invalid/exec` destination, and the optional override can fulfill selected actions. The second seeds the matching default or fixture-compatible key. See `e2e/connection.spec.ts`. No real GAS URL or secret is needed.

## Comparing the same Mock data

Mock entries are relative to the clock. Use fresh, separate browser contexts at the same timezone and fix the clock **before navigation** to each origin. For example, in a Playwright script with both servers running:

```ts
const svelte = await browser.newContext({ timezoneId: "Asia/Manila" });
const next = await browser.newContext({ timezoneId: "Asia/Manila" });
const sveltePage = await svelte.newPage();
const nextPage = await next.newPage();
for (const page of [sveltePage, nextPage])
  await page.clock.setFixedTime(new Date("2026-12-03T12:00:00+08:00"));
await sveltePage.goto("http://localhost:1111/money-sheet-monorepo/");
await nextPage.goto("http://localhost:3111/"); // or static export on 3112
```

Inspect both at the same viewport and theme. This compares synthetic data.

## Where to work

App Router pages live under `app/`, with shared layout and styles in `app/layout.tsx` and `app/globals.css`. `components/` holds React views and shell UI. `features/` registers feature behavior, and `lib/` holds routing and provider seams. Follow existing React components and Radix primitives. The root layout hosts one `FinancialProvider` in `lib/financial.tsx`, which composes the shared plain TypeScript workflows in `frontend/src/lib/` and owns the Connection lifetime. `lib/shell-contract.tsx` supplies command and overlay registration and focus restoration. Use native Next navigation. `lib/routing.mjs` handles supported legacy hash links. On integrated staging, routes include `/`, `/entries/?week=YYYY-MM-DD`, `/summary/`, and `/summary/statistics/`.

Browser-to-GAS transport and sheet-derived metrics remain shared architectural constraints: see [ADR-0002](../docs/adr/0002-gas-http-api-with-shared-secret.md), [ADR-0011](../docs/adr/0011-stats-sheet-derived-metrics.md), [ADR-0017](../docs/adr/0017-connection-financial-lifetimes.md), and [ADR-0018](../docs/adr/0018-durable-admission-background-sync.md). Local admission and later delivery are separate. Preserve destination-scoped queue and cache behavior.

## UI primitives

- Import dock icons from `@heroicons/react/24/outline` and other matching icons from `lucide-react`. Keep the control's icon dimensions and stroke width, put its accessible name on the control itself, and mark decorative icons with `aria-hidden="true"`. [Heroicons](https://heroicons.com/) · [Lucide React](https://lucide.dev/guide/react)
- The Entries Week Picker uses Radix Popover for positioning, Escape, outside dismissal, and focus management. Use `Popover.Close` for a recent-week choice. Advanced controls can change the week with the popover open. The Entries route and shared week helpers own Sunday normalization and browser history. [Week Picker](components/week-picker.tsx)
- Fund Redistribution composes the repository-owned shadcn/ui bottom Sheet with the existing Radix Dialog dependency. The shell registers the feature and restores focus after close. The feature keeps its draft until the shared workflow accepts local admission. [Sheet](components/ui/sheet.tsx) · [Fund Redistribution](features/redistribution.tsx)

## Generated agent instructions

The installed Next CLI can generate `frontend-nextjs/AGENTS.md` during `next dev`. In the independent scratch walkthrough it appeared as an untracked local file. Inspect `git status` after those commands and read any applicable generated instructions alongside the repository instructions. Follow the repository's change process when deciding whether to include a generated file. The installed Next documentation is under `frontend-nextjs/node_modules/next/dist/docs/`.

The [independent walkthrough record](../docs/verification/349-nextjs-contributor-walkthrough.md) lists its task, commands, and results.
