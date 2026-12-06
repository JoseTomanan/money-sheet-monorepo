"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronDown, ChevronLeft, ChevronRight, Ellipsis } from "lucide-react";
import { weekLabel } from "../../frontend/src/lib/groupEntries";

export function WeekPicker({
  week,
  currentWeek,
  pastWeeks,
  open,
  setOpen,
  onSelect,
  onShift,
}: {
  week: string;
  currentWeek: string;
  pastWeeks: string[];
  open: boolean;
  setOpen: (open: boolean) => void;
  onSelect: (week: string) => void;
  onShift: (days: number) => void;
}) {
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [advanced, setAdvanced] = useState(false);

  function close(restoreFocus: boolean) {
    setAdvanced(false);
    setOpen(false);
    if (restoreFocus) trigger.current?.focus({ preventScroll: true });
  }

  useLayoutEffect(() => {
    if (!open || !trigger.current || !panel.current) return;
    const anchor = trigger.current;
    const content = panel.current;
    const reposition = () => {
      const rect = anchor.getBoundingClientRect();
      const width = content.offsetWidth;
      const left = rect.left + (rect.width - width) / 2;
      content.style.left = `${Math.max(0, Math.min(left, innerWidth - width))}px`;
      const above = rect.top - content.offsetHeight - 6;
      content.style.top = `${rect.bottom + content.offsetHeight + 6 > innerHeight && above >= 8 ? above : rect.bottom + 6}px`;
    };
    reposition();
    window.addEventListener("resize", reposition);
    window.addEventListener("scroll", reposition, { capture: true, passive: true });
    return () => {
      window.removeEventListener("resize", reposition);
      window.removeEventListener("scroll", reposition, true);
    };
  }, [open, advanced, pastWeeks.length, week]);

  useEffect(() => {
    if (!open) return;
    const dismissOutside = (event: Event) => {
      const target = event.target;
      if (target instanceof Node && (trigger.current?.contains(target) || panel.current?.contains(target))) return;
      setAdvanced(false);
      setOpen(false);
    };
    document.addEventListener("pointerdown", dismissOutside);
    document.addEventListener("focusin", dismissOutside);
    return () => {
      document.removeEventListener("pointerdown", dismissOutside);
      document.removeEventListener("focusin", dismissOutside);
    };
  }, [open, setOpen]);

  const option = (key: string) => (
    <button
      key={key}
      type="button"
      data-week-key={key}
      aria-current={key === week ? "true" : undefined}
      onClick={() => {
        onSelect(key);
        close(true);
      }}
    >
      {weekLabel(key)}
    </button>
  );
  return (
    <>
      <button
        ref={trigger}
        type="button"
        data-week-trigger
        aria-label={week ? `Choose week, ${weekLabel(week)}` : "Choose week"}
        aria-expanded={open}
        aria-controls={open ? "entries-week-options" : undefined}
        onClick={() => {
          if (open) close(true);
          else {
            setAdvanced(false);
            setOpen(true);
          }
        }}
        onKeyDown={(event) => {
          if (open && event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            close(true);
          }
          if (open && event.key === "Tab" && !event.shiftKey) {
            event.preventDefault();
            panel.current?.querySelector<HTMLElement>("[data-week-key]")?.focus();
          }
        }}
      >
        {week ? weekLabel(week) : "Choose week"}
        <ChevronDown size={12} strokeWidth={2.5} aria-hidden="true" />
      </button>
      {open &&
        createPortal(
          <div
            id="entries-week-options"
            className="week-options"
            aria-label="Available weeks"
            role="group"
            ref={panel}
            onKeyDown={(event) => {
              if (event.key !== "Escape") return;
              event.preventDefault();
              event.stopPropagation();
              close(true);
            }}
          >
            <div className="week-options-heading">
              <span data-this-week-heading>This week</span>
            </div>
            {option(currentWeek)}
            {pastWeeks.length > 0 && (
              <>
                <div className="week-options-divider" />
                <div className="week-options-history">{pastWeeks.map(option)}</div>
              </>
            )}
            <button
              type="button"
              className="week-options-more"
              aria-label="More week options"
              aria-expanded={advanced}
              aria-controls={advanced ? "entries-other-weeks" : undefined}
              onClick={() => setAdvanced(!advanced)}
            >
              <Ellipsis size={14} aria-hidden="true" />
            </button>
            {advanced && (
              <div id="entries-other-weeks" className="week-options-advanced">
                <button type="button" aria-label="Previous week" onClick={() => onShift(-7)}>
                  <ChevronLeft size={16} aria-hidden="true" />
                </button>
                <input
                  type="date"
                  aria-label="Week"
                  value={week}
                  onChange={(event) => event.target.value && onSelect(event.target.value)}
                />
                <button type="button" aria-label="Next week" onClick={() => onShift(7)}>
                  <ChevronRight size={16} aria-hidden="true" />
                </button>
              </div>
            )}
          </div>,
          document.body,
        )}
    </>
  );
}
