"use client";
import type { Entry } from "../lib/types";
import type { SplitPosition } from "../lib/groupEntries";
import { resolveCategoryStyle } from "../lib/theme";
import { fmtDateShort, peso } from "../lib/format";

export function EntryGroup({
  className = "date-group",
  date,
  children,
}: {
  className?: string;
  date?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={`row-group ${className}`} data-date-group={date}>
      {children}
    </div>
  );
}

export function EntryRow({
  entry,
  position,
  currency,
}: {
  entry: Entry;
  position: SplitPosition;
  currency: string;
}) {
  const style = resolveCategoryStyle(entry.mainCategory);
  const colors = {
    "--row-color": style.color,
    "--row-dark-color": style.darkColor,
    "--row-dot": style.dot,
    "--row-dark-dot": style.darkDot,
  } as React.CSSProperties;
  return (
    <span
      className="entry"
      style={colors}
      data-group={position.inGroup || undefined}
      data-first={position.isFirst || undefined}
      data-last={position.isLast || undefined}
    >
      <span className="entry-date">{fmtDateShort(entry.date)}</span>
      {entry.direction === "O" && <span className="entry-stripe" aria-hidden="true" />}
      <span
        className={
          "entry-description-band" + (entry.direction === "I" ? " incoming" : "")
        }
      >
        <span className="entry-description" dir="auto" title={entry.description || undefined}>
          {entry.description || "—"}
        </span>
      </span>
      <span className="entry-amount-wrap">
        <span
          className={
            "entry-amount" +
            (entry.direction === "I" ? (entry.amount >= 0 ? " positive" : " negative") : "")
          }
        >
          {entry.direction === "I" && entry.amount >= 0 ? "+" : ""}
          {peso(entry.amount, currency)}
        </span>
      </span>
    </span>
  );
}
