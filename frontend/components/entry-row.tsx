"use client";
import type { Entry } from "../lib/types";
import type { SplitPosition } from "../lib/groupEntries";
import { resolveCategoryStyle } from "../lib/theme";
import { fmtDateShort, peso } from "../lib/format";

/** Shared row content for Home and Entries. */
export function EntryRow({
  entry,
  position,
  currency,
}: {
  entry: Entry;
  position: SplitPosition;
  currency: string;
}) {
  const category = resolveCategoryStyle(entry.mainCategory);

  return (
    <div
      className="entry"
      data-group={position.inGroup || undefined}
      data-first={position.isFirst || undefined}
      data-last={position.isLast || undefined}
    >
      <span className="entry-meta">
        <span className="entry-date">{fmtDateShort(entry.date)}</span>
        <span className="entry-category" aria-hidden="true">{category.label}</span>
      </span>
      {entry.direction === "O" && <span className="entry-stripe" aria-hidden="true" />}
      <div
        className={
          "entry-description-band" + (entry.direction === "I" ? " incoming" : "")
        }
      >
        <span className="entry-description" dir="auto" title={entry.description || undefined}>
          {entry.description || "—"}
        </span>
      </div>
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
    </div>
  );
}
