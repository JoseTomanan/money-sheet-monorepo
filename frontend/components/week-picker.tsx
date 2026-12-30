"use client";

import { prefetchOnIntent } from "../lib/prefetch";
import { lazy, Suspense, useState, type ComponentProps } from "react";
import { ChevronDown } from "lucide-react";
import { Icon } from "./ui/icon";
import { weekLabel } from "../lib/groupEntries";

const loadWeekPopover = () => import("./week-popover");
const WeekPopover = lazy(loadWeekPopover);

export function WeekPicker(props: Omit<ComponentProps<typeof WeekPopover>, "trigger">) {
  const { week, open, setOpen } = props;
  const [activated, setActivated] = useState(false);
  const trigger = (
    <button
      type="button"
      data-week-trigger
      aria-label={week ? `Choose week, ${weekLabel(week)}` : "Choose week"}
      aria-haspopup="dialog"
      aria-expanded={open}
      {...prefetchOnIntent(loadWeekPopover)}
      onClick={activated ? undefined : () => {
        setActivated(true);
        setOpen(true);
      }}
    >
      <span>{week ? weekLabel(week) : "Choose week"}</span>
      <Icon glyph={ChevronDown} size="inline" />
    </button>
  );

  // Keep the Radix trigger mounted after first use so it can restore focus.
  if (!activated && !open) return trigger;
  return (
    <Suspense fallback={trigger}>
      <WeekPopover {...props} trigger={trigger} />
    </Suspense>
  );
}
