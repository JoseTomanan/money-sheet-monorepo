import { useEffect, useRef, type RefObject } from "react";

// Retain modal focus until the panel and backdrop have both finished exiting.
export function useAnimatedDismissal(
  close: () => void,
  panel: RefObject<HTMLElement | null>,
  overlay: RefObject<HTMLElement | null>,
) {
  const pending = useRef<Promise<unknown> | null>(null);
  useEffect(() => () => { pending.current = null; }, []);

  function finishClose() {
    pending.current = null;
    close();
  }

  function dismiss(animate: boolean, startExit: (panel: HTMLElement, overlay: HTMLElement) => void) {
    const content = panel.current;
    const backdrop = overlay.current;
    if (!animate || !content || !backdrop) {
      finishClose();
      return;
    }
    if (pending.current) return;
    content.style.pointerEvents = "none";
    startExit(content, backdrop);
    const animations = [...content.getAnimations(), ...backdrop.getAnimations()];
    const finished = Promise.allSettled(animations.map((animation) => animation.finished));
    pending.current = finished;
    void finished.then(() => {
      if (pending.current === finished) finishClose();
    });
  }

  return { dismiss, finishClose, closing: pending };
}
