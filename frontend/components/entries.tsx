"use client";
import { ArrowUpDown, Check, Plus, Trash2 } from "lucide-react";
import { Icon } from "./ui/icon";
import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent } from "react";
import { createPortal } from "react-dom";
import {
  weekStartOf,
  compareEntriesForDisplay,
  splitRunPositions,
  groupEntriesByDate,
} from "../lib/groupEntries";
import { CATEGORIES, CATEGORY_ORDER } from "../lib/theme";
import { today } from "../lib/format";
import { useFinancial } from "../lib/financial";
import { eligibleBulkEntryIds, type BulkDeleteProposal } from "../lib/bulk-selection";
import { EntryRow } from "./entry-row";
import { EntriesLedger } from "./entries-ledger";
import { EntriesLoading, LoadError } from "./financial-load-state";
import { useShell } from "../lib/shell-contract";
import { normalizeWeek } from "../lib/routing.mjs";
import { WeekPicker } from "./week-picker";
import { useDesktopLayout } from "../lib/use-desktop-layout";
import "./entries-ledger.css";

const weekScrollPositions = new Map<string, number>();
const entriesPath = `${process.env.NEXT_PUBLIC_PAGES_BASE_PATH ?? ""}/entries`;

export function Entries() {
  const desktop = useDesktopLayout();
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
      if (url.pathname !== entriesPath && url.pathname !== `${entriesPath}/`)
        return;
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
  const eligibleIds = eligibleBulkEntryIds(store);
  const visibleEligibleIds = entries
    .map(({ id }) => id)
    .filter((id) => eligibleIds.has(id));
  const selectedIds = selectMode
    ? [...eligibleIds].filter((id) => selected.has(id))
    : [];
  const allSelected =
    visibleEligibleIds.length > 0 && visibleEligibleIds.every((id) => selected.has(id));
  const selectVisible = () => setSelected(new Set(visibleEligibleIds));
  const toggle = (id: number) =>
    setSelected((old) => {
      const next = new Set(old);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const activateEntry = (entry: (typeof entries)[number], event: MouseEvent<HTMLElement>) => {
    if (!eligibleIds.has(entry.id)) return;
    if (selectMode) toggle(entry.id);
    else shell.openOverlay(
      "edit-entry",
      { entry, pointer: event.detail > 0 },
      event.currentTarget,
      selectButton.current,
    );
  };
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
  const lifetime = store?.connectionLifetime;
  const openBulkDelete = (event?: MouseEvent<HTMLButtonElement>) => {
    if (!selectMode || !store || lifetime === undefined ||
        store.connectionLifetime !== lifetime || !selectedIds.length) return;
    shell.openOverlay(
      "delete-entries",
      {
        ids: selectedIds,
        lifetime,
        pointer: isPointerAction(event),
        onAccepted: () => {
          if (store.connectionLifetime === lifetime) cancel();
        },
      } satisfies BulkDeleteProposal,
      event?.currentTarget ?? bulkDeleteButton.current,
      bulkDeleteButton.current,
    );
  };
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
        selectVisible();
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
        selectedIds.length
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
  const weekPicker = (
    <WeekPicker
      week={week}
      currentWeek={currentWeek}
      pastWeeks={weeks.filter((key) => key !== currentWeek)}
      open={weekPickerOpen}
      setOpen={setWeekPickerOpen}
      onSelect={changeWeek}
      onShift={shiftWeek}
    />
  );
  return (
    <div className="entries-view" ref={view}>
      {!desktop && weekSlot && createPortal(weekPicker, weekSlot)}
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
        <span className="bulk-selected-count">{selectedIds.length} selected</span>
        <button
          ref={bulkDeleteButton}
          className="bulk-delete-action"
          disabled={!selectedIds.length}
          onClick={openBulkDelete}
        >
          <Icon glyph={Trash2} size="inline" />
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
            shell.openOverlay("redistribute", e.detail > 0 ? "pointer" : "keyboard", e.currentTarget)
          }
        >
          <Icon glyph={ArrowUpDown} />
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
              setSelected(new Set());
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
            onClick={allSelected ? () => setSelected(new Set()) : selectVisible}
          >
            {allSelected ? "Clear all" : "Select all"}
          </button>
        </div>
      )}
      <div className="entries-body">
        <div className="entries-filter-panel">
          <div className="entries-filters">
            {desktop && <div id="desktop-week-slot">{weekPicker}</div>}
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
        {desktop ? (
          <EntriesLedger
            groups={dateGroups}
            currency={store.config.currency}
            eligibleIds={eligibleIds}
            selectedIds={selected}
            syncingIds={new Set([...store.localIds, ...store.busyIds])}
            selectMode={selectMode}
            emptyMessage={direction !== "all" || category
              ? "No Entries match these filters."
              : "No Entries this week."}
            onEntry={activateEntry}
          />
        ) : <div className="entries-list">
          <div className="entries-date-groups">
            {dateGroups.map((group) => {
              const positions = splitRunPositions(group);
              return (
                <div
                  className="date-group row-group"
                  data-date-group={group[0].date}
                  key={group[0].date}
                >
                  {group.map((entry, i) => {
                    const eligible = eligibleIds.has(entry.id);
                    const checked = eligible && selected.has(entry.id);
                    return (
                      <div
                        data-entry-row={entry.id}
                        key={entry.id}
                        role={selectMode ? "checkbox" : "button"}
                        aria-checked={selectMode ? checked : undefined}
                        tabIndex={0}
                        aria-disabled={!eligible}
                        onClick={(event) => activateEntry(entry, event)}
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
                            {checked && (
                              <Icon glyph={Check} size="inline" />
                            )}
                          </span>
                        )}
                        <EntryRow
                          entry={entry}
                          position={positions[i]}
                          currency={store?.config.currency ?? "\u20b1"}
                        />
                      </div>
                    );
                  })}
                </div>
              );
            })}
            {week && !selectMode && (
              <button
                className={
                  "entries-add" + (entries.length && !store.error ? " entries-add-populated" : "")
                }
                aria-label="+ Add Entry"
                onClick={(e) =>
                  shell.openOverlay("add-entry", undefined, e.currentTarget)
                }
              >
                <Icon glyph={Plus} size="inline" />
                ADD ENTRY
              </button>
            )}
          </div>
        </div>}
      </div>
    </div>
  );
}
