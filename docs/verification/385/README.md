# Typography, spacing and alignment audit (#385)

This record compares the pinned Svelte reference with the integrated Next.js staging export. The side-by-side images place Svelte on the left and Next.js on the right. They are evidence of one controlled fixture and viewport, not a general accessibility or financial correctness review. Chart fills, series contrast and other chart-specific treatment are outside this issue.

## Reproduction

- Svelte reference: `5db3b4e6ec1b4429e835b3cae37cfea574e3b990`; Next.js integrated staging: `c644fc5ae1becde3e97071b5bd9348be35f89e3e`.
- Windows, Playwright Chromium `148.0.7778.96`. Clock: `2026-12-03T12:00:00+08:00`; timezone `Asia/Manila`. Both applications use independent browser contexts with a 390 or 1280 CSS-pixel width, 850-pixel height, device scale factor 1, the same Light or Dark system theme and reduced motion. Mobile contexts have touch enabled.
- [fixture.json](fixture.json) contains synthetic data. The capture harness seeds only `https://fixture.invalid/exec` and an invented secret. It intercepts fixture GAS reads, aborts unexpected external requests or writes, waits for ready sync, and opens the same route/dialog in each app. No live GAS or personal data is used. Screenshot animations and carets are disabled. Browser storage is isolated per context. One browser binary and operating system render both apps.
- Home, Entries for the week of 2026-11-29, Summary and Deeper Statistics are captured at rest. Settings, Command Menu and Add Entry are opened from Home; Fund Redistribution is opened from Entries. Each image includes the shell for its state. The initial viewport is captured; scroll position is at the top.

With separate clean checkouts and Node 24, install each package from its lockfile. In the pinned Svelte checkout's `frontend/`, build with `VITE_MOCK=false npm run build`, then run `npm run preview -- --host 127.0.0.1 --port 1111 --strictPort`. This serves `frontend/dist` at `/money-sheet-monorepo/`. In the integrated Next checkout's `frontend-nextjs/`, unset `NEXT_PUBLIC_STORAGE_MODE`, run `npm run build`, then run its static server with `NEXT_TEST_PORT=3155 node tests/static-server.mjs`. In a separate shell from the audit checkout, run:

```sh
NEXT_TEST_PORT=3155 node docs/verification/385/capture.cjs /absolute/path/to/integrated/frontend-nextjs docs/verification/385/fixture.json /absolute/path/to/output
```

On PowerShell, set `$env:VITE_MOCK = 'false'` before the Svelte build and `$env:NEXT_TEST_PORT = '3155'` before each Next server/capture command. Use `npm.cmd` in place of `npm` if PowerShell blocks its script shim. The harness writes 32 paired WebP images and `measurements.json`; the latter contains viewport-relative DOM rectangles, computed font properties, padding and gaps. Compare equivalent leaf elements, not parent rectangles; coordinates are CSS pixels relative to the viewport. Text and landmarks can legitimately differ by state or content, so the measurements below identify the selected element and context. Every pair must complete without an unexpected network request.

## Evidence

All 32 pairs completed with the expected intercepted fixture requests and no unexpected requests. The [raw measurements](evidence/measurements.json) contain all visible observed nodes. The images are arranged Svelte left, Next right:

| State | 390 Light | 390 Dark | 1280 Light | 1280 Dark |
| --- | --- | --- | --- | --- |
| Home and shell | [view](evidence/home-390-light.webp) | [view](evidence/home-390-dark.webp) | [view](evidence/home-1280-light.webp) | [view](evidence/home-1280-dark.webp) |
| Entries | [view](evidence/entries-390-light.webp) | [view](evidence/entries-390-dark.webp) | [view](evidence/entries-1280-light.webp) | [view](evidence/entries-1280-dark.webp) |
| Summary | [view](evidence/summary-390-light.webp) | [view](evidence/summary-390-dark.webp) | [view](evidence/summary-1280-light.webp) | [view](evidence/summary-1280-dark.webp) |
| Deeper Statistics | [view](evidence/statistics-390-light.webp) | [view](evidence/statistics-390-dark.webp) | [view](evidence/statistics-1280-light.webp) | [view](evidence/statistics-1280-dark.webp) |
| Settings | [view](evidence/settings-390-light.webp) | [view](evidence/settings-390-dark.webp) | [view](evidence/settings-1280-light.webp) | [view](evidence/settings-1280-dark.webp) |
| Command Menu | [view](evidence/command-menu-390-light.webp) | [view](evidence/command-menu-390-dark.webp) | [view](evidence/command-menu-1280-light.webp) | [view](evidence/command-menu-1280-dark.webp) |
| Add Entry | [view](evidence/entry-390-light.webp) | [view](evidence/entry-390-dark.webp) | [view](evidence/entry-1280-light.webp) | [view](evidence/entry-1280-dark.webp) |
| Fund Redistribution | [view](evidence/redistribution-390-light.webp) | [view](evidence/redistribution-390-dark.webp) | [view](evidence/redistribution-1280-light.webp) | [view](evidence/redistribution-1280-dark.webp) |

## Measurements and proposed dispositions

Values below are from the 390 Light pair. Rectangles and y positions are CSS pixels, not glyph baselines. `normal` is the browser's computed line-height value. The screenshots and raw data cover the other theme and width combinations; these values are examples, not claims that every viewport has the same delta.

| Landmark | Svelte | Next | Impact and proposed disposition |
| --- | --- | --- | --- |
| Home greeting | 28px / 600 / 42px; x=16 | 30px / 700 / normal; x=20 | Next gives the title more visual weight and moves it 4px inward. Shared page heading and shell styles in `frontend-nextjs/app/globals.css` affect multiple routes. Review as one typography decision, coordinated with the #375 pilot and #379 shell work. |
| Home “By category” | 13px / 600 / 19.5px; y=393 | 13px / 600 / normal; y=412 | Same nominal size, but section appears 19px lower. Review accumulated heading, card and section spacing together rather than correcting the label alone. |
| Entries direction “All” control | 12px / 600 / 16px; x=20, y=130, 44px high, horizontal padding 8px | 16px / 600 / normal; x=19, y=119, 44px high, horizontal padding 10px | The label is larger while the touch height is retained. The category filters and rows start higher. Coordinate any adjustment with #382's responsive filters and selection controls. |
| Entries first date and amount | “Dec 1”: x=28, y=262.8, 11px / 16.5px and tabular numerals. “+₱3.00”: right edge x=362, 14px / 600 | Date x=28, y=242.5, 11px / normal, numeric variant normal. Amount right edge x=362, 13px / 400 and tabular numerals | Right amount anchor matches in this sample; lighter, smaller amounts and differing numeric settings change scan emphasis. Review the shared `EntryRow` and money typography; test varying digit widths and dates before deciding. |
| Summary Housing total | 20px / 700 / 30px, right edge x=358, y=148 | 20px / 700 / normal, right edge x=358, y=168 | The amount anchor matches, while a repeated “Funds health” context and denser subsequent rows change the vertical rhythm. The next total begins at y=243 vs y=237 in Svelte; later rows progressively move upward. Review Summary heading and row rhythm as a focused follow-up. |
| Deeper Statistics labels and totals | “Flow” y=196, 13px / 600 / 19.5px; incoming ₱150 y=341, 15px / 600; “Where it went” y=480 | “Flow” y=194, 13px / 600 / normal; incoming y=333, 15px / 700; “Where it went” y=469 | Denser vertical rhythm and heavier totals change hierarchy. Category amount right edges both land at x=358; Next uses 14px / 700 vs 14px / 600 in Svelte. Review `.section-heading`, `.stats-*` and shared money rules; chart-specific fills and contrast remain outside this audit. |
| Deeper Statistics back control | 13px / 500, 19.5px line height, x=16 | 13px / 700, normal line height, x=20 | Next renders a visibly blue underlined link in the captured state. Review navigation control styling with shell work, without changing its route behavior. |

The Svelte design uses `PageHeader`, `SectionHeader`, `EntryRow` and `Money`, with the shared monospace stack and tabular numerals described in [DESIGN.md](../../../DESIGN.md). Next composes its own `EntryRow`, page and section styles in `frontend-nextjs/components/` and `frontend-nextjs/app/globals.css`; some totals use local `strong` styling. Different font stacks, explicit weights and inherited line heights therefore recur across views. The visible screenshot is the final arbiter for this fixture: a monospace font can provide equal digit widths even where computed `font-variant-numeric` is `normal`.

The Entry and Fund Redistribution pairs show substantial sheet layout differences; their form structure and interaction overlap #381, with gesture and entrance behavior under #380. Settings overlaps #384, and Command Menu overlaps #383. These pairs document the current integrated state rather than reopening those implementations here. Explicit single-entry delete confirmation is an accepted #381 variance and is not assessed by the Add Entry screenshot. #378 and #382 own loading-to-confirmed-empty behavior; this populated static capture does not verify that boundary. #373 component replacement and financial behavior are outside this investigation.

Proposed next step for #350: decide whether the remaining shared heading/money typography and Summary/Statistics rhythm should match the pinned reference, then scope a separate issue for the accepted differences. Do not treat this audit itself as a request to alter charts or financial calculations. This comparison uses one synthetic dataset and initial scroll position; it does not establish behavior for long content, every device, or live data.
