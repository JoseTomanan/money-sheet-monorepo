"use client";
import { useEffect, useState } from "react";
import { weekStartOf, compareEntriesForDisplay, splitRunPositions } from "../../frontend/src/lib/groupEntries";
import { today } from "../../frontend/src/lib/format";
import { useFinancial } from "../lib/financial";
import { EntryRow } from "./entry-row";

export function Entries() {
  const [week, setWeek] = useState("");
  const store = useFinancial();
  useEffect(() => {
    setWeek(new URLSearchParams(window.location.search).get("week") ?? weekStartOf(today()));
  }, []);
  const entries = (store?.entries ?? []).filter(e => weekStartOf(e.date) === week).sort(compareEntriesForDisplay);
  const positions = splitRunPositions(entries);
  return <div className="home"><h1>Entries</h1><label>Week <input type="date" value={week} onChange={e => setWeek(e.target.value)} /></label>
    <div className="entries">{entries.map((entry, i) => <div data-entry-row={entry.id} key={entry.id}><EntryRow entry={entry} position={positions[i]} currency={store?.config.currency ?? "₱"} /></div>)}</div>
  </div>;
}
