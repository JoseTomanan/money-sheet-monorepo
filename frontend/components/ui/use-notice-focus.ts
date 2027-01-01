"use client";

import { useCallback, useRef, type FocusEvent } from "react";

// A retry or dismissal can remove its own controls before the next Tab.
export function useNoticeFocus() {
  const previous = useRef<HTMLElement | null>(null);
  const ref = useCallback((notice: HTMLElement | null) => {
    if (!notice) return;
    return () => {
      if (!notice.contains(document.activeElement)) return;
      const target = previous.current;
      if (target?.isConnected && !target.matches(":disabled")) target.focus();
      else document.querySelector<HTMLElement>('nav a[aria-current="page"]')?.focus();
    };
  }, []);

  function onFocus(event: FocusEvent<HTMLElement>) {
    const from = event.relatedTarget;
    if (from instanceof HTMLElement && !event.currentTarget.contains(from)) {
      previous.current = from;
    }
  }
  return { ref, onFocus };
}
