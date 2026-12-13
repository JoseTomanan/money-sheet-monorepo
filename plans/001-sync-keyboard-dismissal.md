# 001 — Dismiss Sync immediately on Escape

- **Status** DONE
- **Commit** `c9ae80d`
- **Severity** HIGH
- **Category** Purpose and frequency, accessibility
- **Estimated scope** One component and one browser regression

## Problem

In `frontend/components/sync-status.tsx:41`, pointer dismissal waits for both CSS transitions. The existing modality handler runs after Radix's document-level Escape listener when the panel is opened with a pointer.

```tsx
onKeyDownCapture={() => {
  interaction.current = "keyboard";
  if (closing.current) finishClose();
}}
```

## Target

Add `onEscapeKeyDown={() => { interaction.current = "keyboard"; }}` to `Dialog.Content`, leaving Radix to call `changeOpen(false)` and return focus. Keyboard dismissal takes 0 ms. Pointer dismissal keeps `transform` and `opacity` at 200 ms and reduced motion keeps opacity at 80 ms, all using `--ease-out` (`cubic-bezier(0.23, 1, 0.32, 1)`).

## Repo conventions

`frontend/features/redistribution.tsx` sets modality in `onEscapeKeyDown` on its Radix-backed sheet. Sync retains its existing `finishClose` and shell-overlay ownership.

## Steps

1. Set keyboard modality in `Dialog.Content`'s Radix Escape hook. Preserve the existing keyboard capture for other keys and pointer events.
2. Cover pointer-open then Escape in `frontend/e2e/sync-status.spec.ts`. Use `seedConnection` and `interceptGas`. Record whether `data-sync-closing` was added during the key action with a MutationObserver or equivalent, assert that it was absent, and verify focus returns to the Sync trigger.

## Boundaries

Keep Sync actions, controls, status display, pointer animation, and the shell contract intact. Use the existing Radix dependency.

## Verification

Run `npm run typecheck`, `npm test`, `npm run build`, and `npm run test:e2e -- e2e/sync-status.spec.ts e2e/add-entry-motion.spec.ts` from `frontend/`. In Mock Mode, open by click and press Escape both during entrance and after settling. Confirm immediate dismissal and focus return. In the Animations panel at 10% speed, verify pointer-close motion still runs. Emulate reduced motion and confirm opacity-only pointer dismissal.
