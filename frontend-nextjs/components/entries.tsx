"use client";
import { useEffect, useState } from "react";
import { weekStartOf, compareEntriesForDisplay, splitRunPositions } from "../../frontend/src/lib/groupEntries";
import { today } from "../../frontend/src/lib/format";
import { useFinancial } from "../lib/financial";
import { EntryRow } from "./entry-row";
import { useShell } from "../lib/shell-contract";
import { normalizeWeek } from "../lib/routing.mjs";

export function Entries() {
  const [week, setWeek] = useState("");
  const store = useFinancial();
  const shell = useShell();
  useEffect(() => {
    const navigate = (event: KeyboardEvent) => {
      if (shell.activeOverlay || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.repeat) return;
      const target = event.target as HTMLElement;
      if (target.closest("input, textarea, select, [contenteditable=true]")) return;
      if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
      const rows = Array.from(document.querySelectorAll<HTMLElement>("[data-entry-row]"));
      if (!rows.length) return;
      event.preventDefault();
      const index = rows.indexOf(document.activeElement as HTMLElement);
      const next = index < 0 ? (event.key === "ArrowDown" ? 0 : rows.length - 1) : Math.max(0, Math.min(rows.length - 1, index + (event.key === "ArrowDown" ? 1 : -1)));
      rows[next].focus();
      rows[next].scrollIntoView({ block: "nearest" });
    };
    window.addEventListener("keydown", navigate);
    return () => window.removeEventListener("keydown", navigate);
  }, [shell.activeOverlay]);
  useEffect(() => {
    const read = () => {
      const url = new URL(window.location.href);
      const selected = normalizeWeek(url.searchParams.get("week"), weekStartOf(today()));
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
  const entries = (store?.entries ?? []).filter(e => weekStartOf(e.date) === week).sort(compareEntriesForDisplay);
  const positions = splitRunPositions(entries);
  return <div className="home"><h1>Entries</h1><label>Week <input type="date" value={week} onChange={e => { const selected = normalizeWeek(e.target.value, weekStartOf(today())); const url = new URL(window.location.href); url.searchParams.set("week", selected); window.history.pushState(window.history.state, "", url); setWeek(selected); }} /></label>
    <div className="entries">{entries.map((entry, i) => <div data-entry-row={entry.id} key={entry.id} role="button" tabIndex={0} aria-disabled={entry.id < 0 || store?.busyIds.has(entry.id) || store?.deletePendingIds.has(entry.id)} onClick={e => { if (entry.id >= 0 && !store?.busyIds.has(entry.id) && !store?.deletePendingIds.has(entry.id)) shell.openOverlay("edit-entry", entry, e.currentTarget); }} onKeyDown={e => { if (e.key === "Enter" && !e.repeat) e.currentTarget.click(); }}><EntryRow entry={entry} position={positions[i]} currency={store?.config.currency ?? "?"} /></div>)}</div>
  </div>;
}


