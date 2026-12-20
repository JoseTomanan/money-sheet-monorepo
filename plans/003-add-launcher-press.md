# 003 — Refine the desktop Add press

- **Status** DONE
- **Commit** `c9ae80d`
- **Severity** LOW
- **Category** Physicality and cohesion
- **Estimated scope** One CSS rule set

## Problem

The desktop Add launcher moves 6% when pressed and uses the default transition curve in `frontend/components/launcher.css:360`.

```css
.add-launcher { transition: transform 150ms; }
.add-launcher[data-pressed]:enabled { transform: scale(.94); opacity: 1; }
```

## Target

Use `transition: transform 150ms var(--ease-out)` and `transform: scale(.97)`. Keep the existing pointer gating and opacity rules. `--ease-out` resolves to `cubic-bezier(0.23, 1, 0.32, 1)`.

## Repo conventions

`frontend/features/split-entry.module.css` already uses `var(--ease-out)` for its press transform. The launcher limits its transform to a desktop, fine pointer, and no reduced-motion preference.

## Steps

1. Update the transform transition and scale in the existing desktop pointer media query.
2. Leave the reduced-motion opacity feedback and all other launcher styles as they are.

## Boundaries

Keep keyboard activation, hover, touch feedback, and the launcher drag gesture behavior intact.

## Verification

Run `npm run typecheck`, `npm test`, `npm run build`, and `npm run test:e2e -- e2e/shell-navigation.spec.ts e2e/add-entry-motion.spec.ts` from `frontend/`. At 1280 px, hold and release the primary pointer and inspect the transform at 10% speed. Confirm it approaches `.97`, releases from its current state, and does not scale on hover, keyboard activation, or reduced motion.
