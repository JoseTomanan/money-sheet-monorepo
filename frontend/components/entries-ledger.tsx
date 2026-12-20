import type { MouseEvent } from "react";
import { Check } from "lucide-react";
import { fmtDateShort, peso } from "../lib/format";
import { splitRunPositions } from "../lib/groupEntries";
import { resolveCategoryStyle } from "../lib/theme";
import type { Entry } from "../lib/types";
import { Icon } from "./ui/icon";

type LedgerProps = {
  groups: { group: Entry[]; limit: number }[];
  currency: string;
  eligibleIds: ReadonlySet<number>;
  selectedIds: ReadonlySet<number>;
  syncingIds: ReadonlySet<number>;
  selectMode: boolean;
  emptyMessage: string;
  onEntry: (entry: Entry, event: MouseEvent<HTMLElement>) => void;
};

export function EntriesLedger({
  groups,
  currency,
  eligibleIds,
  selectedIds,
  syncingIds,
  selectMode,
  emptyMessage,
  onEntry,
}: LedgerProps) {
  return (
    <div className="entries-ledger">
      <table aria-label="Weekly Entries">
        <colgroup>
          <col className="ledger-date-column" />
          <col />
          <col className="ledger-tag-column" />
          <col className="ledger-direction-column" />
          <col className="ledger-amount-column" />
        </colgroup>
        <thead>
          <tr>
            <th scope="col">Date</th>
            <th scope="col">Description</th>
            <th scope="col">Tag</th>
            <th scope="col">Direction</th>
            <th scope="col" className="ledger-amount">Amount</th>
          </tr>
        </thead>
        {groups.length === 0 && (
          <tbody><tr><td colSpan={5} className="ledger-empty">{emptyMessage}</td></tr></tbody>
        )}
        {groups.map(({ group, limit }) => {
          const positions = splitRunPositions(group);
          return (
            <tbody key={group[0].date} data-date-group={group[0].date}>
              {group.slice(0, limit).map((entry, index) => {
                const position = positions[index];
                const eligible = eligibleIds.has(entry.id);
                const checked = eligible && selectedIds.has(entry.id);
                const syncing = entry.id < 0 || syncingIds.has(entry.id);
                const category = resolveCategoryStyle(entry.mainCategory);
                return (
                  <tr
                    key={entry.id}
                    data-split-leg={position.inGroup && !position.isFirst || undefined}
                    data-selected={selectMode && checked || undefined}
                  >
                    <td><time dateTime={entry.date}>{fmtDateShort(entry.date)}</time></td>
                    <td>
                      <button
                        type="button"
                        className="ledger-entry-action"
                        data-entry-row={entry.id}
                        role={selectMode ? "checkbox" : undefined}
                        aria-checked={selectMode ? checked : undefined}
                        aria-disabled={!eligible}
                        onClick={(event) => onEntry(entry, event)}
                      >
                        {selectMode && (
                          <span className="bulk-checkbox" aria-hidden="true">
                            {checked && <Icon glyph={Check} size="inline" />}
                          </span>
                        )}
                        <span className="ledger-entry-label">
                          {entry.description || "Untitled Entry"}
                        </span>
                        {position.inGroup && position.isFirst && <span className="ledger-entry-state">Split</span>}
                        {syncing && <span className="ledger-entry-state">Pending sync</span>}
                      </button>
                    </td>
                    <td>
                      <span
                        className="ledger-tag"
                        style={{
                          "--category-dot": category.dot,
                          "--category-dark-dot": category.darkDot,
                        } as React.CSSProperties}
                      >
                        <span className="entries-category-dot" aria-hidden="true" />
                        {entry.tag}
                      </span>
                    </td>
                    <td className="ledger-direction">{entry.direction === "I" ? "Incoming" : "Outgoing"}</td>
                    <td className="ledger-amount">
                      {entry.direction === "I" && entry.amount >= 0 ? "+" : ""}
                      {peso(entry.amount, currency)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          );
        })}
      </table>
    </div>
  );
}
