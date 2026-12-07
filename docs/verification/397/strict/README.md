# Strict Svelte-to-Next visual parity

The follow-up to the maintainer’s strict review covers all nine component handoffs for PR #398. It compares the pinned Svelte export at `5db3b4e6ec1b4429e835b3cae37cfea574e3b990` and the Next.js default export at `11a5fb032ce7743194a141edaf734f9be8881465`. [Review](https://github.com/JoseTomanan/money-sheet-monorepo/issues/397#issuecomment-7458311135) · [PR #398](https://github.com/JoseTomanan/money-sheet-monorepo/pull/398)

The 207 paired cases cover 34 scenarios. The primary viewports are 390 × 850 with touch emulation and 1280 × 850 with desktop input, each in Light and Dark. Applicable cases also check 419, 420, 767, 768, 1023, 1024 and 1279 px. Chromium `148.0.7778.96` on Windows used separate contexts at scale 1, `en-US`, and December 3, 2026 at 12:00 in `Asia/Manila`. GAS reads and writes used the same intercepted synthetic fixture. The cases include keyboard, pointer and touch interaction, reduced and normal motion, Split add/remove midpoints, and an Entries shimmer frame at 250 ms.

## Local checks

| Check | Result |
| --- | --- |
| Typecheck and unit suite | Typecheck passed, 4 unit tests passed |
| Production exports | Default and fixture-compatible builds passed |
| Default Chromium suite | 206 passed. Two fixture-only tests skipped. |
| Fixture-compatible Connection suite | 2 passed |
| Command Menu to Add focus return | 30 consecutive passes after moving focus restoration after overlay unmount |
| Paired matrix | 414 completed runs across 207 paired cases. Zero harness errors or unexpected requests. |

## Paired evidence

Each lossless WebP places Svelte on the left. The [run index](runs.json) includes the build IDs, capture names, exact differing pixel counts, bounds, sampled background pixels, active controls, and intercepted request counts. The [compressed measurements](measurements.json.gz) include element rectangles rounded to 0.1 CSS px, computed font, weight, line-height, foreground, background, padding, border, overflow, and animation properties for each capture. Pixel counts describe the images and do not set a pass threshold.

| Handoff | Captures |
| --- | --- |
| Launcher and Home | [390 Light](screenshots/home-390-light-reduce.webp) · [1280 Dark](screenshots/home-1280-dark-reduce.webp) · [Pull preview](screenshots/pull-preview-390-dark-reduce.webp) |
| Entries | [Desktop filters](screenshots/entries-1280-dark-reduce.webp) · [Mobile scroll end](screenshots/entries-end-390-light-reduce.webp) · [Week picker](screenshots/week-picker-open-390-light-reduce.webp) |
| Forms | [Add](screenshots/add-390-dark-reduce.webp) · [Edit](screenshots/edit-1280-light-reduce.webp) · [Redistribution](screenshots/redistribution-390-dark-reduce.webp) |
| Split | [Two legs](screenshots/split-1280-dark-reduce.webp) · [Add midpoint](screenshots/split-motion-add-midpoint-390-dark-no-preference.webp) · [Remove midpoint](screenshots/split-motion-remove-midpoint-1280-light-reduce.webp) |
| Bulk | [Selection bar](screenshots/bulk-390-dark-reduce.webp) · [Confirmation](screenshots/bulk-confirm-1280-dark-reduce.webp) |
| Commands and Help | [Filtered menu](screenshots/command-filter-1280-light-reduce.webp) · [Focus return](screenshots/command-filter-focus-return-1280-light-reduce.webp) · [Entries Help at 419](screenshots/entries-keyboard-help-419-dark-reduce.webp) |
| Settings | [Connected](screenshots/settings-390-dark-reduce.webp) · [Connected at 1279](screenshots/settings-1279-light-reduce.webp) · [Connection gate](screenshots/connection-gate-390-light-reduce.webp) · [Rejected connection](screenshots/connection-rejected-1280-dark-reduce.webp) |
| Sync and recovery | [Ready](screenshots/sync-390-dark-reduce.webp) · [Stale](screenshots/stale-sync-1280-light-reduce.webp) · [Entries shimmer](screenshots/loading-1280-dark-no-preference.webp) · [Cold error](screenshots/error-390-dark-reduce.webp) |
| Summary and Statistics | [Summary](screenshots/summary-390-light-reduce.webp) · [3 months](screenshots/statistics-period-390-dark-reduce.webp) · [12 months](screenshots/statistics-year-1280-light-reduce.webp) · [Unavailable](screenshots/statistics-unavailable-390-dark-reduce.webp) |

## Measured matches

- In both themes the desktop Entries filter crop from `(106, 121)` to `(358, 465)` was pixel-identical. At `(110, 180)` the two apps sampled `(245, 245, 247)` in Light and `(12, 12, 12)` in Dark. Both use the 82% background layer over the filter card. The mobile scroll region reached `171` px at the end in both apps. The desktop region reached `53` px.
- The touch Summary and default Statistics content crops from `(16, 142)` to `(374, 740)` were pixel-identical in both themes. The crop starts below the headers. The corresponding desktop content crops still differ at 27 pixels in Light and 28 in Dark.
- Resting Command Menu, ready Sync, and bulk Delete confirmation match pixel-for-pixel in the dialog crops at the two primary widths in both themes. The surrounding page can differ under each overlay. The initial Connection gate and settled rejection screens match across the four primary theme and width pairs.
- The Split harness checks add/remove durations of 160/100 ms with motion and 80/80 ms with reduced motion and captures each midpoint. The default browser suite also covers keyboard and pointer closure, route/scroll history, reductions in motion, and synthetic financial admissions and recovery.

## Retained behavior

- **Approved single-entry Delete variance.** Across the primary layouts, Next opens a confirmation from Edit and Svelte deletes directly. In Next, Cancel sent zero writes and returned focus to Delete entry in Edit. Confirm sent exactly one `deleteEntry` for fixture Entry ID `1`, left Entry ID `2` in the list, and restored focus to Entries Select. The paired matrix exercises Delete at 390 Dark and 1280 Light. [Mobile result](screenshots/delete-390-dark-reduce.webp) · [Desktop result](screenshots/delete-1280-light-reduce.webp) · [Maintainer decision](https://github.com/JoseTomanan/money-sheet-monorepo/issues/350#issuecomment-7433976890)
- **Week navigation.** Next retains the More week options ellipsis, previous/next controls, and date entry so a user can reach weeks outside the listed data. Svelte has the week list alone. Both selected the seeded earlier week and rendered its Entry. Next also retains native routes, history, and its own storage namespace. The Next Entries header places Sync before the week picker in sequential focus order. The additional control and focus order are pending review. [Week picker](screenshots/week-picker-open-1280-dark-reduce.webp) · [Storage and routing contract](../../../../docs/adr/0020-nextjs-staging-frontend.md)
- **Statistics after a malformed refresh.** Next keeps the confirmed figures and can show “Statistics awaiting sync.” The pinned reference has no equivalent cached-statistics warning in that case. The Next connected test exercises this state. The paired screenshots cover the cold unavailable and recovered states. This variance is pending review. [Connected test](../../../../frontend-nextjs/e2e/summary-connected.spec.ts) · [Recovered Statistics](screenshots/statistics-unavailable-recovered-390-dark-reduce.webp)

## Open visual differences

| Surface and condition | Observed difference |
| --- | --- |
| Shell, Entries and overlays | Small edge differences remain around the dock, launcher and header. Command and Sync can dim the underlying launcher differently. At 1280 both themes still show glyph paint differences in the Entries header and rows, including under Help and bulk confirmation. The desktop filter layer itself matches. The 390 Light week picker also has residual pixels around the open surface. |
| Add, Edit, Redistribution and Split | Both primary widths retain glyph and edge differences around controls, amount or date text, and borders, including after releasing pull-to-Add and at Split midpoints. For example, the 390 Dark Add dialog is `[0, 247.5, 390, 602.5]` in both and the active Outgoing button measures `[16, 404, 175, 42]` at `14px / 500 / 20px` with foreground `rgba(233, 158, 147, 0.9)` in both. The glyphs and edges still paint differently. The paint cause remains open. |
| Bulk selection | The confirmation crop matches at the two primary widths in both themes. The selection bar or dock behind it still differs at edges and shadows, especially in Dark. |
| Settings and Entries Help at responsive widths | At 1279 Light the Settings dialog rectangles both measure `[159.5, 125.1, 960, 724.9]` while the text and edges differ. At 419 Dark Entries Help measures `[16, 32.5, 387, 785]` in both and paints differently across the text and edges. The same Help case at 420 Dark has only a small corner residual inside the dialog. The paint cause remains open. |
| Summary and Statistics | The touch content crops match and small glyph or edge differences remain in headers, desktop content, and Statistics pending or unavailable states. The touch Statistics skeleton corners still differ. |

These gaps remain open under the maintainer’s exact-spacing, typography, and background criteria. The matrix exercised Chromium touch emulation. Real-device keyboard resizing and browser-specific paint remain unverified, including the Add sheet while a mobile soft keyboard changes the visual viewport.

## Reproduce

Build the pinned reference with `VITE_MOCK=false` and serve the Svelte export from `frontend/` with `npm run preview -- --host 127.0.0.1 --port 1111 --strictPort`. Build the implementation’s default Next export with the fixture compatibility variable unset and serve that export from `frontend-nextjs/` using `node tests/static-server.mjs` on port 3112. Use the browser installed for the Next Playwright package. From a checkout containing this evidence, pass the Next package, output directory and case file to the runner.

```powershell
$env:AUDIT_NEXT_SHA = '11a5fb032ce7743194a141edaf734f9be8881465'
node docs/verification/397/strict/reproduce.cjs frontend-nextjs strict-capture docs/verification/397/strict/jobs.json
```

The runner captures PNGs and writes raw measurements. `publish-evidence.py` takes the capture directory and an evidence directory and generates the lossless pairs, compressed measurements and run index using Pillow.
