# 004 — Stop Add Entry swipe settling when closing

- **Status** DONE
- **Commit** `c9ae80d`
- **Severity** MEDIUM
- **Category** Interruptibility
- **Estimated scope** One component and one browser regression

## Problem

In `frontend/features/transactions.tsx:94`, pointer dismissal calls `stopOpening()` and applies a close transition, while `frontend/lib/addEntrySwipe.ts:20` writes `transition = 'none'` during an in-flight swipe settle. A quick Cancel during swipe recovery leaves competing writers on the same transform and backdrop opacity.

```tsx
if (closing.current !== null) return;
stopOpening();
sheet.current.style.pointerEvents = "none";
```

## Target

Call `swipe.current?.stop()` after `stopOpening()` and before writing the exit styles. The existing `stop()` cancels the gesture frame and clears the drag while preserving painted styles. Retain existing exit tokens and endpoints: transform to `translateY(100%)` and backdrop opacity to `0` over 250 ms, or opacity-only over 80 ms with reduced motion. Both use `cubic-bezier(.23,1,.32,1)`.

## Repo conventions

Use the existing swipe controller in `frontend/lib/addEntrySwipe.ts`; `reset()` is for restoring resting styles, while `stop()` leaves the current painted position available for the CSS transition.

## Steps

1. Stop the swipe controller at the start of Add Entry's pointer exit.
2. In `frontend/e2e/add-entry-motion.spec.ts`, start a short sheet pull, release to recover, trigger pointer Cancel before recovery finishes, and assert that the exit stays in control and closes with focus returned. Use existing gesture helpers or dispatch a pointer-origin click within the same bounded interaction when Playwright stability checks would wait out the effect.

## Boundaries

Preserve swipe thresholds, all dismissal outcomes, keyboard behavior, and Edit Entry. Do not introduce a dependency.

## Verification

Run `npm run typecheck`, `npm test`, `npm run build`, and `npm run test:e2e -- e2e/add-entry-motion.spec.ts` from `frontend/`. Watch the Cancel action during a short drag release at 10% DevTools speed. The sheet should continue down smoothly from its painted position. Repeat with reduced motion to verify the exit is opacity-only.
