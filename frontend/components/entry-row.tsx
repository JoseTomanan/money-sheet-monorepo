"use client";
import type { Entry } from "../../legacy/frontend/src/lib/types";
import type { SplitPosition } from "../../legacy/frontend/src/lib/groupEntries";
import { resolveCategoryStyle } from "../../legacy/frontend/src/lib/theme";
import { fmtDateShort, peso } from "../../legacy/frontend/src/lib/format";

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
      {entry.direction === "O" && <span className="entry-stripe" aria-hidden="true" />}
      <div
        className={
          "entry-description-band" + (entry.direction === "I" ? " incoming" : "")
        }
      >
        <span className="entry-description">{entry.description || "—"}</span>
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
