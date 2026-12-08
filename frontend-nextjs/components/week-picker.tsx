"use client";

import { useState } from "react";
import * as Popover from "@radix-ui/react-popover";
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
  const [advanced, setAdvanced] = useState(false);

  function changeOpen(nextOpen: boolean) {
    setAdvanced(false);
    setOpen(nextOpen);
  }

  const option = (key: string) => (
    <Popover.Close key={key} asChild>
      <button
        type="button"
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
          {week ? weekLabel(week) : "Choose week"}
          <ChevronDown size={12} strokeWidth={2.5} aria-hidden="true" />
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          className="week-options"
          aria-label="Available weeks"
          sideOffset={6}
          collisionPadding={8}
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
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
