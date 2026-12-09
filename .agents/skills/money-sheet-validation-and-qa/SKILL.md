---
name: money-sheet-validation-and-qa
description: Choose and run the right money-sheet-monorepo validation evidence: unit/type/parity checks, mock-browser E2E, or deliberately authorized live-sheet integration and shakedown. Use when adding or changing tests, deciding which commands prove a change, interpreting CI coverage, or preparing a release after frontend, clasp, or cross-package work.
---

# Validation and QA

Match the evidence to the change. Run commands from the package named below; this repo has independent npm packages, not a root workspace.


## Production frontend

`frontend/` is the production frontend on `main`. Use Node 24. See the [Next.js contributor guide](../../../frontend/README.md) for local development on port 3111, static export checks on port 3112, and credential-free fixtures.

## Evidence map

| Change | Required evidence | Add when behavior changes |
|---|---|---|
| `clasp/` implementation | `npx tsc --noEmit` and `npm run test:run` | focused `src/**/*.test.ts` unit test with injected GAS collaborators |
| Next.js app or UI | In `frontend/`, run `npm run typecheck` and `npm test` | Build and run `npm run test:e2e` for an affected user flow |
| Frontend workflows | `npm run typecheck` and `npm test` in `frontend/` | Targeted intercepted GAS or Mock Mode browser checks |
| Wire types, tag validation, or week logic crossing packages | all clasp and frontend checks plus `cd tests && npm run typecheck` | preserve the type guards and `frontend/lib/parity.test.ts`; update both sides together |
| Real GAS and spreadsheet mutation path | normal local checks; then an explicitly authorized live test | `cd tests && npm test` for integration |

Use the applicable jobs in the workflow files for CI evidence. Browser tests cover Mock Mode and intercepted GAS.

## Tight local loop

1. Start with the smallest affected test file, then run its package suite.
2. Run the package type checks. Next.js uses `npm run typecheck`, and clasp uses `npx tsc --noEmit`.
3. For cross-package behavior, run all contract/parity gates. A failed guard means the implementation drifted, not that the guard should be relaxed.
4. Use Mock Mode or intercepted GAS for browser checks. Next.js Playwright serves the static export.

## Live-test boundary

`tests/.env` contains `GAS_URL` and `API_SECRET`; it is gitignored and its values must never appear in output or commits. The live suite mutates the real spreadsheet.

- `cd tests && npm test` exercises integration contracts against GAS.

For a backend mutation change, use the authorized live suite after deterministic unit tests.

## Test design rules

- Test pure domain and transformation logic directly; inject GAS/browser collaborators at the boundary.
- Make regression tests reproduce the former bad input or ordering, then assert the user-visible/API outcome.
- Keep production behavior and test selectors compatible. If a UI change breaks E2E selectors, update the selectors in the same change.
- Never suppress a parity/type guard with `@ts-ignore`, delete it, or turn it into an assertion that cannot fail.
- Treat test flakiness as a defect to investigate; do not add retries except where an external live service genuinely needs bounded cold-start handling.

## Useful commands

```bash
cd clasp && npx tsc --noEmit && npm run test:run
cd frontend && npm run typecheck && npm test
cd frontend && npm run build && npm run test:e2e
cd tests && npm run typecheck
```

## When NOT to use this skill

- Failure investigation and minimization → `money-sheet-debugging-playbook`.
- Measuring latency, cold starts, lock contention, or test performance → `money-sheet-diagnostics-and-tooling`.
- Environment provisioning and credentials → `money-sheet-build-and-env`.
- Merge/deploy policy → `money-sheet-change-control`.

## Provenance

- Scripts: `clasp/package.json`, `frontend/package.json`, `tests/package.json`.
- CI boundary: `.github/workflows/ci.yml` and `.github/workflows/nextjs-ci.yml`.
- Browser behavior: `frontend/playwright.config.ts`.
