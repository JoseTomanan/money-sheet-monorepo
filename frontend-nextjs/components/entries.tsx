"use client";
import { useEffect, useState } from "react";
import {
  weekStartOf,
  compareEntriesForDisplay,
  splitRunPositions,
} from "../../frontend/src/lib/groupEntries";
import { today } from "../../frontend/src/lib/format";
import { useFinancial } from "../lib/financial";
import { EntryRow } from "./entry-row";
import { useShell } from "../lib/shell-contract";
import { normalizeWeek } from "../lib/routing.mjs";

export function Entries() {
  const [week, setWeek] = useState("");
  const [direction, setDirection] = useState<"all" | "I" | "O">("all");
  const [selectMode, setSelectMode] = useState(false);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const store = useFinancial();
  const shell = useShell();
  useEffect(() => {
    const navigate = (event: KeyboardEvent) => {
      if (
        shell.activeOverlay ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey ||
        event.repeat
      )
        return;
      const target = event.target as HTMLElement;
      if (target.closest("input, textarea, select, [contenteditable=true]"))
        return;
      if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
      const rows = Array.from(
        document.querySelectorAll<HTMLElement>("[data-entry-row]"),
      );
      if (!rows.length) return;
      event.preventDefault();
      const index = rows.indexOf(document.activeElement as HTMLElement);
      const next =
        index < 0
          ? event.key === "ArrowDown"
            ? 0
            : rows.length - 1
          : Math.max(
              0,
              Math.min(
                rows.length - 1,
                index + (event.key === "ArrowDown" ? 1 : -1),
              ),
            );
      rows[next].focus();
      rows[next].scrollIntoView({ block: "nearest" });
    };
    window.addEventListener("keydown", navigate);
    return () => window.removeEventListener("keydown", navigate);
  }, [shell.activeOverlay]);
  useEffect(() => {
    const read = () => {
      const url = new URL(window.location.href);
      const selected = normalizeWeek(
        url.searchParams.get("week"),
        weekStartOf(today()),
      );
      if (url.searchParams.get("week") !== selected) {
        url.searchParams.set("week", selected);
        window.history.replaceState(window.history.state, "", url);
      }
      setWeek(selected);
    };
    read();
    window.addEventListener("popstate", read);
    return () => window.removeEventListener("popstate", read);
  }, []);
  const entries = (store?.entries ?? [])
    .filter(
      (e) =>
        weekStartOf(e.date) === week &&
        (direction === "all" || e.direction === direction),
    )
    .sort(compareEntriesForDisplay);
  const positions = splitRunPositions(entries);
  const eligible = entries.filter(
    (entry) =>
      entry.id >= 0 &&
      !store?.busyIds.has(entry.id) &&
      !store?.deletePendingIds.has(entry.id),
  );
  const allSelected =
    eligible.length > 0 && eligible.every((entry) => selected.has(entry.id));
  const toggle = (id: number) =>
    setSelected((old) => {
      const next = new Set(old);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const cancel = () => {
    setSelectMode(false);
    setSelected(new Set());
  };
  return (
    <div className="home">
      <h1>Entries</h1>
      <label>
        Week{" "}
        <input
          type="date"
          value={week}
          onChange={(e) => {
            const selected = normalizeWeek(
              e.target.value,
              weekStartOf(today()),
            );
            const url = new URL(window.location.href);
            url.searchParams.set("week", selected);
            window.history.pushState(window.history.state, "", url);
            setWeek(selected);
          }}
        />
      </label>
      {selectMode ? (
        <>
          <button onClick={cancel}>Cancel</button>
          <button
            onClick={() =>
              setSelected(
                allSelected ? new Set() : new Set(eligible.map((e) => e.id)),
              )
            }
          >
            {allSelected ? "Clear all" : "Select all"}
          </button>
          <span>{selected.size} selected</span>
          <button
            disabled={!selected.size}
            onClick={() =>
              shell.openOverlay("delete-entries", {
                entries: eligible.filter((e) => selected.has(e.id)),
                onAccepted: cancel,
              })
            }
          >
            Delete
          </button>
        </>
      ) : (
        <button
          aria-label="Enter bulk-select mode"
          onClick={() => setSelectMode(true)}
        >
          Select
        </button>
      )}
      <div role="group" aria-label="Direction">
        {(
          [
            ["all", "All"],
            ["O", "Outgoing"],
            ["I", "Incoming"],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            aria-pressed={direction === value}
            onClick={() => setDirection(value)}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="entries">
        {entries.map((entry, i) => (
          <div
            data-entry-row={entry.id}
            key={entry.id}
            role={selectMode ? "checkbox" : "button"}
            aria-checked={selectMode ? selected.has(entry.id) : undefined}
            tabIndex={0}
            aria-disabled={
              entry.id < 0 ||
              store?.busyIds.has(entry.id) ||
              store?.deletePendingIds.has(entry.id)
            }
            onClick={(e) => {
              if (
                entry.id >= 0 &&
                !store?.busyIds.has(entry.id) &&
                !store?.deletePendingIds.has(entry.id)
              )
                selectMode
                  ? toggle(entry.id)
                  : shell.openOverlay("edit-entry", entry, e.currentTarget);
            }}
            onKeyDown={(e) => {
              if (
                (e.key === "Enter" || (selectMode && e.key === " ")) &&
                !e.repeat
              )
                e.currentTarget.click();
            }}
          >
            <EntryRow
              entry={entry}
              position={positions[i]}
              currency={store?.config.currency ?? "?"}
            />
          </div>
        ))}
      </div>
    </div>
  );
}
