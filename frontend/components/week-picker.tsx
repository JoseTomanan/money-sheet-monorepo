"use client";

import type { ComponentProps } from "react";
import WeekPopover from "./week-popover";
import { ChevronDown } from "lucide-react";
import { Icon } from "./ui/icon";
import { weekLabel } from "../lib/groupEntries";

export function WeekPicker(props: Omit<ComponentProps<typeof WeekPopover>, "trigger">) {
  const { week } = props;
  const trigger = (
    <button
      type="button"
      data-week-trigger
      aria-label={week ? `Choose week, ${weekLabel(week)}` : "Choose week"}
    >
      <span>{week ? weekLabel(week) : "Choose week"}</span>
      <Icon glyph={ChevronDown} size="inline" />
    </button>
  );

  return <WeekPopover {...props} trigger={trigger} />;
}
