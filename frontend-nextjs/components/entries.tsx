"use client";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowDownUp, ChevronDown } from "lucide-react";
import {
  weekStartOf,
  compareEntriesForDisplay,
  splitRunPositions,
  groupEntriesByDate,
  weekLabel,
} from "../../frontend/src/lib/groupEntries";
import { CATEGORIES, CATEGORY_ORDER } from "../../frontend/src/lib/theme";
import { today } from "../../frontend/src/lib/format";
import { useFinancial } from "../lib/financial";
import { EntryRow } from "./entry-row";
import { FinancialLoading, LoadError } from "./financial-load-state";
import { useShell } from "../lib/shell-contract";
import { normalizeWeek } from "../lib/routing.mjs";

export function Entries() {
  const selectButton = useRef<HTMLButtonElement>(null);
  const cancelButton = useRef<HTMLButtonElement>(null);
  const weekTrigger = useRef<HTMLButtonElement>(null);
  const [weekPickerOpen, setWeekPickerOpen] = useState(false);
  const [weekSlot, setWeekSlot] = useState<HTMLElement | null>(null);
  useEffect(
    () => setWeekSlot(document.getElementById("entries-week-slot")),
    [],
  );
  const [week, setWeek] = useState("");
  const [direction, setDirection] = useState<"all" | "I" | "O">("all");
  const [category, setCategory] = useState("");

  const [selected, setSelected] = useState<Set<number>>(new Set());
  const store = useFinancial();
  const shell = useShell();
  const selectMode = shell.selectionMode;
  const setSelectMode = shell.setSelectionMode;
  useEffect(() => () => setSelectMode(false), [setSelectMode]);
  useEffect(() => {
    const navigate = (event: KeyboardEvent) => {
      if (
        shell.activeOverlay ||
        weekPickerOpen ||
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
  }, [shell.activeOverlay, weekPickerOpen]);
  useEffect(() => {
    const read = () => {
      const url = new URL(window.location.href);
      if (!/^\/entries\/?$/.test(url.pathname)) return;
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
        (direction === "all" || e.direction === direction) &&
        (!category || e.mainCategory === category),
    )
    .sort(compareEntriesForDisplay);
  const changeWeek = (value: string) => {
    const selected = normalizeWeek(value, weekStartOf(today()));
    const url = new URL(window.location.href);
    url.searchParams.set("week", selected);
    window.history.pushState(window.history.state, "", url);
    setWeek(selected);
  };
  const shiftWeek = (days: number) => {
    const date = new Date(week + "T00:00:00Z");
    date.setUTCDate(date.getUTCDate() + days);
    changeWeek(date.toISOString().slice(0, 10));
  };
  const currentWeek = weekStartOf(today());
  const directionEntries = (store?.entries ?? []).filter(
    (entry) => direction === "all" || entry.direction === direction,
  );
  const weeks = Array.from(
    new Set([
      currentWeek,
      week,
      ...(store?.entries ?? [])
        .filter((e) => direction === "all" || e.direction === direction)
        .map((e) => weekStartOf(e.date)),
    ]),
  )
    .filter(Boolean)
    .sort()
    .reverse();
  const dateGroups = groupEntriesByDate(entries);
  const eligible = entries.filter(
    (entry) =>
      entry.id >= 0 &&
      !store?.busyIds.has(entry.id) &&
      !store?.deletePendingIds.has(entry.id),
  );
  const selectedEntries = (store?.entries ?? []).filter(
    (entry) =>
      selected.has(entry.id) &&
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
    requestAnimationFrame(() => selectButton.current?.focus());
  };
  useEffect(() => {
    const keyboard = (event: KeyboardEvent) => {
      if (!selectMode || shell.activeOverlay || event.defaultPrevented || event.repeat) return;
      const target = event.target as HTMLElement;
      if (target.closest("input, textarea, select, [contenteditable=true]"))
        return;
      if (
        (event.ctrlKey || event.metaKey) &&
        !event.shiftKey &&
        event.key.toLowerCase() === "a"
      ) {
        event.preventDefault();
        setSelected(new Set(eligible.map((e) => e.id)));
      } else if (
        !event.altKey &&
        !event.ctrlKey &&
        !event.metaKey &&
        !event.shiftKey &&
        event.key === "Escape"
      ) {
        event.preventDefault();
        cancel();
      } else if (
        !event.altKey &&
        !event.ctrlKey &&
        !event.metaKey &&
        !event.shiftKey &&
        event.key === "Delete" &&
        selectedEntries.length
      ) {
        event.preventDefault();
        shell.openOverlay("delete-entries", {
          entries: selectedEntries,
          onAccepted: cancel,
        });
      }
    };
    window.addEventListener("keydown", keyboard);
    return () => window.removeEventListener("keydown", keyboard);
  });
  if (!store?.hasSnapshot) {
    if (!store?.error) return <FinancialLoading entries />;
    return (
      <>
        <div className="page-heading">
          <h1>Entries</h1>
        </div>
        <LoadError
          message={store.error}
          retry={() => void store.refreshAll()}
        />
      </>
    );
  }
  return (
    <div className="home entries-view">
      {weekSlot &&
        createPortal(
          <>
            <div
              className="week-picker"
              onBlur={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget))
                  setWeekPickerOpen(false);
              }}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  e.stopPropagation();
                  setWeekPickerOpen(false);
                  (
                    e.currentTarget.querySelector(
                      "[data-week-trigger]",
                    ) as HTMLElement
                  )?.focus();
                }
              }}
            >
              <button
                ref={weekTrigger}
                data-week-trigger
                aria-expanded={weekPickerOpen}
                aria-label={`Choose week, ${week ? weekLabel(week) : ""}`}
                onClick={() => setWeekPickerOpen(!weekPickerOpen)}
              >
                {week ? weekLabel(week) : "Choose week"}
                <ChevronDown size={12} aria-hidden="true" />
              </button>
              <div className="week-options" hidden={!weekPickerOpen}>
                <div>This week</div>
                {[currentWeek, ...weeks.filter((w) => w !== currentWeek)].map(
                  (key) => (
                    <button
                      key={key}
                      data-week-key={key}
                      aria-current={key === week ? "true" : undefined}
                      onClick={() => {
                        changeWeek(key);
                        setWeekPickerOpen(false);
                        requestAnimationFrame(() =>
                          weekTrigger.current?.focus(),
                        );
                      }}
                    >
                      {weekLabel(key)}
                    </button>
                  ),
                )}
                <label>
                  Week{" "}
                  <input
                    type="date"
                    value={week}
                    onChange={(e) => changeWeek(e.target.value)}
                  />
                </label>
                <button onClick={() => changeWeek(weekStartOf(today()))}>
                  Current week
                </button>
              </div>
            </div>
            <button
              aria-label="Previous week"
              disabled={!week}
              onClick={() => shiftWeek(-7)}
            >
              &lt;
            </button>
            <button
              aria-label="Next week"
              disabled={!week}
              onClick={() => shiftWeek(7)}
            >
              &gt;
            </button>
          </>,
          weekSlot,
        )}
      <div className="entries-heading">
        <h1>
          Entries <span className="entries-count">{entries.length}</span>
        </h1>
        <button
          disabled={store.loading}
          onClick={(e) =>
            shell.openOverlay("redistribute", undefined, e.currentTarget)
          }
        >
          <ArrowDownUp size={15} aria-hidden="true" />
          Redistribute
        </button>
        {!selectMode && (
          <button
            ref={selectButton}
            aria-label="Enter bulk-select mode"
            onClick={(event) => {
              const moveFocus =
                event.detail === 0 &&
                document.activeElement === event.currentTarget;
              setSelectMode(true);
              if (moveFocus)
                requestAnimationFrame(() => cancelButton.current?.focus());
            }}
          >
            Select
          </button>
        )}
      </div>
      {selectMode && (
        <>
          <button
            className="bulk-select-all"
            onClick={() => setSelected(allSelected ? new Set() : new Set(eligible.map((e) => e.id)))}
          >
            {allSelected ? "Clear all" : "Select all"}
          </button>
          <div className="selection-bar">
            <button ref={cancelButton} className="bulk-mobile-cancel" onClick={cancel}>
              Cancel
            </button>
            <span>{selectedEntries.length} selected</span>
            <button
              className="bulk-delete-action"
              aria-label="Delete"
              disabled={!selectedEntries.length}
              onClick={() =>
                shell.openOverlay("delete-entries", {
                  entries: selectedEntries,
                  onAccepted: cancel,
                })
              }
            >
              Delete <span aria-hidden="true">({selectedEntries.length})</span>
            </button>
          </div>
        </>
      )}
      <div className="entries-body">
        <div className="entries-filters">
          <div
            className="entries-direction"
            role="group"
            aria-label="Direction"
          >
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
                onClick={() => {
                  setDirection(value);
                  setCategory("");
                }}
              >
                {label}
              </button>
            ))}
          </div>
          <div
            className="entries-categories"
            role="group"
            aria-label="Category"
          >
            <button aria-pressed={!category} onClick={() => setCategory("")}>
              All <span>{directionEntries.length}</span>
            </button>
            {CATEGORY_ORDER.filter((key) =>
              directionEntries.some((entry) => entry.mainCategory === key),
            ).map((key) => (
              <button
                key={key}
                aria-pressed={category === key}
                onClick={() => setCategory(category === key ? "" : key)}
                style={{
                  "--category-dot": CATEGORIES[key].dot,
                  "--category-dark-dot": CATEGORIES[key].darkDot,
                  "--category-color": CATEGORIES[key].color,
                  "--category-dark-color": CATEGORIES[key].darkColor,
                } as React.CSSProperties}
              >
                <span className="entries-category-dot" aria-hidden="true" />
                {CATEGORIES[key].label}{" "}
                <span>
                  {
                    directionEntries.filter(
                      (entry) => entry.mainCategory === key,
                    ).length
                  }
                </span>
              </button>
            ))}
          </div>
        </div>
        <div className="entries-list">
          <div className="entries">
            {dateGroups.map((group) => {
              const positions = splitRunPositions(group);
              return (
                <div
                  className="date-group"
                  data-date-group={group[0].date}
                  key={group[0].date}
                >
                  {group.map((entry, i) => (
                    <div
                      data-entry-row={entry.id}
                      key={entry.id}
                      role={selectMode ? "checkbox" : "button"}
                      aria-checked={
                        selectMode ? selected.has(entry.id) : undefined
                      }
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
                            : shell.openOverlay(
                                "edit-entry",
                                entry,
                                e.currentTarget,
                                selectButton.current,
                              );
                      }}
                      onKeyDown={(e) => {
                        if (
                          (e.key === "Enter" ||
                            (selectMode && e.key === " ")) &&
                          !e.repeat
                        ) {
                          e.preventDefault();
                          e.currentTarget.click();
                        }
                      }}
                    >
                      <EntryRow
                        entry={entry}
                        position={positions[i]}
                        currency={store?.config.currency ?? "\u20b1"}
                      />
                      {store?.localIds.has(entry.id) && (
                        <span className="entry-pending">Pending sync</span>
                      )}
                      {store?.busyIds.has(entry.id) &&
                        !store.localIds.has(entry.id) && (
                          <span className="entry-pending">Saving</span>
                        )}
                      {store?.deletePendingIds.has(entry.id) && (
                        <span className="entry-pending">Deleting</span>
                      )}
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
          {!selectMode && (
            <button
              className={
                "entries-add" + (entries.length && !store.error ? " entries-add-populated" : "")
              }
              onClick={(e) =>
                shell.openOverlay("add-entry", undefined, e.currentTarget)
              }
            >
              + ADD ENTRY
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
