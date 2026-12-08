# Money Sheet design

## Production frontend

- Match the surface, typography, and interaction patterns in the view you are editing. Reuse the semantic Tailwind tokens and shared styles in [globals.css](frontend/app/globals.css), including the shell widths, light and dark colors, and monospaced amounts.
- Build on the existing [shell](frontend/components/shell.tsx) for navigation, Settings, theme, and overlay placement. Reuse [EntryRow](frontend/components/entry-row.tsx), the [week picker](frontend/components/week-picker.tsx), and [Sync status](frontend/components/sync-status.tsx) on surfaces that share those interactions.
- Follow the Radix Dialog patterns used by [Entry forms](frontend/features/transactions.tsx) and [Fund Redistribution](frontend/features/redistribution.tsx). Preserve keyboard focus, focus return, touch targets, reduced motion, and clearance around fixed controls.
- Check affected views in light and dark at mobile and desktop widths. Use [shell navigation](frontend/e2e/shell-navigation.spec.ts), [shortcuts](frontend/e2e/shortcuts.spec.ts), and [Add Entry motion](frontend/e2e/add-entry-motion.spec.ts) as examples. The [contributor guide](frontend/README.md) covers static export checks and side-by-side Mock Mode comparisons.

- Use Lucide React through the shared `Icon` component. Use 12 px for inline indicators and chevrons, 16 px for standard controls, and 20 px for the dock and floating actions. Icons use a stroke width of 2. Keep accessible names on the buttons or links. [Icon](frontend/components/ui/icon.tsx)
- Style the Entries Week Picker with the existing popover tokens. Radix anchors it to the trigger, keeps it within the viewport, and handles focus and dismissal. [Week Picker](frontend/components/week-picker.tsx)
- Compose bottom sheets with the local Radix-backed shadcn/ui Sheet. Fund Redistribution slides from the bottom on pointer or touch activation and fades the backdrop. Reduced motion fades both surfaces. Keyboard actions are immediate, and the shell restores focus after dismissal. [Sheet](frontend/components/ui/sheet.tsx)

## Legacy Svelte reference

The following conventions apply to the legacy app in `legacy/frontend/`.

### Color and surfaces

Use semantic Tailwind utilities mapped by `@theme inline` in `app.css`. The same utilities follow the Light, Dark, and System preferences. The two dark activation paths, System dark and explicit `.theme-dark`, share the `--dark-*` token values. Category colors that are resolved in Svelte follow `darkMode.current`. Browser chrome colors have corresponding startup definitions in [index.html](legacy/frontend/index.html) and are updated by the [theme preference store](legacy/frontend/src/lib/darkMode.svelte.ts).

| Role | Current pattern |
| --- | --- |
| App and content surfaces | The body uses `--app-bg` with a subtle grain in light mode. Content uses `bg-background`, `bg-card`, or `bg-muted` with `text-foreground`, `text-card-foreground`, or `text-muted-foreground` as appropriate. Use `border-border` for neutral dividers. |
| Elevated surfaces | `bg-sheet`, `bg-dock`, and `bg-popover` follow their own roles. Use the existing card, sheet, dock, and FAB shadow tokens. The `card-hero` utility supplies the gradient and inset highlight for the ON HAND card and Settings gate. |
| Accent | The accent is teal in light mode and muted mint in dark mode. Use `text-accent` for accent text and `bg-accent-fill text-accent-foreground` for filled actions. Accent outlines are the common keyboard focus treatment. |
| Financial and destructive states | `text-positive` marks explicitly positive amounts or movement. `text-destructive` marks negative amounts and destructive actions where called for. Destructive fills and tints have their own tokens. Keep signs, labels, or accessible names with these states. |
| Sync | The sync dot provides the shared sync indicator for optimistic entries. `--sync-ready`, `--sync-busy`, and `--sync-waiting` supply the sync dot colors. [SyncStatus](legacy/frontend/src/components/ui/SyncStatus.svelte) also exposes the state in text. |

Category identity has its own palette. Reuse `resolveCategoryStyle()` for label, marker, and tint colors in both themes. Unknown Categories use muted tokens. Outgoing row stripes, Incoming description bands, picker options, and budget markers use this palette alongside their text. [Category palette](legacy/frontend/src/lib/theme.ts)

### Typography and shape

| Role | Current pattern |
| --- | --- |
| Body, fields, and controls | System UI through `font-sans`. |
| Page titles and secondary labels | The same system family through `font-display`, with size, weight, and tracking establishing hierarchy. `PageHeader` owns page title styling. `label-secondary` supplies 13 px sentence-case text for section headings, field labels, and supporting context. |
| Displayed currency | Shared monospaced stack with tabular numerals and right alignment where amounts are compared. Use `Money` for configured currency and amount emphasis; ON HAND is semibold. |
| Amount inputs and aligned dates | Use `font-mono`, with `tabular-nums` where appropriate. The shared stack prefers `ui-monospace`, then bundled Roboto Mono, then generic monospace. |
| Corners | `--radius-sm`, `--radius-md`, `--radius-lg`, and `--radius-xl` are 8, 14, 18, and 22 px. The standard `card` uses `lg`, `field-card` uses `md`, and badges use `--radius-pill`. The shared Sheet defines its own larger top corners. |

### Layout and controls

- Match the centered `--app-max-width` shell. Its cap is 480 px by default, then 720, 960, and 1120 px at viewport widths of 768, 1024, and 1280 px. Main views generally stack through tablet widths and switch composition at `lg` (1024 px). Main page gutters commonly use `px-4` and `lg:px-6`. [App shell](legacy/frontend/src/App.svelte) · [Home](legacy/frontend/src/routes/HomeScreen.svelte) · [Entries](legacy/frontend/src/routes/EntriesView.svelte) · [Summary](legacy/frontend/src/routes/SummaryView.svelte)
- The mobile dock is a floating navigation pill with a monochrome highlight around the active destination. A circular Add button floats above its right edge and opens Add Entry on tap or an upward pull. Add and Scroll to top share the same 44 px circular control and sit in one row when both are visible. During bulk selection, the selection bar above the dock holds Cancel and Delete. Desktop uses a fixed tab bar and a separate floating Add button. Keep fixed controls clear of safe-area insets and preserve room for the last scrollable item and actionable toasts. [TabBar](legacy/frontend/src/components/ui/TabBar.svelte) · [FloatingButton](legacy/frontend/src/components/ui/FloatingButton.svelte) · [App shell](legacy/frontend/src/App.svelte)
- Shared navigation and sheet controls commonly use `min-h-11` or `size-11` for 44 px touch targets, with denser desktop variants at `lg`. Preserve visible keyboard focus, accessible names on icon-only controls, and focus return when a sheet or dialog closes. [PageHeader](legacy/frontend/src/components/ui/PageHeader.svelte) · [Keyboard checks](legacy/frontend/e2e/keyboard.spec.ts)
- Reuse `press-feedback` with the existing press handler for controls that use pointer feedback. It scales enabled pressed controls and switches to opacity under reduced motion. Sheets and selection controls already have reduced-motion treatments. The mobile dock and Entries filters use opaque backgrounds with reduced transparency. [Global styles](legacy/frontend/src/app.css) · [Press handler](legacy/frontend/src/lib/pressFeedback.ts) · [Theme checks](legacy/frontend/e2e/theme.spec.ts)

### Shared components

Prefer the repository-owned shadcn-svelte primitives and their Bits UI behavior where a matching primitive exists. Feature components compose these primitives with Money Sheet styling and behavior. [ADR-0007](docs/adr/0007-prefer-shadcn-over-bespoke-components.md)

| Use case | Reuse |
| --- | --- |
| Main-view headings and common controls | [PageHeader](legacy/frontend/src/components/ui/PageHeader.svelte) provides context, title, metadata, and action slots alongside sync, commands, keyboard help, and settings. [SectionHeader](legacy/frontend/src/components/ui/SectionHeader.svelte) provides compact section labels with optional trailing content. |
| Bottom drawers | [Sheet](legacy/frontend/src/lib/components/ui/sheet/sheet.svelte) supplies a Bits UI Dialog shell, overlay, bottom alignment, and motion hooks. Entry, Settings, and Fund Redistribution compose it. |
| Entry content and money | [EntryRow](legacy/frontend/src/components/entry/EntryRow.svelte) shares the date, marker, description, and amount across Home and Entries. The caller supplies the row wrapper and interaction. [Money](legacy/frontend/src/components/ui/Money.svelte) renders currency values. |
| Badges and Tag selection | [Badge](legacy/frontend/src/lib/components/ui/badge/badge.svelte) supplies the pill shape. [TagPill](legacy/frontend/src/components/category/TagPill.svelte) is available for standalone Tags with Category styling. [CategoryTagPicker](legacy/frontend/src/components/category/CategoryTagPicker.svelte) provides the shared Category and Subcategory choices. |
| Week selection | [WeekPicker](legacy/frontend/src/lib/components/ui/week-picker/WeekPicker.svelte) supplies the Entries week trigger and picker. |
| Notifications and sync | [Toast](legacy/frontend/src/lib/components/ui/toast/toast.svelte) renders transient notifications and follow-up actions. [App](legacy/frontend/src/App.svelte) places it above the fixed controls. [SyncStatus](legacy/frontend/src/components/ui/SyncStatus.svelte) provides persistent sync access and details. |

### Tailwind conventions

- Compose Tailwind v4 utilities in Svelte markup. Reuse `card`, `card-hero`, `field-card`, and `label-secondary` where their roles fit. `app.css` also defines `btn-pill` for pill-shaped controls. Add local spacing at the call site. The current `card-hero` supplies gradient and shadow, with the caller setting the radius.
- Keep shared tokens, fonts, global resets, keyframes, and `@utility` definitions in `app.css`. ADR-0006 calls for extracting near-identical combinations of at least three classes used at least three times into shared `@utility` blocks. Keep scoped CSS for its documented exceptions, such as a selector tightly coupled to component state.
- Use `group-*` and `peer-*` for related hover, focus, or active states. Name groups when they nest. Use Svelte bindings for application state and the primitive's `data-*` hooks for its lifecycle states.
- Reserve inline styles for runtime values such as Category colors, gesture transforms, chart geometry, and `Money` props. Use static Tailwind classes, including arbitrary values and token references, for fixed values. Use `cn()` where a shared primitive merges defaults with caller classes. [ADR-0006](docs/adr/0006-tailwind-css-usage-rules.md) · [Class helper](legacy/frontend/src/lib/utils.ts)

### Design choices needing your input

- **Primary actions across sheets.** Entry uses Save and Fund Redistribution uses Redistribute as accent text actions in their sheet headers. Settings uses a filled Save button for connection settings. Should action styling continue to depend on the surface, or should sheet forms share a primary action style? [Entry](legacy/frontend/src/components/entry/EntrySheet.svelte) · [Fund Redistribution](legacy/frontend/src/components/category/RedistributeSheet.svelte) · [Settings](legacy/frontend/src/components/settings/Settings.svelte)
- **How prominently Categories should appear.** Home budget chips use pastel fills in light mode and low-opacity tints in dark mode. Entry rows use stripes for Outgoing and tinted description bands for Incoming. Should Category color have a different visual weight in budgets and individual Entries, or should those treatments be closer? [Home](legacy/frontend/src/routes/HomeScreen.svelte) · [EntryRow](legacy/frontend/src/components/entry/EntryRow.svelte) · [EntryDescBand](legacy/frontend/src/components/entry/EntryDescBand.svelte)

### Verify UI changes

Review the affected view in light and dark at mobile and desktop widths. For shared controls, check keyboard focus and dismissal, touch targets, and reduced motion or transparency where applicable. The frontend Mock Mode browser suite covers these patterns. [Theme checks](legacy/frontend/e2e/theme.spec.ts) · [Responsive checks](legacy/frontend/e2e/responsive.spec.ts) · [Mobile dock checks](legacy/frontend/e2e/mobile-dock.spec.ts) · [Sheet motion checks](legacy/frontend/e2e/sheet-motion.spec.ts)
