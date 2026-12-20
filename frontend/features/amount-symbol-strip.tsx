import { useEffect, useRef, useState } from "react";
import { isEditable } from "../lib/keyboard";

const keys = [
  ["=", "Equals"], ["+", "Plus"], ["-", "Minus"], ["/", "Divide"], ["*", "Multiply"],
  [".", "Decimal point"], [",", "Comma"], ["(", "Open parenthesis"], [")", "Close parenthesis"], ["SUM", "SUM"],
] as const;

type AmountKeyboard = { bottom: number; height: number } | "unmeasured" | null;
const visualKeyboardThreshold = 80;
const layoutKeyboardThreshold = 120;
const inlineFallbackDelay = 350;
const dismissalDelay = 250;

function hasTouchPointer() {
  return window.matchMedia("(any-pointer: coarse)").matches;
}

export function useAmountKeyboard(enabled: boolean, focused: boolean) {
  const [keyboard, setKeyboard] = useState<AmountKeyboard | "pending">(null);
  const session = useRef<{ measured: boolean } | null>(null);
  const updateViewport = useRef<(() => void) | null>(null);
  useEffect(() => {
    if (!focused) {
      session.current = null;
      setKeyboard(null);
    }
  }, [focused]);

  useEffect(() => {
    if (!enabled || !focused || keyboard !== "pending") return;
    // Give the opening keyboard time to report its geometry before showing inline keys.
    const timer = window.setTimeout(() => {
      setKeyboard((current) => current === "pending" ? "unmeasured" : current);
    }, inlineFallbackDelay);
    return () => window.clearTimeout(timer);
  }, [enabled, focused, keyboard]);

  useEffect(() => {
    const viewport = window.visualViewport;
    if (!enabled || !hasTouchPointer()) {
      session.current = null;
      setKeyboard(null);
      return;
    }
    if (!viewport) return;
    let restingWidth = window.innerWidth;
    let restingHeight = window.innerHeight;
    let dismissalTimer: number | undefined;
    const update = () => {
      const { innerWidth, innerHeight } = window;
      const { height, offsetTop, scale } = viewport;
      if (!Number.isFinite(height) || height <= 0 || !Number.isFinite(offsetTop)) return;

      window.clearTimeout(dismissalTimer);
      const widthChanged = innerWidth !== restingWidth;
      const visualShrinkage = innerHeight - height;
      if (scale === 1 && (widthChanged || (!isEditable(document.activeElement) && visualShrinkage <= visualKeyboardThreshold))) {
        restingWidth = innerWidth;
        restingHeight = innerHeight;
      }
      const editing = session.current;
      if (!editing) return;
      if (widthChanged) editing.measured = false;

      // With resizes-content both viewports shrink. Compare with the layout
      // before editing, but derive placement from the current visual viewport.
      const layoutShrinkage = restingHeight - innerHeight;
      if (scale === 1 && !widthChanged && (visualShrinkage > visualKeyboardThreshold || layoutShrinkage > layoutKeyboardThreshold)) {
        editing.measured = true;
        setKeyboard({ bottom: Math.max(0, visualShrinkage - offsetTop), height });
        return;
      }

      if (scale === 1 && !widthChanged && editing.measured && offsetTop <= 1
        && Math.abs(layoutShrinkage) <= visualKeyboardThreshold) {
        // A full-height sample can arrive mid-animation. Keep the last
        // placement until the restored viewport has had time to settle.
        dismissalTimer = window.setTimeout(() => {
          if (session.current !== editing) return;
          session.current = null;
          setKeyboard(null);
        }, dismissalDelay);
        return;
      }

      setKeyboard((current) => current === "unmeasured" ? current : "pending");
    };
    updateViewport.current = update;
    update();
    viewport.addEventListener("resize", update);
    viewport.addEventListener("scroll", update);
    window.addEventListener("resize", update);
    return () => {
      updateViewport.current = null;
      window.clearTimeout(dismissalTimer);
      viewport.removeEventListener("resize", update);
      viewport.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [enabled]);
  function prepareForAmount() {
    if (enabled && hasTouchPointer() && !session.current) {
      session.current = { measured: false };
      setKeyboard("pending");
      updateViewport.current?.();
    }
  }
  return { keyboard: enabled && focused && keyboard !== "pending" ? keyboard : null, prepareForAmount };
}

export function AmountSymbolStrip({ active, insert }: { active: boolean; insert: (symbol: string) => void }) {
  const pressed = useRef<{ pointerId: number; symbol: string } | null>(null);
  return (
    <div className="amount-symbol-strip" data-active={active} role="group" aria-label="Amount symbols">
      {keys.map(([symbol, label]) => (
        <button type="button" key={symbol} aria-label={label}
          onPointerDown={(event) => {
            if (event.button !== 0 || !event.isPrimary) return;
            event.preventDefault();
            pressed.current = { pointerId: event.pointerId, symbol };
          }}
          onPointerCancel={() => { pressed.current = null; }}
          onPointerUp={(event) => {
            const press = pressed.current;
            pressed.current = null;
            if (press?.pointerId !== event.pointerId || press.symbol !== symbol) return;
            const bounds = event.currentTarget.getBoundingClientRect();
            if (event.clientX >= bounds.left && event.clientX <= bounds.right
              && event.clientY >= bounds.top && event.clientY <= bounds.bottom) insert(symbol);
          }}
          onMouseDown={(event) => event.preventDefault()}
          onClick={(event) => { if (event.detail === 0) insert(symbol); }}
        >
          {symbol}
        </button>
      ))}
    </div>
  );
}
