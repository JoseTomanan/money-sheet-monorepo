---
name: money-sheet-run-and-operate
description: Runbook for running, building, deploying, and operating money-sheet-monorepo. Use when starting the dev server (npm run dev, port 3111), toggling Mock Mode vs a real Connection (Connection settings and Mock Mode dismissal), building (frontend/out/, clasp/dist/ is GENERATED — never hand-edit), deploying ("my doGet/doPost change isn't live", pinned deploymentId, clasp push vs clasp deploy, gas-deploy.yml, pages-deploy.yml, GitHub Pages, vercel.json, workflow_dispatch), running manual clasp push (cd clasp && npm run push, clasp login), spreadsheet operations (Autohide menu, Run setup, setup(), installWeeklyVisibilityTrigger, separator rows with blank col H, Categories menu category-sync trigger), or smoke-testing the live API (curl getEntries/getMaster/getCategories/getConfig, validate POST, error envelope, "unauthorized", GAS cold start, gh run list). Also answers "what output lands where" (dist dirs, Pages URL, coverage/, test-results/).
---

# Run and operate money-sheet-monorepo

Use `frontend/` for the production frontend, `clasp/` for GAS, and `tests/` for integration tests. Run commands from the relevant package.

## Production frontend

`frontend/` is the production frontend on `main`. Use Node 24. See the [Next.js contributor guide](../../../frontend/README.md) for local development on port 3111, static export checks on port 3112, and credential-free fixtures.

## Mock Mode and Connections

A fresh browser context starts in Mock Mode. Use Settings to connect to GAS. Exiting Mock Mode without a Connection opens setup. See the contributor guide for synthetic fixture and Pages storage modes.

## Builds

| Package | Command (from package dir) | Output | Notes |
|---|---|---|---|
| Production Next.js | `npm run build` | `frontend/out/` | Static export |
| clasp | `npm run build` | `clasp/dist/` | `tsc` then `scripts/strip-exports.js` (strips `export` keywords so files work as GAS globals). **`clasp/dist/` is generated and gitignored — NEVER hand-edit it or push without building**; see `money-sheet-change-control` |

## Deploys

Production uses the static export from `frontend/out/`. See the [contributor guide](../../../frontend/README.md) for build and export checks. The GAS workflow runs after a pull request with `clasp/**` changes merges to `main`.

| Workflow | Trigger paths | What it does |
|---|---|---|
| `.github/workflows/gas-deploy.yml` ("Deploy GAS") | `clasp/**` | Build, verify, push, and redeploy the personal and template-bound Apps Script targets using the environment-configured deployment IDs |

**CRITICAL — versioned deployment model.** `clasp push` only updates the script project's *source* (what the editor shows / HEAD deployment). The public `/exec` web-app URL is bound to a **pinned deployment** and serves a frozen *version* until that deployment is redeployed. So after any `doGet`/`doPost` change: pushing is NOT enough — `clasp deploy --deploymentId <pinned>` must run to cut a new version onto the same URL. CI does this; a manual `npm run push` does NOT. Full model: `sheets-gas-reference`.

**Manual local push** (updates source only, see above):

```bash
cd clasp && npm run push        # = npm run build && npx @google/clasp push -f
# requires prior: npx @google/clasp login
```

The target script id lives in `clasp/.clasp.json` (`rootDir: ./dist`). CI auth uses the `CLASP_CREDENTIALS` repo secret written to `~/.clasprc.json`.

## Spreadsheet operations (in the Google Sheet UI)

Custom menus built by `clasp/src/lib/menu.ts` on open:

| Menu item | Function | Effect |
|---|---|---|
| Autohide → Run autohide now | `applyRowVisibilityForActiveSheet` | Inserts missing separator rows (blank col H = separator marker) for completed weeks, then hides/shows rows by tier: current week shown, recent weeks separators-only, old weeks hidden. Runs under the document lock (ADR-0009) |
| Autohide → Install weekly trigger | `installWeeklyVisibilityTrigger` | Deletes any existing trigger for that handler, installs a time-based trigger: Sunday 01:00, Asia/Manila |
| Autohide → Run setup | `setup` | Generates an API secret (UUID) into Script Properties `API_SECRET` (confirm-overwrite alert if one exists, then displays it once) and seeds the Config sheet. **Does NOT create INCOMING/OUTGOING, MASTER, or Categories sheets** — those come from the spreadsheet template |
| Categories → Install category-sync trigger / Retry last category sync | `installCategorySyncTrigger` / `retryLastCategorySync` | Subcategory rename/delete sync (issue #126, `6_category_sync.ts`) — as of 2026-07-10 |

## Ops checks

Smoke-test the live API (placeholders — never commit real values; `GAS_URL` is the `/exec` web-app URL):

```bash
curl -sL "$GAS_URL?action=getEntries"      # -L required: GAS 302-redirects /exec
curl -sL -H "Content-Type: text/plain" -d '{"action":"validate","secret":"'$API_SECRET'"}' "$GAS_URL"
# expect {"ok":true}; wrong secret → {"ok":false,"error":"unauthorized","code":"auth",...}
```

All four GET actions (`getEntries`, `getMaster`, `getCategories`, `getConfig`) are unauthenticated; every mutation POSTs `Content-Type: text/plain`. Error envelope: `{ok:false, error, code, message}`, `code ∈ auth|validation|not_found|internal`. Full curl anatomy per action, envelope semantics, and cold-start expectations: [REFERENCE.md](REFERENCE.md).

Check recent workflows with `gh run list --limit 5`.

## Artifact map

| Path | What | Committed? |
|---|---|---|
| `frontend/out/` | Next.js static export | no (gitignored) |
| `clasp/dist/` | GAS push payload (generated) | no |
| `frontend/test-results/` | Playwright traces and test artifacts | no |

## When NOT to use this skill

- Env-from-scratch setup, tool versions, strip-exports internals → `money-sheet-build-and-env`
- What browser storage keys / Config sheet keys mean → `money-sheet-config-and-flags`
- Something is broken and you're triaging a symptom → `money-sheet-debugging-playbook`
- GAS runtime theory (deployments vs versions in depth, locks, quotas, CORS trick) → `sheets-gas-reference`
- Whether/how a change may be made or merged, CI gates → `money-sheet-change-control`
- Latency/cold-start measurement rather than expectation → `money-sheet-diagnostics-and-tooling`

## Provenance and maintenance

See the end of [REFERENCE.md](REFERENCE.md) for one-line re-verification commands for every volatile fact above.
