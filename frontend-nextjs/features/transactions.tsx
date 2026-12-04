"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import * as Dialog from "@radix-ui/react-dialog";
import { useShell } from "../lib/shell-contract";
import { useFinancial } from "../lib/financial";
import { entryAmount } from "../../frontend/src/lib/amountField";
import { isValidTag, getMainCategory } from "../../frontend/src/lib/domain";
import { CATEGORY_ORDER } from "../../frontend/src/lib/theme";
import type { Direction, Entry, CategoryMap } from "../../frontend/src/lib/types";
import { createAddEntrySwipe } from "../../frontend/src/components/entry/addEntrySwipe";
import { startDrag, moveDrag, endDrag, type DragState, type Snap } from "../../frontend/src/lib/dragGesture";

function TagPicker({ label, direction, categories, tag, onChange }: { label: string; direction: Direction; categories: CategoryMap; tag: string; onChange: (tag: string) => void }) {
  const [active, setActive] = useState(() => direction === "O" && tag ? getMainCategory(tag, categories) : "");
  const previousDirection = useRef(direction);
  useEffect(() => { if (previousDirection.current !== direction) { setActive(""); previousDirection.current = direction; } }, [direction]);
  const ordered = [...CATEGORY_ORDER.filter(key => key in categories), ...Object.keys(categories).filter(key => !CATEGORY_ORDER.includes(key as typeof CATEGORY_ORDER[number]))];
  const move = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) return;
    const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>("button"));
    const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (index < 0 || !buttons.length) return;
    event.preventDefault();
    const delta = event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 1;
    buttons[(index + delta + buttons.length) % buttons.length].focus();
  };
  return <fieldset className="tag-picker" aria-label={label}><legend>{label}</legend>
    <div role="group" aria-label="Category" className="tag-choices" onKeyDown={move}>
      {(direction === "O" && active ? [active] : ordered).map(category => <button type="button" key={category} aria-pressed={tag === category} onClick={() => { if (direction === "O" && active === category) setActive(""); else { if (direction === "O") setActive(category); onChange(category); } }}>{category}</button>)}
    </div>
    {direction === "O" && active && <div role="group" aria-label="Optional Subcategory" className="tag-choices" onKeyDown={move}>{(categories[active] ?? []).map(sub => <button type="button" key={sub} aria-pressed={tag === sub} onClick={() => onChange(sub)}>{sub}</button>)}</div>}
  </fieldset>;
}

function EntryForm({ close, payload }: { close: () => void; payload?: unknown }) {
  const entry = payload as Entry | undefined;
  const dateInput = useRef<HTMLInputElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const backdrop = useRef<HTMLDivElement>(null);
  const swipe = useRef<ReturnType<typeof createAddEntrySwipe> | null>(null);
  const editDrag = useRef<{ id: number; state: DragState } | null>(null);
  const [snap, setSnap] = useState<Snap>("default");
  if (!swipe.current) swipe.current = createAddEntrySwipe(() => ({ sheet: sheet.current, backdrop: backdrop.current }), close);
  useEffect(() => () => swipe.current?.stop(), []);
  function editStart(event: React.PointerEvent<HTMLDivElement>) {
    if (!event.isPrimary || event.button !== 0 || editDrag.current || !sheet.current) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    sheet.current.style.transition = "none";
    editDrag.current = { id: event.pointerId, state: startDrag(event.clientY, snap, event.timeStamp) };
  }
  function editMove(event: React.PointerEvent<HTMLDivElement>) {
    const drag = editDrag.current;
    if (!drag || drag.id !== event.pointerId || !sheet.current) return;
    drag.state = moveDrag(drag.state, event.clientY, event.timeStamp);
    const offset = drag.state.offsetY;
    sheet.current.style.transform = `translateY(${snap === "expanded" && offset < 0 ? offset * 0.2 : offset}px)`;
    if (backdrop.current) backdrop.current.style.opacity = String(Math.max(0, 1 - Math.max(0, offset) / sheet.current.offsetHeight));
  }
  function editEnd(event: React.PointerEvent<HTMLDivElement>, cancelled = false) {
    const drag = editDrag.current;
    if (!drag || drag.id !== event.pointerId || !sheet.current) return;
    editDrag.current = null;
    const result = cancelled ? { action: "snap" as const, to: snap } : endDrag(drag.state);
    if (result.action === "dismiss") { close(); return; }
    setSnap(result.to);
    sheet.current.style.transition = matchMedia("(prefers-reduced-motion: reduce)").matches ? "none" : "transform 200ms cubic-bezier(0.32, 0.72, 0, 1)";
    sheet.current.style.transform = "";
    if (backdrop.current) backdrop.current.style.opacity = "";
  }
  const store = useFinancial();
  const [date, setDate] = useState(() => { if (entry) return entry.date; const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; });
  const [description, setDescription] = useState(entry?.description ?? "");
  const [direction, setDirection] = useState<Direction>(entry?.direction ?? "O");
  const [tag, setTag] = useState(entry?.tag ?? "");
  const [amount, setAmount] = useState(entry ? String(entry.amount) : "");
  const [splits, setSplits] = useState<{ tag: string; amount: string }[]>([]);
  const [error, setError] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  function save() {
    if (!store) return;
    const result = entryAmount.validate(amount);
    if ("error" in result) { setError(result.error); return; }
    if (!isValidTag(tag, direction, store.categories) || !date) { setError("Choose a date and tag and enter an amount."); return; }
    const legs = [{ date, description, direction, tag, amount: result.value }];
    for (const split of splits) {
      const value = entryAmount.validate(split.amount);
      if ("error" in value || !isValidTag(split.tag, direction, store.categories)) { setError("Choose a tag and valid amount for every split."); return; }
      legs.push({ date, description: "^^", direction, tag: split.tag, amount: value.value });
    }
    const submission = entry ? store.submitUpdateEntry(entry.id, legs[0]) : store.submitAddEntry(splits.length ? legs : legs[0]);
    if (submission.accepted) close(); else setError(submission.error ?? "Could not save this entry.");
  }
  return <Dialog.Root open onOpenChange={open => { if (!open) close(); }}><Dialog.Portal><Dialog.Overlay ref={backdrop} className="overlay" /><Dialog.Content ref={sheet} className={`settings entry-sheet ${entry ? `entry-edit ${snap}` : ""}`} onCloseAutoFocus={event => event.preventDefault()} onKeyDown={event => { if (!confirmDelete && (event.ctrlKey || event.metaKey) && !event.shiftKey && !event.nativeEvent.isComposing && event.key === "Enter") { event.preventDefault(); save(); } }}>
    {confirmDelete && entry ? <>
      <Dialog.Title>Delete entry</Dialog.Title><Dialog.Description>Delete this entry?</Dialog.Description>
      {error && <p role="alert">{error}</p>}
      <button type="button" onClick={() => setConfirmDelete(false)}>Cancel</button>
      <button type="button" onClick={() => { const result = store?.submitDeleteEntry(entry.id); if (result?.accepted) close(); else setError(result?.error ?? "Could not delete this entry."); }}>Delete</button>
    </> : <>
    {!entry && <div className="entry-drag-handle" aria-label="Drag to dismiss" onPointerDown={event => swipe.current?.start(event as unknown as PointerEvent)} onPointerMove={event => swipe.current?.move(event as unknown as PointerEvent)} onPointerUp={event => swipe.current?.release(event as unknown as PointerEvent)} onPointerCancel={event => swipe.current?.cancel(event as unknown as PointerEvent)} onLostPointerCapture={event => swipe.current?.cancel(event as unknown as PointerEvent)}><span /></div>}
    {entry && <div className="entry-drag-handle" aria-label="Drag to resize or dismiss" onPointerDown={editStart} onPointerMove={editMove} onPointerUp={event => editEnd(event)} onPointerCancel={event => editEnd(event, true)} onLostPointerCapture={event => editEnd(event, true)}><span /></div>}
    <Dialog.Title>{entry ? "Edit entry" : "Add entry"}</Dialog.Title><Dialog.Description className="muted">Record a transaction.</Dialog.Description>
    <label onClick={event => {
      const input = dateInput.current;
      if (!input || event.detail === 0 || (event.target === input && typeof input.showPicker !== "function")) return;
      event.preventDefault();
      input.focus();
      if (typeof input.showPicker === "function") input.showPicker(); else input.click();
    }}>Date <input ref={dateInput} type="date" value={date} onChange={event => setDate(event.target.value)} /></label>
    <label>Description <input value={description} onChange={event => setDescription(event.target.value)} /></label>
    <label>Direction <select value={direction} onChange={event => { setDirection(event.target.value as Direction); setTag(""); }}><option value="O">Outgoing</option><option value="I">Incoming</option></select></label>
    <TagPicker label="Tag" direction={direction} categories={store?.categories ?? {}} tag={tag} onChange={setTag} />
    <label>Amount <input inputMode="decimal" value={amount} onChange={event => setAmount(entryAmount.sanitize(event.target.value))} onBlur={() => { const resolved = entryAmount.resolve(amount); if (resolved.amount != null) setAmount(resolved.amount); }} /></label>
    {splits.map((split, index) => <div key={index}>
      <TagPicker label={`Split tag ${index + 2}`} direction={direction} categories={store?.categories ?? {}} tag={split.tag} onChange={tag => setSplits(old => old.map((leg, i) => i === index ? { ...leg, tag } : leg))} />
      <label>Split amount {index + 2}<input aria-label={`Split amount ${index + 2}`} value={split.amount} onChange={event => setSplits(old => old.map((leg, i) => i === index ? { ...leg, amount: entryAmount.sanitize(event.target.value) } : leg))} /></label>
      <button type="button" onClick={() => setSplits(old => old.filter((_, i) => i !== index))}>Remove split {index + 2}</button>
    </div>)}
    {!entry && <button type="button" onClick={() => setSplits(old => [...old, { tag: "", amount: "" }])}>Add split</button>}
    {error && <p role="alert">{error}</p>}
    <button type="button" onClick={close}>Cancel</button><button type="button" onClick={save}>Save</button>
    {entry && <button type="button" onClick={() => { setError(""); setConfirmDelete(true); }}>Delete entry</button>}
    </>}
  </Dialog.Content></Dialog.Portal></Dialog.Root>;
}

function DeleteEntries({ close, payload }: { close: () => void; payload: unknown }) {
  const store = useFinancial();
  const [error, setError] = useState("");
  const { entries, onAccepted } = payload as { entries: Entry[]; onAccepted: () => void };
  return <Dialog.Root open onOpenChange={open => { if (!open) close(); }}><Dialog.Portal>
    <Dialog.Overlay className="overlay" /><Dialog.Content className="settings" onCloseAutoFocus={event => event.preventDefault()}>
      <Dialog.Title>Delete entries</Dialog.Title><Dialog.Description>Delete {entries.length} selected entries?</Dialog.Description>
      {error && <p role="alert">{error}</p>}
      <button type="button" onClick={close}>Cancel</button>
      <button type="button" onClick={() => { const result = store?.submitDeleteEntries(entries.map(entry => entry.id)); if (result?.accepted) { onAccepted(); close(); } else setError(result?.error ?? "Could not delete these entries."); }}>Delete</button>
    </Dialog.Content></Dialog.Portal></Dialog.Root>;
}

function DeleteEntry({ close, payload }: { close: () => void; payload: unknown }) {
  const store = useFinancial();
  const [error, setError] = useState("");
  const entry = payload as Entry;
  return <Dialog.Root open onOpenChange={open => { if (!open) close(); }}><Dialog.Portal>
    <Dialog.Overlay className="overlay" /><Dialog.Content className="settings" onCloseAutoFocus={event => event.preventDefault()}>
      <Dialog.Title>Delete entry</Dialog.Title><Dialog.Description>Delete this entry?</Dialog.Description>
      {error && <p role="alert">{error}</p>}
      <button type="button" onClick={close}>Cancel</button>
      <button type="button" onClick={() => { const result = store?.submitDeleteEntry(entry.id); if (result?.accepted) close(); else setError(result?.error ?? "Could not delete this entry."); }}>Delete</button>
    </Dialog.Content></Dialog.Portal></Dialog.Root>;
}

function CommandMenu({ close }: { close: () => void }) {
  const { commands } = useShell();
  const [query, setQuery] = useState("");
  const filtered = commands.filter(command => [command.label, ...(command.keywords ?? [])].join(" ").toLowerCase().includes(query.toLowerCase().trim()));
  return <Dialog.Root open onOpenChange={open => { if (!open) close(); }}>
    <Dialog.Portal><Dialog.Overlay className="overlay" /><Dialog.Content className="settings" onCloseAutoFocus={event => event.preventDefault()} onKeyDown={event => {
      if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
      const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>("button:not(:disabled)"));
      if (!buttons.length) return;
      event.preventDefault();
      const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
      const next = index < 0 ? (event.key === "ArrowDown" ? 0 : buttons.length - 1) : (index + (event.key === "ArrowDown" ? 1 : -1) + buttons.length) % buttons.length;
      buttons[next].focus();
    }}>
      <Dialog.Title>Command menu</Dialog.Title>
      <Dialog.Description className="muted">Search actions and navigation.</Dialog.Description>
      <input aria-label="Search commands" value={query} onChange={event => setQuery(event.target.value)} onKeyDown={event => { if (event.key === "Enter") { event.preventDefault(); event.currentTarget.parentElement?.querySelector<HTMLButtonElement>("button:not(:disabled)")?.click(); } }} autoFocus />
      {filtered.map(command => <button key={command.id} type="button" disabled={command.available === false} title={command.unavailableReason} onClick={() => { close(); requestAnimationFrame(() => command.run()); }}>{command.label}</button>)}
      {filtered.length === 0 && <p>No commands found.</p>}
    </Dialog.Content></Dialog.Portal>
  </Dialog.Root>;
}

export function CommandMenuButton() {
  const { activeOverlay, openOverlay } = useShell();
  return <button className="icon-button" aria-label="Command menu" disabled={!!activeOverlay} onClick={() => openOverlay("command-menu")}>⌘</button>;
}

export function AddEntryButton() {
  const { activeOverlay, openOverlay, selectionMode } = useShell() as ReturnType<typeof useShell> & { selectionMode?: boolean };
  const store = useFinancial();
  return <button className="add-launcher" aria-label="Add entry" disabled={!!activeOverlay || !!selectionMode || !store || store.loading || !!store.error} onClick={() => openOverlay("add-entry")}>+</button>;
}

export function TransactionsFeature() {
  const { registerOverlay, registerCommands, openOverlay, activeOverlay, selectionMode } = useShell() as ReturnType<typeof useShell> & { selectionMode?: boolean };
  const router = useRouter();
  const store = useFinancial();
  useEffect(() => registerOverlay("command-menu", CommandMenu), [registerOverlay]);
  useEffect(() => registerOverlay("add-entry", EntryForm), [registerOverlay]);
  useEffect(() => registerOverlay("edit-entry", EntryForm), [registerOverlay]);
  useEffect(() => registerOverlay("delete-entry", DeleteEntry), [registerOverlay]);
  useEffect(() => registerOverlay("delete-entries", DeleteEntries), [registerOverlay]);
  useEffect(() => registerCommands("transactions", [
    { id: "home", label: "Home", keywords: ["go", "overview"], run: () => router.push("/") },
    { id: "add-entry", label: "Add entry", keywords: ["new", "transaction", "shift n"], available: !!store && !store.loading && !store.error && !selectionMode, unavailableReason: store?.error ? "Resolve the data loading error first." : selectionMode ? "Exit bulk selection to add an Entry." : "Wait for data to load.", run: () => openOverlay("add-entry") },
  ]), [registerCommands, router, openOverlay, store, store?.loading, store?.error, selectionMode]);
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const target = event.target;
      if (activeOverlay || event.isComposing || (target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)))) return;
      if ((event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === "k") {
        event.preventDefault();
        openOverlay("command-menu");
        return;
      }
      if (!event.ctrlKey && !event.metaKey && !event.altKey && event.shiftKey && event.key.toLowerCase() === "n" && store && !store.loading && !store.error && !selectionMode) {
        const prefix = process.env.NEXT_PUBLIC_STORAGE_MODE === "fixture-svelte" ? "" : "next_";
        try { if (localStorage.getItem(prefix + "ms_character_shortcuts") === "false") return; } catch { /* Default to enabled when storage is unavailable. */ }
        event.preventDefault();
        openOverlay("add-entry");
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [activeOverlay, openOverlay, store, selectionMode]);
  return null;
}




