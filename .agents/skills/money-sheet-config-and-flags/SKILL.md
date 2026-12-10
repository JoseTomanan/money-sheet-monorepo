---
name: money-sheet-config-and-flags
description: Find Money Sheet configuration for the Config sheet, Next.js browser storage and build modes, GAS Script Properties, and Pages deployment.
---

# Config and flags catalog

Every knob in this repo, its default, its owner, and how to change it safely. Volatile facts date-stamped (as of 2026-07-10). Line numbers drift — re-verify with the Provenance commands.

## Axis 1 — Config sheet keys (spreadsheet-scoped settings)

The **Config sheet** is a 2-column key→value sheet in the spreadsheet (col A key, col B value), served by the `getConfig` GET action as `ConfigMap = Record<string, string>` and merged over frontend defaults.

| Key | Default | Status | Owner code |
|---|---|---|---|
| `currency` | `₱` | production | seeded in `DEFAULT_CONFIG_ROWS` (`clasp/src/lib/config.ts:2`); fallback `DEFAULT_CONFIG` (`frontend/lib/adapter-real.ts:47`); read from the financial workflow |
| `nickname` | `""` | production | same seed; consumed in `frontend/components/home.tsx` greeting |
| `week_start` | — | **candidate / DEAD CODE (as of 2026-07-10)** | Documented in `CONTEXT.md:79` but NOT in `DEFAULT_CONFIG_ROWS` and read nowhere (`grep -rn week_start clasp/src frontend/lib` → 0 hits). Reserved for open issue #87; implementer notes live at the bottom of CONTEXT.md's week section (line 105): update `weekStartOf` (frontend) and `weekStartOfStr` (clasp) in tandem. |

Guards: GAS `getConfig()` (`clasp/src/8_config.ts`) returns `{}` when the sheet is missing (legacy spreadsheets) — the frontend fallback masks provisioning gaps. `parseConfigRows` skips rows with empty keys. `ensureConfigSheet` (called by `setup()` in `clasp/src/7_setup.ts`) is a no-op when the sheet exists — it never re-seeds new defaults into old spreadsheets.

## Axis 2 — Frontend environment

Next.js starts in Mock Mode in a fresh browser context. Configure a real Connection through Settings. `NEXT_PUBLIC_PAGES_BASE_PATH` controls the production Pages path and preserves its prior Svelte browser storage keys. Local previews use isolated keys. `NEXT_PUBLIC_STORAGE_MODE=fixture-svelte` selects Svelte-compatible keys for synthetic fixtures. See the [Next.js contributor guide](../../../frontend/README.md) for commands.

## Axis 3 — Browser storage

Next.js uses `next_ms_connection`, `next_ms_mock_dismissed`, `next_ms_character_shortcuts`, and `next_ms_queue_legacy_owner`. Its queue and cache use `next_ms_queue:v2:<JSON URL>` and `next_ms_cache:v2:<JSON URL>`. The theme uses `theme-preference`.

### Browser storage keys

| Key | Shape | Owner module |
|---|---|---|
| `ms_connection` | JSON `Connection` = `{ gasUrl, apiSecret }` | `frontend/lib/connectionWorkflow.ts` and `frontend/lib/financial.tsx` |
| `ms_mock_dismissed` | Flag indicating the user exited Mock Mode | `frontend/lib/connectionWorkflow.ts` |
| `ms_queue` | JSON `QueueItem[]` — Offline Queue ops `add \| addBatch \| edit \| delete` | `frontend/lib/queue.ts` |
| `ms_cache` | JSON `CachePayload` = `{ entries, master, categories, config? }` | `frontend/lib/cache.ts` |
| `theme-preference` | `'system' \| 'light' \| 'dark'` | `frontend/components/shell.tsx` |
| `ms_character_shortcuts` | `'false'` disables Shift+N, ?, and G sequences; absent defaults on. Settings and contextual help own this browser/device preference; traversal and Ctrl/Cmd shortcuts remain enabled. | `frontend/features/shortcuts.tsx` |

Mock Mode predicate: `connection == null && !ms_mock_dismissed` — first visit with clean storage is Mock Mode.

## Axis 4 — GAS Script Properties

| Property | Purpose | Set by |
|---|---|---|
| `API_SECRET` | Shared secret checked on all POST (mutation) actions | `setup()` menu action → `runSetup` (`clasp/src/lib/setup.ts`) via `Utilities.getUuid()`, with confirm-overwrite prompt; read in `clasp/src/9_main.ts:8` |

Open issue #95 (as of 2026-07-10) proposes word-based secrets — UUID is current behavior.

## Axis 5 — Deployment config

| File | Keys | Notes |
|---|---|---|
| `clasp/.clasp.json` | `scriptId`, `rootDir: "./dist"` | committed; push targets `dist/` only |
| `clasp/src/appsscript.json` | `timeZone: "Asia/Manila"`, `runtimeVersion: "V8"`, `webapp.executeAs: "USER_DEPLOYING"`, `webapp.access: "ANYONE_ANONYMOUS"`, `oauthScopes: [spreadsheets, script.external_request]` | copied to `dist/` by the build's strip-exports step |
| `.github/workflows/gas-deploy.yml` | **hardcoded** `--deploymentId AKfycbxdLiLC…` in the deploy step; secret `CLASP_CREDENTIALS` → `~/.clasprc.json` | changing the deployment means editing this workflow |
| `frontend/next.config.ts` | `output: "export"`, `trailingSlash: true` | Next.js static export |
| `tests/.env` | `GAS_URL`, `API_SECRET` (template `tests/.env.example`; gitignored) | consumed by `tests/src/client.ts` `requireEnv` |

## Checklist — add a Config sheet key end-to-end

Reference implementation notes: CONTEXT.md week section (#87 implementer note). File an issue first (see `money-sheet-change-control`).

1. `clasp/src/lib/config.ts` — add `["your_key", "default"]` to `DEFAULT_CONFIG_ROWS`. Note `ensureConfigSheet` only seeds NEW spreadsheets; existing sheets need the row added manually (or a migration).
2. Wire type: `ConfigMap` in `clasp/src/lib/dispatch.ts:82` is `Record<string, string>` — no change needed for string values; parity guards (`clasp/src/_contract_parity.ts:21`, `tests/src/wire-contract.parity.ts:32`) hold automatically. Never weaken them.
3. `frontend/lib/types.ts` — extend `interface Config` if the key needs a required field with a client-side default (like `currency`).
4. `frontend/lib/adapter-real.ts` — add the default to `DEFAULT_CONFIG` (merged over on fetch AND used as catch-all fallback); mirror in `mockGetConfig` (`frontend/lib/mock.ts`) and the store's initial `$state` (`frontend/lib/lib/store.svelte.ts:20`).
5. Surface in Settings UI (`frontend/components/shell.tsx`) or the consuming view. Constrained-choice keys get Google Sheets dropdown chip validation on the value cell (CONTEXT.md:79).
6. Document the key in CONTEXT.md's Config sheet paragraph. Validate: `cd clasp && npx tsc --noEmit && npm run test:run`; `cd frontend && npm run typecheck && npm test`.

## When NOT to use this skill

- Recreating the dev environment, install traps, port 3111, strip-exports build → `money-sheet-build-and-env`.
- Actually deploying (CI runs, manual clasp push/deploy, `setup()` operation, triggers) → `money-sheet-run-and-operate`.
- GAS platform theory (Script Properties semantics, locks, quotas, CORS text/plain trick) → `sheets-gas-reference`.
- Debugging a symptom whose cause happens to be config → start at `money-sheet-debugging-playbook`.
- Process for landing a config change (issue-first, parity-checks-are-sacred) → `money-sheet-change-control`.

Details, shapes, and behavior notes per axis: see [REFERENCE.md](REFERENCE.md).

## Provenance and maintenance

Verified against the repo 2026-07-10. Re-verify each axis:

```bash
grep -n "DEFAULT_CONFIG_ROWS" clasp/src/lib/config.ts                      # Axis 1 seeds
grep -rn "week_start" clasp/src frontend/lib                               # Axis 1 dead-code check (expect 0 hits)
gh issue view 87 --json state,labels                                       # Axis 1 candidate status
rg "localStorage|storageKey" frontend/lib frontend/components/shell.tsx
grep -rn "API_SECRET" clasp/src --include="*.ts" | grep -v test            # Axis 4
grep -n "deploymentId" .github/workflows/gas-deploy.yml                    # Axis 5 deployment id
rg "NEXT_PUBLIC_PAGES_BASE_PATH" frontend/next.config.ts .github/workflows/pages-deploy.yml
grep -n "ConfigMap\|Config" clasp/src/_contract_parity.ts frontend/lib/lib/wire-contract.parity.ts  # checklist parity claims
```
