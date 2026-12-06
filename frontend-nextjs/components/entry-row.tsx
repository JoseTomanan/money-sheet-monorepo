"use client";
import type { Entry } from "../../frontend/src/lib/types";
import type { SplitPosition } from "../../frontend/src/lib/groupEntries";
import { resolveCategoryStyle } from "../../frontend/src/lib/theme";
import { fmtDateShort, peso } from "../../frontend/src/lib/format";

/** Shared row content for Home and the future Entries view. */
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
    <div
      className="entry"
      style={colors}
      data-group={position.inGroup || undefined}
      data-first={position.isFirst || undefined}
      data-last={position.isLast || undefined}
    >
      <span className="entry-date">{fmtDateShort(entry.date)}</span>
      {entry.direction === "O" && <span className="entry-stripe" />}
      <span
        className={
          "entry-description " + (entry.direction === "I" ? "incoming" : "")
        }
      >
        {entry.description || "—"}
      </span>
      <span
        className={
          "entry-amount" +
          (entry.direction === "I" && entry.amount >= 0 ? " positive" : "")
        }
      >
        {entry.direction === "I" && entry.amount >= 0 ? "+" : ""}
        {peso(entry.amount, currency)}
      </span>
    </div>
  );
}
