# 005 — Scroll to top immediately on keyboard activation

- **Status** DONE
- **Commit** `c9ae80d`
- **Severity** MEDIUM
- **Category** Purpose and frequency, accessibility
- **Estimated scope** One component and one browser regression

## Problem

`frontend/components/shell.tsx:467` currently uses `onClick={() => {` and chooses smooth scrolling solely from the reduced-motion preference. Native keyboard activation consequently animates in ordinary motion mode.

```tsx
behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
  ? "instant"
  : "smooth",
```

## Target

Accept the click event. Use `behavior: "smooth"` only when `event.detail > 0` and `matchMedia("(prefers-reduced-motion: reduce)").matches` is false. Otherwise use `behavior: "instant"`, with no duration or curve. Pointer scroll keeps native browser timing. Preserve the scroll owner and destination.

## Repo conventions

The Settings trigger in `frontend/components/shell.tsx` and Sync trigger in `frontend/components/sync-status.tsx` already use native click detail to distinguish pointer activation from Enter and Space.

## Steps

1. Update the existing click handler.
2. Extend `frontend/e2e/shell-navigation.spec.ts` to cover keyboard activation in ordinary motion mode. Capture requested scroll behavior so a future smooth path cannot pass by finishing before the assertion.

## Boundaries

Keep pointer behavior, position tracking, route handling, and reduced-motion behavior.

## Verification

Run `npm run typecheck`, `npm test`, `npm run build`, and `npm run test:e2e -- e2e/shell-navigation.spec.ts` from `frontend/`. Compare a real click and Enter in Mock Mode on Home and Entries. Confirm Enter reaches the top immediately and a pointer click uses normal native motion, including an instant jump with reduced motion.
