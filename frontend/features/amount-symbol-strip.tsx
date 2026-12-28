import { useEffect, useRef, useState } from "react";
import { isEditable } from "../lib/keyboard";

const keys = [
  ["=", "Equals"], ["+", "Plus"], ["-", "Minus", "−"], ["*", "Multiply", "×"], ["/", "Divide", "÷"], [".", "Decimal point"],
  ["(", "Open parenthesis"], [")", "Close parenthesis"], [",", "Comma"], ["SUM", "SUM"],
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
  remainder?: { pressed: boolean; toggle: () => void };
};

function StripKey({ label, children, onPress, toggled }: {
  label?: string;
  children: string;
  onPress: () => void;
  toggled?: boolean;
}) {
  const pressed = useRef<number | null>(null);
  return (
    <button type="button" aria-label={label} aria-pressed={toggled}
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

export function AmountSymbolStrip({ insert, remainder }: StripProps) {
  return (
    <div className="amount-symbol-strip" role="group" aria-label="Amount symbols">
      {keys.map(([symbol, label, glyph]) => (
        <StripKey key={symbol} label={label} onPress={() => insert(symbol)}>{glyph ?? symbol}</StripKey>
      ))}
      {remainder && (
        <StripKey toggled={remainder.pressed} onPress={remainder.toggle}>Remainder</StripKey>
      )}
    </div>
  );
}
