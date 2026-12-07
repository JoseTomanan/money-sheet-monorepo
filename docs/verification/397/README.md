# Next.js visual parity recheck

The [strict visual parity follow-up](strict/README.md) records the newer implementation, comparison matrix, and residual differences.

This record covers the integrated implementation for [#397](https://github.com/JoseTomanan/money-sheet-monorepo/issues/397), the follow-up to [#374](https://github.com/JoseTomanan/money-sheet-monorepo/issues/374) and [#350](https://github.com/JoseTomanan/money-sheet-monorepo/issues/350).

| Build | Commit |
| --- | --- |
| Pinned Svelte reference | `5db3b4e6ec1b4429e835b3cae37cfea574e3b990` |
| Next.js staging baseline | `a9e49ac87524debab395428225301cdf9573ac21` |
| Integrated Next.js static export | `6991beae12bb3e3abdda35bce094320bb5f5fb47` |

Both apps used Playwright with Chromium `148.0.7778.96`, the same synthetic GAS fixture, a fixed clock of December 3, 2026 at noon in `Asia/Manila`, and 390 × 850 and 1280 × 850 viewports in Light and Dark. The mobile runs used touch emulation. The matrix includes normal and reduced motion. Playwright intercepted GAS requests in isolated browser contexts. The original audit used Chromium 158 and includes the fixture, reproduction steps, and baseline images. [Original audit](https://github.com/JoseTomanan/money-sheet-monorepo/tree/4eef449223778a8cd84a027fc8b1c77719464854)

## Checks

| Check | Result |
| --- | --- |
| `npm run typecheck` | Passed |
| `npm test` | 4 passed |
| Default and fixture-compatible production builds | Both passed |
| Default Chromium suite | 204 passed. 2 fixture-only tests skipped. |
| Fixture-compatible Chromium Connection tests | 2 passed |
| Paired synthetic recheck | 220 completed browser runs across 110 paired cases and 38 scenarios. Zero runner errors or unexpected requests. |

## Paired screenshots

Each pair shows pinned Svelte on the left and the integrated Next.js export on the right. The 24 examples below come from 152 generated pairs. The [run index](runs.json) records scenarios, requests, focus, and scrolling regions.

| Handoff | Selected comparisons |
| --- | --- |
| Launcher and Home | [Mobile Home](screenshots/home-390-light-reduce.webp) · [Desktop Home](screenshots/home-1280-dark-reduce.webp) |
| Entries | [Mobile week picker](screenshots/week-picker-open-390-light-reduce.webp) · [Desktop filtered Entries](screenshots/entries-filtered-1280-dark-reduce.webp) |
| Forms | [Mobile Add](screenshots/add-390-light-reduce.webp) · [Desktop Redistribution](screenshots/redistribution-1280-dark-reduce.webp) |
| Split Entry | [Mobile Split](screenshots/split-390-dark-reduce.webp) · [Desktop Split](screenshots/split-1280-light-reduce.webp) |
| Bulk selection | [Mobile selection bar](screenshots/bulk-390-light-reduce.webp) · [Desktop confirmation](screenshots/bulk-confirm-1280-dark-reduce.webp) |
| Command Menu | [Mobile Command Menu](screenshots/command-390-light-reduce.webp) · [Desktop keyboard focus return](screenshots/command-filter-focus-return-1280-dark-reduce.webp) |
| Settings | [Mobile Connection gate](screenshots/connection-gate-390-light-reduce.webp) · [Desktop rejection](screenshots/connection-rejected-1280-dark-reduce.webp) · [Mobile Settings](screenshots/settings-390-light-reduce.webp) · [Desktop Settings](screenshots/settings-1280-dark-reduce.webp) |
| Sync | [Mobile Sync](screenshots/sync-390-light-reduce.webp) · [Desktop focus return](screenshots/sync-focus-return-1280-dark-reduce.webp) · [Stale sync](screenshots/stale-sync-1280-dark-reduce.webp) · [Cold loading](screenshots/loading-390-light-reduce.webp) · [Cold error](screenshots/error-390-light-reduce.webp) |
| Summary and Deeper Statistics | [Mobile Summary](screenshots/summary-390-light-reduce.webp) · [Desktop Summary](screenshots/summary-1280-light-reduce.webp) · [Mobile three-month Statistics](screenshots/statistics-period-390-dark-reduce.webp) |

The accepted single-entry Delete confirmation was exercised against intercepted GAS. Cancel returned keyboard focus to Delete Entry in Edit and sent no mutation. Confirm sent one `deleteEntry` mutation, removed only the requested Entry, and returned focus to the Entries bulk-select control. [Maintainer decision](https://github.com/JoseTomanan/money-sheet-monorepo/issues/350#issuecomment-7433976890)

## Remaining differences for review

- Next.js keeps Sync with the header actions. Svelte places the indicator at the leading edge. The desktop Settings button also uses icon-only presentation in Next.js.
- The Entry sheet keeps generic Add/Edit headings and visible Split leg navigation. Forms differ in spacing, and Next.js shows the native date affordance and focuses the amount field when switching Split legs.
- The Next.js week picker keeps previous/next arrows and direct date input. Desktop bulk Cancel appears in the fixed selection bar, and the mobile Clear all control is centered above the filters.
- Command labels and ordering differ. Connected Settings sits lower on desktop and uses some different labels and feedback wording. Summary and Deeper Statistics retain small spacing differences around headings and cards.
