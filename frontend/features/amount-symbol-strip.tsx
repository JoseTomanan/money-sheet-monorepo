import { useEffect, useRef, useState } from "react";
import { isEditable } from "../lib/keyboard";

const keys = [
  ["+", "Plus"], ["-", "Minus", "−"], ["*", "Multiply", "×"], ["/", "Divide", "÷"],
  ["(", "Open parenthesis"], [")", "Close parenthesis"], ["=", "Equals"],
  [".", "Decimal point"], [",", "Comma"], ["SUM", "SUM"],
] as const;

type AmountKeyboard = { bottom: number; height: number } | null;
const visualKeyboardThreshold = 80;
const layoutKeyboardThreshold = 120;
const dismissalDelay = 250;

function hasTouchPointer() {
  return window.matchMedia("(any-pointer: coarse)").matches;
}

export function useAmountKeyboard(enabled: boolean, focused: boolean) {
  const [keyboard, setKeyboard] = useState<AmountKeyboard>(null);
  const session = useRef<{ measured: boolean } | null>(null);
  const updateViewport = useRef<(() => void) | null>(null);
  useEffect(() => {
    if (!focused) {
      session.current = null;
      setKeyboard(null);
    }
  }, [focused]);

  useEffect(() => {
    const viewport = window.visualViewport;
    if (!enabled || !hasTouchPointer()) {
      session.current = null;
      setKeyboard(null);
      return;
    }
    if (!viewport) return;
    let restingWidth = window.innerWidth;
    let restingHeight = document.documentElement.clientHeight;
    let dismissalTimer: number | undefined;
    const update = () => {
      const { innerWidth } = window;
      // Fixed sheets use the layout viewport. Safari's innerHeight can include
      // browser controls that sit outside it when the keyboard is open.
      const layoutHeight = document.documentElement.clientHeight;
      const { height, offsetTop, scale } = viewport;
      if (!Number.isFinite(height) || height <= 0 || !Number.isFinite(offsetTop)) return;

      window.clearTimeout(dismissalTimer);
      const widthChanged = innerWidth !== restingWidth;
      const visualShrinkage = layoutHeight - height;
      if (scale === 1 && (widthChanged || (!isEditable(document.activeElement) && visualShrinkage <= visualKeyboardThreshold))) {
        restingWidth = innerWidth;
        restingHeight = layoutHeight;
      }
      const editing = session.current;
      if (!editing) return;

      // With resizes-content both viewports shrink. Compare with the layout
      // before editing, but derive placement from the current visual viewport.
      const layoutShrinkage = restingHeight - layoutHeight;
      if (scale === 1 && (visualShrinkage > visualKeyboardThreshold || layoutShrinkage > layoutKeyboardThreshold)) {
        editing.measured = true;
        setKeyboard({ bottom: Math.max(0, visualShrinkage - offsetTop), height });
        return;
      }

      if (scale === 1 && editing.measured) {
        // A full-height sample can arrive mid-animation. Keep the last
        // placement until the restored viewport has had time to settle.
        dismissalTimer = window.setTimeout(() => {
          if (session.current !== editing) return;
          editing.measured = false;
          restingHeight = layoutHeight;
          setKeyboard(null);
        }, dismissalDelay);
        return;
      }

      setKeyboard(null);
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
      updateViewport.current?.();
    }
  }
  return { keyboard: enabled && focused ? keyboard : null, prepareForAmount };
}

type StripProps = {
  insert: (symbol: string) => void;
  total: boolean;
};

function StripKey({ label, children, onPress }: {
  label: string;
  children: string;
  onPress: () => void;
}) {
  const pressed = useRef<number | null>(null);
  return (
    <button type="button" aria-label={label}
      className={children.length > 1 ? "amount-word-key" : undefined}
      onPointerDown={(event) => {
        if (event.button !== 0 || !event.isPrimary) return;
        event.preventDefault();
        pressed.current = event.pointerId;
      }}
      onPointerCancel={() => { pressed.current = null; }}
      onPointerUp={(event) => {
        const press = pressed.current;
        pressed.current = null;
        if (press !== event.pointerId) return;
        const bounds = event.currentTarget.getBoundingClientRect();
        if (event.clientX >= bounds.left && event.clientX <= bounds.right
          && event.clientY >= bounds.top && event.clientY <= bounds.bottom) onPress();
      }}
      onMouseDown={(event) => event.preventDefault()}
      onClick={(event) => { if (event.detail === 0) onPress(); }}
    >
      {children}
    </button>
  );
}

export function AmountSymbolStrip({ insert, total }: StripProps) {
  const symbols = total ? keys.filter(([symbol]) => ["+", "-", "."].includes(symbol)) : keys;
  return (
    <div className="amount-symbol-strip" role="group" aria-label="Amount symbols">
      {symbols.map(([symbol, label, glyph]) => (
        <StripKey key={symbol} label={label} onPress={() => insert(symbol)}>{glyph ?? symbol}</StripKey>
      ))}
    </div>
  );
}
