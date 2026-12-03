# Domain Glossary

## Entry
A single financial transaction. One row in the INCOMING/OUTGOING sheet. Fields: date, tag, main category (formula-resolved), description, direction, amount, entry ID, and a write-once Mutation ID. The unit of all reads and writes via the GAS API. Amount is normally positive, but the manual entry form permits typing a negative amount or zero directly on **either** direction (ADR-0012) — most commonly to indicate a redistribution drain on an Incoming Entry (see Fund Redistribution), but not restricted to that case. See Amount Field for where that rule lives. Entries in the sheet are ordered chronologically by date; a newly added Entry, or an existing Entry whose date changes, follows existing Entries on the same date. Within a date, display order follows the Entry's 1-based sheet row position (not Entry ID) — dragging rows in the sheet reorders the website to match; an Entry not yet written to the sheet (optimistic or offline-queued) has no row and sorts last in its date group until confirmed.

## Amount Field
A policy-bearing amount input in the frontend (`frontend/src/lib/amountField.ts`, ADR-0012): sanitizing keystrokes, resolving formulas/arithmetic on blur, and validating for save/submit are all decided by one named adapter, never a boolean threaded separately through each. Two adapters exist: `entryAmount` (manual Add/Edit Entry, either direction — accepts any sign, including zero) and `redistributionAmount` (Fund Redistribution's "Amount to move" — must be strictly positive; moving zero or less between Categories has no sensible meaning).

Amount Field validation also returns the numeric submission value used by Add,
Edit, Split Entry, and Fund Redistribution, without requiring blur first.
Expression results use the existing two-decimal blur rounding; plain numeric text
keeps its precision. Invalid input never produces an amount payload, and a
Redistribution amount must remain strictly positive after rounding (issue #233).

## Split Entry
A user-initiated group of Entries that share the same date and description, each with a different Tag and amount. Structurally identical to a series of independent single Entries — no special field or ID distinguishes them in the sheet. The first leg carries the real description; subsequent legs use `^^` as their description (a human-readable ditto marker). The app groups legs by a leading `^^` (prefix match, not exact equality), so a ditto leg's description may also continue past the marker, e.g. `^^ extra detail`. All legs are submitted together as one atomic `addEntries` batch (see ADR-0008) — either every leg lands or none does; the main leg is guaranteed the lowest Entry ID in the run.

## Category
One of seven top-level budget buckets: **HOUSING, FOOD, TRANSIT, HEALTH, FINANCE, LIFESTYLE, MISC**. Always written in ALL CAPS. A Category is the coarsest grouping; Budgets are computed per Category.

## Subcategory
A named expense type that belongs to exactly one Category (e.g., `Dining → FOOD`, `Uniform → MISC`). Written in Title Case. Defined in the Categories sheet. New subcategories can be added there at any time; formulas update automatically.

Default subcategories by category:
- **HOUSING**: Rent, Utilities, Maintenance
- **FOOD**: Groceries, Dining
- **TRANSIT**: Commute Fare, Auto Maintenance, Fuel, Parking
- **HEALTH**: Consultation Fee, Pharmacy, Fitness, Insurance
- **FINANCE**: Tax, Debt, Investment, Savings
- **LIFESTYLE**: Leisure, Entertainment, Subscription, Grooming, Clothing, Gifts
- **MISC**: Career, Uniform, Tools

## Tag
The value in column C of INCOMING/OUTGOING. Tag is **polymorphic based on Direction**:
- On an **Incoming** Entry: Tag is a Category (e.g., `HOUSING`)
- On an **Outgoing** Entry: Tag is a Subcategory (e.g., `Dining`), or its parent Category alone (e.g., `FOOD`) — Subcategory is optional on Outgoing

A Subcategory-level Tag is never valid on an Incoming Entry. A bare Category-level Tag, however, is a permanently valid Outgoing Tag — not merely a recovery-only bypass — so that an Entry whose Subcategory was later removed or renamed out of the Categories sheet (an "orphaned" tag) can always be retagged to its parent Category and edited again (issue #123).

## Direction
Whether an Entry is **Incoming** (`I`) or **Outgoing** (`O`). Stored in column F of INCOMING/OUTGOING. Determines the valid domain of Tag.

## Entry ID
A stable, auto-incrementing integer stored in column H of INCOMING/OUTGOING. Written by GAS when the row is first created; never changes. Used to identify a specific Entry for edit and delete operations. Values are never reused after deletion. GAS reserves IDs from a per-spreadsheet high-water mark in Script Properties while holding the shared document lock; an atomic batch reserves one contiguous block in request order. A legacy spreadsheet initializes the mark from the greatest Entry ID still present on its first post-migration insert, while a copied spreadsheet rebinds inherited allocator state to its own spreadsheet identity (ADR-0016).

## Mutation ID
An opaque browser-generated key stored in column I of INCOMING/OUTGOING for a new Entry save operation. Every delivery attempt of one single Entry or atomic batch uses the same key. GAS uses it under the document lock to return the original Entry or ordered batch on a retry, and rejects a reused key with different content. It is not an Entry identifier: GAS alone assigns Entry IDs, and historical rows intentionally retain blank Mutation IDs.

## Main Category
Column D of INCOMING/OUTGOING. A VLOOKUP formula that resolves any Tag (Category or Subcategory) to its parent Category. Formula-driven; GAS never writes to it. Its ARRAYFORMULA stays anchored in D2: Entry and Week Separator insertion, deletion, and date reordering copy/clear only B:C and E:I, leaving D fixed. Used by MASTER sheet SUMIF formulas to aggregate Outgoing Entries by Category.

## Budget
The net balance for a Category. Computed as: sum of all Incoming Entries whose Tag equals that Category, minus sum of all Outgoing Entries whose Main Category resolves to it. Rolling all-time (no period resets). A Budget can go negative.

## Fund Redistribution
A user-initiated reallocation of a fixed amount from one Category's Budget to another. ON HAND is unchanged by a redistribution. Modeled as a pair of Incoming Entries written together: a negative-amount Entry draining the source Category's Budget and a positive-amount Entry crediting the target Category's Budget. Its amount field uses the `redistributionAmount` policy (see Amount Field) — a positive amount is required to move; a negative or zero amount is otherwise permitted on manual entries of either direction (see Entry). Like a Split Entry, both legs are submitted as one atomic `addEntries` batch (ADR-0008).

## ON HAND
The sum of all Category Budgets. Represents total money currently available across all categories. Displayed in the MASTER sheet. Derived entirely from spreadsheet formulas; GAS never writes to it.

## Connection
The user-provided configuration required to reach their spreadsheet: a GAS web app URL and an API secret. Stored in the browser's localStorage, scoped to the device. Without a Connection, the app cannot make any API calls. A user configures their Connection once per device via the Settings screen; it can be changed at any time. Structurally: `{ gasUrl: string, apiSecret: string }`.

The exact saved URL owns its financial snapshot and pending work; secrets are credentials, excluded from destination identity. A different URL activates separate state immediately. Secret rotation preserves ownership but invalidates the old request lifetime. Delayed completions cannot publish into a new lifetime; an already-sent write may still commit at its original destination. See ADR-0017.

Each copied template provisions its own API secret from the bound script's `onOpen()` lifecycle. Newly provisioned and deliberately rotated secrets are memorable four-word PascalCase phrases with an adjective/adjective/adjective/noun structure; existing secrets remain opaque and are never rewritten solely to match that format. Script Properties hold both `API_SECRET` and the spreadsheet ID it belongs to: reopening the same spreadsheet preserves the secret, while a copied script carrying source properties detects the new spreadsheet identity and generates a different secret. Existing spreadsheets that predate the identity property adopt their existing secret without invalidating saved Connections. Editors retrieve the secret from **Connection → Show connection details**; it is never exposed by `doGet`, `getConfig`, or another unauthenticated API response. **Connection → Rotate API secret** is an explicit recovery action, not an onboarding step.

## Keyboard shortcuts

Contextual shortcuts delegate to existing Entry submission, bulk selection, and
canonical navigation actions. Ctrl+Enter (Cmd on Mac) saves the active Add/Edit
sheet through Save, including every Split Entry leg and unblurred arithmetic.
Local admission refusal retains the draft or bulk selection. Nested popups own
their interaction before their parent sheet. Category/Subcategory arrows move
focus without committing a Tag; native activation preserves optional Subcategory
and bare Outgoing Category semantics.

Character shortcuts (Shift+N, ?, G sequences) default on and can be disabled
together in Settings or contextual help. The `ms_character_shortcuts` localStorage
key stores this browser/device preference (`false` disables; absent defaults on),
independently of the Connection and Config sheet. Visible help and ordinary
traversal/Ctrl/Cmd shortcuts remain usable. See README for the complete bindings.

The Command Menu exposes existing Actions, Navigation, and the current Sync action
through a searchable palette (Ctrl/Cmd+K or the visible main-view header button).
It opens only outside editable fields and existing overlays, including on Deeper
Statistics, and never over a draft or the no-Connection Settings gate. Unavailable
commands remain visible with reasons. Action availability and Connection lifetime
are rechecked on activation; navigation and sync remain owned by the existing
router and `store.retrySync()`. Opening, searching, and dismissing send no requests.
The non-character binding remains available when character shortcuts are disabled.

## Mock Mode
A runtime demo state in which the app runs entirely on in-memory fixture data (see `mock.ts`) rather than a real spreadsheet. Mock Mode activates automatically for first-time visitors who have no Connection saved — serving as a portfolio showcase. It is suppressed permanently once the user opts out (see Mock Dismissal). All CRUD operations work in Mock Mode but mutations are ephemeral: they live only for the current page session and are discarded on exit or reload.

## Mock Dismissal
The permanent opt-out from Mock Mode. Recorded as a truthy value under the `ms_mock_dismissed` key in localStorage. Once set, Mock Mode never activates again — even if the Connection is later cleared. Set explicitly when the user clicks "Exit" on the Mock Banner, or implicitly on first boot when a Connection is already present (migration path for existing users).

## Local Entry
An Entry that is visible in the app's UI but has not yet been confirmed written to the spreadsheet. Holds a temporary negative integer ID until it syncs and receives a real Entry ID from GAS. Displayed with standard Entry styling, with sync status available through the sync dot. A Local Entry exists because its originating mutation was queued in the Offline Queue rather than successfully sent.

## Background Sync

An interaction finishes when the Offline Queue durably accepts its intent (ephemeral
in Mock Mode), independently of HTTP delivery and financial reconciliation. Failed
admission retains the draft or selection. New saves remain frozen until confirmation.
Confirmed Entries become actionable before balance reads finish.
Home can show estimated ON HAND and Category Budgets by applying accepted
local Entry changes to a confirmed MASTER snapshot. Home marks estimates until
reconciliation and falls back to confirmed figures if inclusion is uncertain.
Summary and Statistics display confirmed sheet values. Unavailable values
stay explicitly unavailable.

Usable destination-scoped snapshots stay visible through background read failures.
The cache contains the confirmed server baseline; queued intent is overlaid during
hydration. Confirmed write acknowledgments remain separate cache metadata until a
new coherent read replaces them, preserving acknowledged rows and deletions on
reload without replaying confirmed writes. Online startup, reconnection, successful delivery, and Sync now resume
the existing queue owner. Delivery runs only while the app is open.

One small floating status dot stays in the viewport's upper-left corner, respecting
device safe areas, with saturated green/blue/red colors, a minimal `shadow-xs`, and
a keyboard/touch-accessible status modal (bits-ui Dialog). Color-coded status text
appears only inside the modal, alongside the full explanation and recovery action.
The modal contains focus, closes with Escape or its close button, and restores focus
to the dot; opening or closing it sends no requests. Background transitions update
its contents without opening/closing it or moving focus. Static green means usable
confirmed data with no unresolved work; blue
shimmer means active delivery or reads (including Config and Stats); static red
means offline or failed waiting work, which takes precedence over blue. Details
distinguish intent saved on this device from confirmation in Sheets and expose
the actual failure. Retry delivers queued work through its existing owner, or
refreshes reads when no delivery remains. Demo/no-Connection status never claims
real-sheet confirmation. Reduced motion makes blue static; usable financial data
and entry rows stay at normal contrast without sync animation.

Routine saved/syncing/refreshing/loading/waiting toasts are absent, including after
five seconds. Actionable errors remain immediate and status transitions do not
dismiss unrelated errors. The fifteen-second transport deadline covers the whole
response and does not prove that a server write was cancelled. Issue #236 explicitly
revises ADR-0018's original delayed-notification/static-header presentation policy;
issue #259 revises its pastel dot and nonmodal status details, preserving sync semantics.


Categories and Config have independent five-minute freshness measured from their
own successful responses, persisted by exact Connection URL. Startup and routine
financial reconciliation reuse fresh metadata; Entry saves do not invalidate it.
Missing/expired metadata is fetched on the next existing refresh trigger, without
polling. Direct Sheet edits are discovered on that refresh after expiry, or through
**Refresh data** in the status details, which bypasses freshness and joins pending
reads. With pending writes it retains that intent through the existing queue owner.
Failures retain confirmed metadata and expose recovery; previously loaded Categories
do not block financial reconciliation. An unloaded Categories map is unavailable,
while a successfully fetched empty map is confirmed. Metadata publication is guarded
by the Connection lifetime, independently of Entry revisions (ADR-0018, issue #245).

## Frontend workflows

The Sync status details dialog uses a centered scale and fade for completed
pointer activation, with its backdrop fading at the same time. Keyboard and
unprovenanced activations are immediate; keyboard input interrupts motion.
Reduced motion replaces scale with an 80 ms fade. A mouse or pen backdrop
press dismisses only after the click completes; cancelled presses do not dismiss.
Bits UI retains modal focus, isolation, and scroll-lock ownership (#272).

Frontend workflow rules are exposed by plain TypeScript createEntryWorkflow and createRedistributionWorkflow, with Svelte rune factories supplying reactive drafts. createConnectionWorkflow owns saved credentials and change notifications through injected storage; createFinancialWorkflow owns the financial lifecycle through an injected environment and exposes subscribe/getSnapshot for external-store consumers; the Svelte store supplies reactive state and browser dependencies. The queue remains the durable delivery owner, and the application creates one active financial owner. The existing Svelte entry points remain:
`createEntryForm` owns Entry drafts and `EntryMutation` construction;
`createRedistributionForm` owns Fund Redistribution draft reset, validity, and
the ordered negative-source/positive-target Incoming pair. The rendering adapters
own DOM focus, amount-input blur feedback, and admission-time dismissal. Focus
uses semantic `data-entry-amount` and `data-app-navigation` hooks. The Tag picker
seeds Outgoing expansion from the initial Tag and clears expansion on a Direction
change without relying on a parent remount. Filtering, `rowIntent`, and bulk
selection retain the existing row eligibility policy. App alone initializes and
disposes the financial lifetime across routes and responsive changes. Settings
validates a Connection before committing it. These are behavior seams for #246,
not a new ViewModel framework; store/queue ownership and ADR-0018 remain unchanged.

## Offline Queue

Queues and cached financial snapshots are destination-scoped under `ms_queue:v2:<JSON URL>` and `ms_cache:v2:<JSON URL>`. Returning to the exact URL restores its own work with original Mutation IDs. Mock Mode uses ephemeral work and never consumes real queues or writes real snapshots. Unknown-origin legacy `ms_queue` bytes are retained in one quarantine, excluded from automatic delivery and display; Settings requires explicit confirmation of their original saved URL before association. Unknown-origin legacy cache is never displayed. The `ms_queue_legacy_owner` recovery journal makes confirmed association resumable after interruption (ADR-0017).
The ordered list of pending mutations (addEntry, addEntries, updateEntry, deleteEntry), persisted in localStorage (`ms_queue`) before delivery so it survives page reloads and ambiguous timeouts. The Offline Queue owns persistence, Mutation ID lifetime, submission, replay coordination, and frozen-new-save enforcement; storage errors are reported instead of acknowledged as durable saves (ADR-0004, issue #220). Drained in order when connectivity is restored — either automatically on the browser `online` event, or manually via a "Sync now" trigger. Coalescing rules apply to confirmed-entry edits/deletes. A failed new Entry save is immutable because its request may already have committed before the browser timed out: its single `add` or self-contained `addBatch` queue item retains the original Mutation ID and payload, and its Local Entries are **frozen** (read-only) until sync (ADR-0013).

## Sheets

### INCOMING/OUTGOING sheet
The single transaction log. One row per Entry. Column layout:
`B=DATE | C=TAG | D=[VLOOKUP] MAIN CATEGORY | E=DESCRIPTION | F=I/O | G=AMOUNT | H=ENTRY ID | I=MUTATION ID`

#### Week Separator
A non-Entry row in INCOMING/OUTGOING that visually divides one week's Entries from the next. Identified solely by a **blank Entry ID (column H)** — that blank is what tells every reader the row is not an Entry. Carries the week-start date in column B and an italic week label in column E; all other columns, including Mutation ID (column I), are blank. Autohide inserts a missing separator for each current or completed week that has Entries; future weeks are not separated. Separators are never removed once placed: deleting the last Entry of a week leaves its separator behind as an empty week heading (see issue #141).

### MASTER sheet
A single summary row. Shows ON HAND plus the Budget for each Category. Entirely formula-driven; GAS only reads it, never writes to it.

### STATS sheet
A formula-driven sheet mirroring MASTER's read-only pattern (ADR-0011): per-Category current-calendar-month net change, a spending-pace table (cumulative outgoing this month vs. a trailing-months baseline), and rolling-window (30d/3mo/12mo) per-category spend totals. Created by `ensureStatsSheet` and read back via the `getStats` GAS action at fixed anchor rows, never `getLastRow()`. GAS never writes to it after creation. Summary and Deeper Statistics render values computed in STATS or MASTER. A per-subcategory-level breakdown in STATS is a fast-follow (#128) — no client-side subcategory computation exists in the frontend to migrate as of #133.

Financial reads share one read-only boundary in
`clasp/src/lib/infrastructure/financialReads.ts`. MASTER requires ON HAND and all
seven Category budgets; STATS requires its Category, rolling-window, and
window/Category blocks plus a contiguous spending-pace table. Only finite numbers
and nonblank numeric strings are valid financial cells. Zero and negative values
remain valid; formula errors, missing required cells, and malformed blocks fail the
read through the existing API error envelope. Blank MASTER spacer/detail cells and
formula-suppressed trailing pace days remain optional. A legacy spreadsheet without
STATS reports statistics unavailable while other reads continue. Failed reads keep
the last confirmed destination-scoped data marked stale; without prior data the
app shows an unavailable state rather than fabricated zero values (#232).

### Categories sheet
The Subcategory-to-Category mapping table. Column B = Subcategory name, Column C = parent Category (merged cell spanning all subcategories of that Category). Adding a subcategory here automatically propagates to VLOOKUP formulas in INCOMING/OUTGOING.

An optional installable `onEdit` trigger (`installCategorySyncTrigger`, under the "Categories" menu — not installed by default or by Connection bootstrap) detects a single-cell rename or delete of a Subcategory name (col B) and, after a Yes/No confirmation naming the affected entry count, bulk-rewrites the matching Outgoing Tags in INCOMING/OUTGOING: to the new name on a rename, or to the bare parent Category on a delete (reusing the #123 bare-Category-tag mechanism, not a new "Uncategorized" bucket). A rename whose new name collides with any existing Subcategory or top-level Category name is blocked before any confirmation. **Detection is limited to single-cell edits to col B** — GAS's `onEdit` event has no `oldValue`/`old value` for whole-row deletes or multi-cell paste, so those fire no propagation at all; this is an accepted limitation, not a bug (see ADR-0010). Reparenting a Subcategory (editing col C) is a no-op — col D's VLOOKUP already re-resolves automatically. If the shared document lock (ADR-0009) can't be acquired in time, the pending propagation is stashed and can be re-run via the "Retry last category sync" menu item.

Category sync decisions and recovery belong to the application module
(`clasp/src/lib/application/categorySync.ts`, ADR-0019). Lock refusal before work
starts reports `deferred`; an exception after work starts reports `interrupted`
and warns that some Tags may already have changed. Both retain the original
old Tag to new Tag mapping in the one pending retry. Retry confirms the remaining
matching Outgoing count, rereads and retags under the shared lock, and clears its
record only after successful completion, including zero remaining matches.
Decline and repeated failure preserve pending work. There is no rollback promise;
hard GAS termination or failure to persist the pending record can prevent recovery.
A deletion without a resolvable parent Category is blocked rather than writing blank
Tags. Sheet coordinates, merged-cell interpretation, and dialogs stay in adapters.

### Config sheet
A 2-column key-value sheet (Column A = key, Column B = value). Holds user-configurable app settings that are spreadsheet-scoped rather than device-scoped. Read by the `getConfig` GAS action and surfaced to the frontend as a flat `Record<string, string>`. Known keys: `currency` (currency symbol, default `₱`), `nickname` (display name, default empty), `week_start` (first day of the week, `"Sunday"` or `"Monday"`, default `"Sunday"`). Constrained-choice keys use Google Sheets dropdown chip validation on the value cell. The frontend falls back to defaults when a key is absent or the sheet doesn't exist (legacy spreadsheets). The maintained template includes this sheet; Connection bootstrap never creates or seeds it.

## Canonical Week-Start Definition

**Week start = the Sunday on or before the Entry's calendar date**, derived purely from the `YYYY-MM-DD` date string's year/month/day components with no host-timezone or browser-timezone dependence.

Both packages implement this identically:

```
// Given dateStr = "YYYY-MM-DD"
const [y, m, d] = dateStr.split("-").map(Number);
const date = new Date(Date.UTC(y, m - 1, d));   // always UTC, never local
date.setUTCDate(date.getUTCDate() - date.getUTCDay()); // rewind to Sunday
return date.toISOString().slice(0, 10);           // "YYYY-MM-DD" of week start
```

- **clasp**: `weekStartOfStr(dateStr)` in `clasp/src/lib/domain/calendar.ts`
- **frontend**: `weekStartOf(dateStr)` in `frontend/src/lib/groupEntries.ts`

Both functions produce identical output for the same input. Tests covering Dec 31 / Jan 1 crossings, all seven weekdays, and a multi-year range live in the corresponding `*.test.ts` files.

**Week label format** — two different formats exist today:

- **Frontend UI week picker**, via `weekLabel` (`frontend/src/lib/groupEntries.ts`), kept in parity with `weekLabelFromStr` (`clasp/src/lib/domain/calendar.ts`) by `frontend/src/lib/parity.test.ts`:
  - Same month: `"Mon D – D, YYYY"` (e.g. `"May 11 – 17, 2025"`)
  - Cross-month: `"Mon D – Mon D, YYYY"` (e.g. `"Apr 27 – May 3, 2025"`)
  - Year is always the year of the Saturday (end of week)
- **Spreadsheet separator rows**, via `spreadsheetWeekLabelFromStr` (`clasp/src/lib/domain/calendar.ts`): uppercase, no year — same month `"MAY 11-17"`, cross-month `"APR 27 - MAY 3"`.

The clasp separator/visibility trigger uses `weekStartOfStr` through the pure planner in `clasp/src/lib/application/visibility.ts`; it has no parallel timezone-dependent week-start calculation. Its spreadsheet-only label comes from `spreadsheetWeekLabelFromStr`, which preserves the uppercase/no-year separator format.

**Note for #87 implementer**: When adding configurable first-day-of-week, update `weekStartOf` (frontend) and `weekStartOfStr` (clasp) in tandem. The separator writer consumes the clasp helper, so it follows that change automatically.
