# 002 — Align Settings and bulk Delete sheet timing

- **Status** DONE
- **Commit** `c9ae80d`
- **Severity** MEDIUM
- **Category** Easing, duration, and cohesion
- **Estimated scope** Two CSS files

## Problem

`frontend/components/settings.css:509` and `frontend/features/bulk-selection.css:230` give their pointer sheet and backdrop different exit durations. Both use literal entrance and exit curves, diverging from the app's existing Sheet.

```css
animation: settings-slide-in 280ms cubic-bezier(.2, .7, .2, 1) both;
animation: settings-slide-out 280ms ease both;
animation: settings-fade-in 280ms cubic-bezier(.2, .7, .2, 1) both;
animation: settings-fade-out 220ms ease both;
```

```css
animation: bulk-confirm-fade-in 280ms cubic-bezier(.2, .7, .2, 1) both;
animation: bulk-confirm-fade-out 220ms ease both;
animation: bulk-confirm-slide-in 280ms cubic-bezier(.2, .7, .2, 1) both;
animation: bulk-confirm-slide-out 280ms ease both;
```

## Target

In both files, set the four ordinary-motion declarations per surface to `animation: <existing-name> 250ms var(--ease-out) both`. The existing token is `cubic-bezier(0.23, 1, 0.32, 1)`. Keep the 80 ms reduced-motion opacity fades, bottom-edge transform, existing Radix Presence keyframes, and the pointer-only selectors introduced by the removal pass.

## Repo conventions

`frontend/components/ui/sheet.css` uses a synchronized 250 ms Sheet enter/exit and 80 ms opacity-only reduced motion. Radix currently uses the named exit keyframes here to retain the surfaces during pointer dismissal.

## Steps

1. Update the four ordinary-motion Settings declarations in `frontend/components/settings.css`.
2. Make the identical timing and token change in `frontend/features/bulk-selection.css`.

## Boundaries

Limit edits to timing and easing. Keep Radix Presence, keyframe identifiers and endpoints, keyboard and reduced-motion behavior, and pointer event rules.

## Verification

Run `npm run typecheck`, `npm test`, `npm run build`, and `npm run test:e2e -- e2e/shortcuts.spec.ts e2e/entries.spec.ts` from `frontend/`. On 390 px and desktop widths, open and dismiss both sheets with the pointer. In DevTools at 10% animation speed, confirm backdrop and sheet finish together. Emulate reduced motion and confirm both fade in place. Verify Escape still dismisses immediately.
