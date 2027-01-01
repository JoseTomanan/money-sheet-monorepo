import { prefetchOnIntent } from "../lib/prefetch";
import type { MouseEvent } from "react";
import { Check } from "lucide-react";
import type { SplitPosition } from "../lib/groupEntries";
import type { Entry } from "../lib/types";
import { loadEntryForm } from "../features/transactions";
import { EntryRow } from "./entry-row";
import { Icon } from "./ui/icon";

type LedgerProps = {
  groups: { group: Entry[]; limit: number }[];
  currency: string;
  splitPositions: ReadonlyMap<number, SplitPosition>;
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
  splitPositions,
  eligibleIds,
  selectedIds,
  syncingIds,
  selectMode,
  emptyMessage,
  onEntry,
}: LedgerProps) {
  return (
    <div className="entries-ledger entries-date-groups" role="region" aria-label="Weekly Entries">
      {groups.length === 0 && <p className="entries-empty">{emptyMessage}</p>}
      {groups.map(({ group, limit }) => (
        <div className="date-group row-group" key={group[0].date} data-date-group={group[0].date}>
          {group.slice(0, limit).map((entry) => {
            const position = splitPositions.get(entry.id)!;
            return (
              <EntryButton
                key={entry.id}
                entry={entry}
                position={position}
                currency={currency}
                eligibleIds={eligibleIds}
                selectedIds={selectedIds}
                syncingIds={syncingIds}
                selectMode={selectMode}
                onEntry={onEntry}
              />
            );
          })}
        </div>
      ))}
    </div>
  );
}

export function EntryButton({
  entry, position, currency, eligibleIds, selectedIds, syncingIds, selectMode, onEntry,
}: Omit<LedgerProps, "groups" | "splitPositions" | "emptyMessage"> & {
  entry: Entry;
  position: SplitPosition;
}) {
  const eligible = eligibleIds.has(entry.id);
  const checked = eligible && selectedIds.has(entry.id);
  const details = [entry.tag, entry.direction === "I" ? "Incoming" : "Outgoing"];
  if (position.inGroup) details.push(position.isFirst ? "Split" : "Split leg");
  if (entry.id < 0 || syncingIds.has(entry.id)) details.push("Pending sync");
  return (
    // A row can become busy while Edit closes. Keep it available for focus return.
    <button
      type="button"
      disabled={selectMode && !eligible}
      data-entry-row={entry.id}
      role={selectMode ? "checkbox" : undefined}
      aria-checked={selectMode ? checked : undefined}
      aria-disabled={!eligible}
      aria-description={details.join(", ")}
      {...prefetchOnIntent(eligible && !selectMode ? loadEntryForm : undefined)}
      onClick={(event) => onEntry(entry, event)}
    >
      {selectMode && (
        <span className="bulk-checkbox" aria-hidden="true">
          {checked && <Icon glyph={Check} size="inline" />}
        </span>
      )}
      <EntryRow entry={entry} position={position} currency={currency} />
    </button>
  );
}
