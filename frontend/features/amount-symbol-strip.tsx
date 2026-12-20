import { useEffect, useRef, useState } from "react";

const keys = [
  ["=", "Equals"], ["+", "Plus"], ["-", "Minus"], ["/", "Divide"], ["*", "Multiply"],
  [".", "Decimal point"], [",", "Comma"], ["(", "Open parenthesis"], [")", "Close parenthesis"], ["SUM", "SUM"],
] as const;

export function useAmountKeyboard(enabled: boolean) {
  const [keyboard, setKeyboard] = useState<{ bottom: number; height: number } | null>(null);
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!enabled || !viewport || !window.matchMedia("(any-pointer: coarse)").matches) {
      setKeyboard(null);
      return;
    }
    const update = () => {
      const shrinkage = window.innerHeight - viewport.height;
      setKeyboard(viewport.scale === 1 && shrinkage > 80
        ? { bottom: Math.max(0, shrinkage - viewport.offsetTop), height: viewport.height }
        : null);
    };
    update();
    viewport.addEventListener("resize", update);
    viewport.addEventListener("scroll", update);
    window.addEventListener("resize", update);
    return () => {
      viewport.removeEventListener("resize", update);
      viewport.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [enabled]);
  return enabled ? keyboard : null;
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
