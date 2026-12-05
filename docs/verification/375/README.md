# Issue 375: shell and Home comparison

Svelte reference: `5db3b4e6ec1b4429e835b3cae37cfea574e3b990`. Next.js: branch based on `957fc67f1e559a338e934302ba480cc11cf761ba`, with this pilot's changes. Both use fresh synthetic Mock Mode data, Asia/Manila, a fixed clock of 2026-12-03 12:00 +08:00, and an 850px viewport height. Each image shows the full page.

| Width and theme | Svelte reference | Next.js pilot |
| --- | --- | --- |
| 390px Light | [Svelte](svelte-390-light.png) | [Next.js](next-390-light.png) |
| 390px Dark | [Svelte](svelte-390-dark.png) | [Next.js](next-390-dark.png) |
| 1280px Light | [Svelte](svelte-1280-light.png) | [Next.js](next-1280-light.png) |
| 1280px Dark | [Svelte](svelte-1280-dark.png) | [Next.js](next-1280-dark.png) |

The balance, recent mock entries and category amounts match. Material differences remain in the mock banner, header controls, navigation dock and add button styling; Home also lacks the reference's All entries and See all links and has spacing differences. These are inputs to the broader interaction and component audit in #374, rather than a claim of complete parity.
