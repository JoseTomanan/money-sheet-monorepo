"use client";
import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent } from "react";
import { createPortal } from "react-dom";
import {
  weekStartOf,
  compareEntriesForDisplay,
  splitRunPositions,
  groupEntriesByDate,
} from "../../frontend/src/lib/groupEntries";
import { CATEGORIES, CATEGORY_ORDER } from "../../frontend/src/lib/theme";
import { today } from "../../frontend/src/lib/format";
import { useFinancial } from "../lib/financial";
import { EntryRow } from "./entry-row";
import { EntriesLoading, LoadError } from "./financial-load-state";
import { useShell } from "../lib/shell-contract";
import { normalizeWeek } from "../lib/routing.mjs";
import { WeekPicker } from "./week-picker";

const weekScrollPositions = new Map<string, number>();

export function Entries() {
  const selectButton = useRef<HTMLButtonElement>(null);
  const desktopCancelButton = useRef<HTMLButtonElement>(null);
  const mobileCancelButton = useRef<HTMLButtonElement>(null);
  const bulkDeleteButton = useRef<HTMLButtonElement>(null);
  const view = useRef<HTMLDivElement>(null);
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
  const [selectionBarMotion, setSelectionBarMotion] = useState(false);
  const store = useFinancial();
  const hasSnapshot = store?.hasSnapshot;
  const shell = useShell();
  const selectMode = shell.selectionMode;
  const setSelectMode = shell.setSelectionMode;
  useEffect(() => () => setSelectMode(false), [setSelectMode]);
  useLayoutEffect(() => {
    if (!hasSnapshot || !week) return;
    const scrollOwner = view.current?.closest<HTMLElement>(".app");
    if (!scrollOwner) return;
    const trackScroll = () => {
      weekScrollPositions.set(week, scrollOwner.scrollTop);
    };
    scrollOwner.scrollTop = weekScrollPositions.get(week) ?? 0;
    trackScroll();
    scrollOwner.addEventListener("scroll", trackScroll, { passive: true });
    return () => scrollOwner.removeEventListener("scroll", trackScroll);
  }, [hasSnapshot, week]);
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
      setWeekPickerOpen(false);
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
    if (selected === week) return;
    const url = new URL(window.location.href);
    url.searchParams.set("week", selected);
    window.history.pushState(window.history.state, "", url);
    weekScrollPositions.delete(selected);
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
  const isPointerAction = (event?: MouseEvent<HTMLButtonElement>) =>
    Boolean(event?.nativeEvent.isTrusted && event.detail > 0);
  const cancel = (event?: MouseEvent<HTMLButtonElement>) => {
    setSelectionBarMotion(isPointerAction(event));
    setSelectMode(false);
    setSelected(new Set());
    requestAnimationFrame(() =>
      selectButton.current?.focus({ preventScroll: true }),
    );
  };
  const openBulkDelete = (returnFocus = bulkDeleteButton.current) =>
    shell.openOverlay(
      "delete-entries",
      { entries: selectedEntries, onAccepted: cancel },
      returnFocus,
      bulkDeleteButton.current,
    );
  useEffect(() => {
    const keyboard = (event: KeyboardEvent) => {
      if (!selectMode || shell.activeOverlay || event.defaultPrevented || event.repeat) return;
      if (selectionBarMotion) setSelectionBarMotion(false);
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
        openBulkDelete();
      }
    };
    window.addEventListener("keydown", keyboard);
    return () => window.removeEventListener("keydown", keyboard);
  });
  if (!store?.hasSnapshot) {
    if (!store?.error) return <EntriesLoading />;
    return (
      <LoadError
        title="Entries"
        message={store.error}
        retry={() => void store.refreshAll()}
      />
    );
  }
  return (
    <div className="entries-view" ref={view}>
      {weekSlot &&
        createPortal(
          <WeekPicker
            week={week}
            currentWeek={currentWeek}
            pastWeeks={weeks.filter((key) => key !== currentWeek)}
            open={weekPickerOpen}
            setOpen={setWeekPickerOpen}
            onSelect={changeWeek}
            onShift={shiftWeek}
          />,
          weekSlot,
        )}
      <div
        className={selectMode ? "bulk-selection-bar selection-bar" : "bulk-selection-bar"}
        data-open={selectMode}
        data-motion={selectionBarMotion || undefined}
        aria-hidden={!selectMode}
        inert={!selectMode}
      >
        <button
          ref={mobileCancelButton}
          className="bulk-mobile-cancel"
          onClick={cancel}
        >
          Cancel
        </button>
        <span className="bulk-selected-count">{selectedEntries.length} selected</span>
        <button
          ref={bulkDeleteButton}
          className="bulk-delete-action"
          disabled={!selectedEntries.length}
          onClick={(event) => openBulkDelete(event.currentTarget)}
        >
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <polyline points="3 6 5 6 21 6" />
            <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
            <path d="M10 11v6" />
            <path d="M14 11v6" />
            <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
          </svg>
          Delete
        </button>
      </div>
      <div className="entries-heading">
        <div className="entries-title">
          <h1>Entries</h1>
          <span className="entries-count">{entries.length}</span>
        </div>
        <button
          className="entries-redistribute"
          disabled={store.loading}
          onClick={(e) =>
            shell.openOverlay("redistribute", undefined, e.currentTarget)
          }
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M7 16V4m0 0L3 8m4-4 4 4" />
            <path d="M17 8v12m0 0 4-4m-4 4-4-4" />
          </svg>
          Redistribute
        </button>
        {selectMode ? (
          <button
            ref={desktopCancelButton}
            className="bulk-desktop-cancel"
            onClick={cancel}
          >
            Cancel
          </button>
        ) : (
          <button
            ref={selectButton}
            aria-label="Enter bulk-select mode"
            onClick={(event) => {
              const moveFocus =
                event.detail === 0 &&
                document.activeElement === event.currentTarget;
              setSelectionBarMotion(isPointerAction(event));
              setSelectMode(true);
              if (moveFocus) {
                requestAnimationFrame(() => {
                  const action = window.matchMedia("(min-width: 1024px)").matches
                    ? desktopCancelButton.current
                    : mobileCancelButton.current;
                  action?.focus({ preventScroll: true });
                });
              }
            }}
          >
            Select
          </button>
        )}
      </div>
      {selectMode && (
        <div className="bulk-select-controls">
          <button
            className="bulk-select-all"
            data-all-selected={allSelected || undefined}
            onClick={() => setSelected(allSelected ? new Set() : new Set(eligible.map((e) => e.id)))}
          >
            {allSelected ? "Clear all" : "Select all"}
          </button>
        </div>
      )}
      <div className="entries-body">
        <div className="entries-filter-panel">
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
            {Object.keys(store.categories).length > 0 && (
              <div
                className="entries-categories"
                role="group"
                aria-label="Category"
              >
                <button aria-pressed={!category} onClick={() => setCategory("")}>
                  All <span>{directionEntries.length}</span>
                </button>
                {CATEGORY_ORDER.filter((key) =>
                  Object.hasOwn(store.categories, key) &&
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
            )}
          </div>
        </div>
        <div className="entries-list">
          <div className="entries-date-groups">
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
                                { entry, pointer: e.detail > 0 },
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
                      {selectMode && (
                        <span className="bulk-checkbox" aria-hidden="true">
                          {selected.has(entry.id) && (
                            <svg width="11" height="11" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                              <polyline points="2 6 5 9 10 3" />
                            </svg>
                          )}
                        </span>
                      )}
                      <EntryRow
                        entry={entry}
                        position={positions[i]}
                        currency={store?.config.currency ?? "\u20b1"}
                      />
                    </div>
                  ))}
                </div>
              );
            })}
            {week && !selectMode && (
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
    </div>
  );
}
