"use client";

import { useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import { ChevronLeft } from "lucide-react";
import { Icon } from "../components/ui/icon";
import { getMainCategory } from "../lib/domain";
import { CATEGORY_ORDER, resolveCategoryStyle } from "../lib/theme";
import type { CategoryMap, Direction } from "../lib/types";

function moveChoiceFocus(event: React.KeyboardEvent<HTMLDivElement>) {
  const keys = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"];
  if (!keys.includes(event.key)) return;
  const buttons = Array.from(event.currentTarget.querySelectorAll("button"));
  const index = buttons.findIndex((button) => button === document.activeElement);
  if (index < 0) return;
  event.preventDefault();
  const delta = event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 1;
  buttons[(index + delta + buttons.length) % buttons.length].focus();
}

function TagChoice({ category, label, selected, back, select }: {
  category: string;
  label: string;
  selected: boolean;
  back?: boolean;
  select: () => void;
}) {
  const palette = resolveCategoryStyle(category);
  const style = {
    "--tag-color": palette.color,
    "--tag-soft": palette.soft,
    "--tag-dark-color": palette.darkColor,
    "--tag-dark-soft": palette.darkSoft,
  } as React.CSSProperties;
  return (
    <button type="button" className="form-tag" style={style} aria-pressed={selected}
      aria-label={back ? label : undefined} onClick={select}>
      <span className="form-tag-dot" aria-hidden="true" />
      <span>{back && <Icon glyph={ChevronLeft} size="inline" />}{label}</span>
    </button>
  );
}

export type TagPickerHandle = { focusChoice: () => void };

export function TagPicker({
  label, direction, categories, tag, onChange, compact = true, ref,
}: {
  label?: string;
  direction: Direction;
  categories: CategoryMap;
  tag: string;
  onChange: (tag: string) => void;
  compact?: boolean;
  ref?: Ref<TagPickerHandle>;
}) {
  const picker = useRef<HTMLDivElement>(null);
  useImperativeHandle(ref, () => ({
    focusChoice() {
      const option = picker.current?.querySelector<HTMLButtonElement>(
        'button[aria-pressed="false"]:not([aria-label])',
      );
      (option ?? picker.current?.querySelector("button"))?.focus();
    },
  }), []);
  const [active, setActive] = useState(() =>
    direction === "O" && tag ? getMainCategory(tag, categories) : "",
  );
  const previousDirection = useRef(direction);
  useEffect(() => {
    if (previousDirection.current !== direction) {
      setActive("");
      previousDirection.current = direction;
    }
  }, [direction]);

  const ordered = [
    ...CATEGORY_ORDER.filter((key) => key in categories),
    ...Object.keys(categories).filter(
      (key) => !CATEGORY_ORDER.includes(key as (typeof CATEGORY_ORDER)[number]),
    ),
  ];
  const expanded = direction === "O" && ordered.includes(active);
  return (
    <div ref={picker} className={`form-tag-picker${compact ? " form-tag-picker--compact" : ""}`}
      role={label ? "group" : undefined} aria-label={label}>
      {!compact && <div className="form-picker-label">{expanded ? "Subcategory" : "Category"}</div>}
      <div
        className="form-tag-rail"
        onFocus={(event) => {
          if (event.target.matches(":focus-visible")) {
            event.target.scrollIntoView({ block: "nearest", inline: "nearest" });
          }
        }}
      >
        <div role="group" aria-label="Category" className="tag-choices" onKeyDown={moveChoiceFocus}>
          {(expanded ? [active] : ordered).map((category) => (
            <TagChoice key={category} category={category} label={category} selected={tag === category}
              back={expanded} select={() => {
                if (expanded) setActive("");
                else {
                  if (direction === "O") setActive(category);
                  onChange(category);
                }
              }} />
          ))}
        </div>
        {expanded && (
          <>
            <span className="form-tag-divider" aria-hidden="true" />
            <div role="group" aria-label="Optional Subcategory" className="tag-choices"
              onKeyDown={moveChoiceFocus}>
              {(categories[active] ?? []).map((sub) => (
                <TagChoice key={sub} category={active} label={sub}
                  selected={tag === sub} select={() => onChange(sub)} />
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
