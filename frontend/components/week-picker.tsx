"use client";

import { useCallback, useRef, useState } from "react";
import * as Popover from "@radix-ui/react-popover";
import { ChevronDown, ChevronLeft, ChevronRight, Ellipsis } from "lucide-react";
import { Icon } from "./ui/icon";
import { weekLabel } from "../lib/groupEntries";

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
  const [advanced, setAdvanced] = useState(false);
  const selectedWeek = useRef<HTMLButtonElement>(null);
  const observeHistory = useCallback((history: HTMLDivElement | null) => {
    if (!history) return;
    // Radix can shrink the history after opening to keep the popover in view.
    const observer = new ResizeObserver(() => {
      const option = selectedWeek.current;
      if (option && option === document.activeElement && history.contains(option)) {
        option.scrollIntoView({ block: "nearest", inline: "nearest" });
      }
    });
    observer.observe(history);
    return () => observer.disconnect();
  }, []);

  function changeOpen(nextOpen: boolean) {
    setAdvanced(false);
    setOpen(nextOpen);
  }

  const option = (key: string) => (
    <Popover.Close key={key} asChild>
      <button
        type="button"
        ref={key === week ? selectedWeek : undefined}
        data-week-key={key}
        aria-current={key === week ? "true" : undefined}
        onClick={() => onSelect(key)}
      >
        {weekLabel(key)}
      </button>
    </Popover.Close>
  );

  return (
    <Popover.Root open={open} onOpenChange={changeOpen}>
      <Popover.Trigger asChild>
        <button
          type="button"
          data-week-trigger
          aria-label={week ? `Choose week, ${weekLabel(week)}` : "Choose week"}
        >
          <span>{week ? weekLabel(week) : "Choose week"}</span>
          <Icon glyph={ChevronDown} size="inline" />
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          className="week-options"
          aria-label="Available weeks"
          sideOffset={6}
          collisionPadding={8}
          onOpenAutoFocus={(event) => {
            if (!selectedWeek.current) return;
            event.preventDefault();
            selectedWeek.current.focus();
          }}
        >
          <div className="week-options-heading">
            <span data-this-week-heading>This week</span>
          </div>
          {option(currentWeek)}
          {pastWeeks.length > 0 && (
            <>
              <div className="week-options-divider" />
              <div className="week-options-history" ref={observeHistory}>
                {pastWeeks.map(option)}
              </div>
            </>
          )}
          <button
            type="button"
            className="week-options-more"
            aria-label="More week options"
            aria-expanded={advanced}
            aria-controls={advanced ? "entries-other-weeks" : undefined}
            onClick={() => setAdvanced((current) => !current)}
          >
            <Icon glyph={Ellipsis} />
          </button>
          {advanced && (
            <div
              id="entries-other-weeks"
              className="week-options-advanced"
            >
              <button type="button" aria-label="Previous week" onClick={() => onShift(-7)}>
                <Icon glyph={ChevronLeft} />
              </button>
              <input
                type="date"
                aria-label="Week"
                value={week}
                onChange={(event) => event.target.value && onSelect(event.target.value)}
              />
              <button type="button" aria-label="Next week" onClick={() => onShift(7)}>
                <Icon glyph={ChevronRight} />
              </button>
            </div>
          )}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
