"use client";
import { useEffect, useRef, useState } from "react";
import splitStyles from "./split-entry.module.css";
import "./forms.css";
import "./bulk-selection.css";
import "./command-menu.css";
import { usePathname, useRouter } from "next/navigation";
import { characterShortcutsEnabled, HelpButton, ShortcutHelp, useCharacterShortcuts } from "./shortcuts";
import * as Dialog from "@radix-ui/react-dialog";
import { Plus, Search } from "lucide-react";
import { useShell } from "../lib/shell-contract";
import { useFinancial } from "../lib/financial";
import { entryAmount } from "../../frontend/src/lib/amountField";
import { getMainCategory } from "../../frontend/src/lib/domain";
import { createEntryWorkflow } from "../../frontend/src/lib/entryWorkflow";
import { CATEGORY_ORDER, resolveCategoryStyle } from "../../frontend/src/lib/theme";
import type {
  Direction,
  Entry,
  CategoryMap,
} from "../../frontend/src/lib/types";
import { createAddEntrySwipe } from "../../frontend/src/components/entry/addEntrySwipe";
import {
  startDrag,
  moveDrag,
  endDrag,
  type DragState,
  type Snap,
} from "../../frontend/src/lib/dragGesture";

function TagPicker({
  label,
  direction,
  categories,
  tag,
  onChange,
}: {
  label: string;
  direction: Direction;
  categories: CategoryMap;
  tag: string;
  onChange: (tag: string) => void;
}) {
  const [active, setActive] = useState(() =>
    direction === "O" && tag ? getMainCategory(tag, categories) : "",
  );
  const previousDirection = useRef(direction);
  useEffect(() => {
    if (previousDirection.current !== direction) {
      setActive("");
      previousDirection.current = direction;
    }
  }, [direction]);
  const ordered = [
    ...CATEGORY_ORDER.filter((key) => key in categories),
    ...Object.keys(categories).filter(
      (key) => !CATEGORY_ORDER.includes(key as (typeof CATEGORY_ORDER)[number]),
    ),
  ];
  const move = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (
      !["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)
    )
      return;
    const buttons = Array.from(
      event.currentTarget.querySelectorAll<HTMLButtonElement>("button"),
    );
    const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (index < 0 || !buttons.length) return;
    event.preventDefault();
    const delta = event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 1;
    buttons[(index + delta + buttons.length) % buttons.length].focus();
  };
  return (
    <fieldset className="tag-picker" aria-label={label}>
      <legend>{label}</legend>
      <div
        role="group"
        aria-label="Category"
        className="tag-choices"
        onKeyDown={move}
      >
        {(direction === "O" && active ? [active] : ordered).map((category) => (
          <button
            type="button"
            key={category}
            style={{ '--tag-color': resolveCategoryStyle(category).color, '--tag-soft': resolveCategoryStyle(category).soft, '--tag-dark-color': resolveCategoryStyle(category).darkColor, '--tag-dark-soft': resolveCategoryStyle(category).darkSoft } as React.CSSProperties}
            aria-pressed={tag === category}
            onClick={() => {
              if (direction === "O" && active === category) setActive("");
              else {
                if (direction === "O") setActive(category);
                onChange(category);
              }
            }}
          >
            {category}
          </button>
        ))}
      </div>
      {direction === "O" && active && (
        <div
          role="group"
          aria-label="Optional Subcategory"
          className="tag-choices"
          onKeyDown={move}
        >
          {(categories[active] ?? []).map((sub) => (
            <button
              type="button"
              key={sub}
              style={{ '--tag-color': resolveCategoryStyle(active).color, '--tag-soft': resolveCategoryStyle(active).soft, '--tag-dark-color': resolveCategoryStyle(active).darkColor, '--tag-dark-soft': resolveCategoryStyle(active).darkSoft } as React.CSSProperties}
              aria-pressed={tag === sub}
              onClick={() => onChange(sub)}
            >
              {sub}
            </button>
          ))}
        </div>
      )}
    </fieldset>
  );
}

function EntryForm({
  close,
  payload,
}: {
  close: () => void;
  payload?: unknown;
}) {
  const entry =
    payload && typeof payload === "object" && "id" in payload
      ? (payload as Entry)
      : undefined;
  const addOrigin =
    !entry && payload && typeof payload === "object"
      ? (payload as {
          source?: "pointer" | "pull";
          initialPull?: number;
          velocity?: number;
          touch?: boolean;
          keyboard?: boolean;
        })
      : undefined;
  const keyboard = !!addOrigin?.keyboard;
  const dateInput = useRef<HTMLInputElement>(null);
  const deleteButton = useRef<HTMLButtonElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const backdrop = useRef<HTMLDivElement>(null);
  const swipe = useRef<ReturnType<typeof createAddEntrySwipe> | null>(null);
  const editDrag = useRef<{ id: number; state: DragState } | null>(null);
  const [snap, setSnap] = useState<Snap>("default");
  const interaction = useRef<"pointer" | "keyboard">(
    addOrigin?.source ? "pointer" : "keyboard",
  );
  const closing = useRef<number | null>(null);
  const openingFrames = useRef<number[]>([]);
  function stopOpening() {
    openingFrames.current.forEach(cancelAnimationFrame);
    openingFrames.current = [];
  }
  function requestClose() {
    if (
      entry ||
      interaction.current !== "pointer" ||
      !sheet.current ||
      !backdrop.current
    ) {
      close();
      return;
    }
    if (closing.current !== null) return;
    stopOpening();
    sheet.current.style.pointerEvents = "none";
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const duration = reduced ? 80 : 250;
    sheet.current.style.transition = reduced
      ? `opacity ${duration}ms cubic-bezier(.23,1,.32,1)`
      : `transform ${duration}ms cubic-bezier(.23,1,.32,1)`;
    backdrop.current.style.transition = `opacity ${duration}ms cubic-bezier(.23,1,.32,1)`;
    if (reduced) sheet.current.style.opacity = "0";
    else sheet.current.style.transform = "translateY(100%)";
    backdrop.current.style.opacity = "0";
    closing.current = window.setTimeout(close, duration);
  }
  useEffect(
    () => () => {
      stopOpening();
      if (closing.current !== null) clearTimeout(closing.current);
    },
    [],
  );
  function startOpeningMotion() {
    if (entry || !addOrigin?.source || !sheet.current || !backdrop.current)
      return;
    const node = sheet.current,
      overlay = backdrop.current;
    const height = node.offsetHeight || 1;
    const pull =
      addOrigin.source === "pull"
        ? Math.min(height, addOrigin.initialPull ?? 0)
        : 0;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    node.style.transition = "none";
    overlay.style.transition = "none";
    if (reduced && addOrigin.source === "pointer") node.style.opacity = "0";
    else {
      const restingTop = node.getBoundingClientRect().top;
      node.style.transform = `translateY(${window.innerHeight - pull - restingTop}px)`;
    }
    overlay.style.opacity = String(pull / height);
    let second = 0;
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => {
        const duration =
          addOrigin.source === "pull"
            ? reduced
              ? 65
              : Math.max(
                  120,
                  Math.min(
                    250,
                    (height - pull) / Math.max(0.4, addOrigin.velocity ?? 0),
                  ),
                )
            : reduced
              ? 80
              : 250;
        node.style.transition = `${reduced && addOrigin.source === "pointer" ? "opacity" : "transform"} ${duration}ms cubic-bezier(.23,1,.32,1)`;
        overlay.style.transition = `opacity ${duration}ms cubic-bezier(.23,1,.32,1)`;
        node.style.transform = "translateY(0px)";
        node.style.opacity = "1";
        overlay.style.opacity = "1";
      });
      openingFrames.current.push(second);
    });
    openingFrames.current.push(first);
  }
  if (!swipe.current)
    swipe.current = createAddEntrySwipe(
      () => ({ sheet: sheet.current, backdrop: backdrop.current }),
      close,
    );
  useEffect(() => () => swipe.current?.stop(), []);
  function editStart(event: React.PointerEvent<HTMLDivElement>) {
    if (
      !event.isPrimary ||
      event.button !== 0 ||
      editDrag.current ||
      !sheet.current
    )
      return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    sheet.current.style.transition = "none";
    editDrag.current = {
      id: event.pointerId,
      state: startDrag(event.clientY, snap, event.timeStamp),
    };
  }
  function editMove(event: React.PointerEvent<HTMLDivElement>) {
    const drag = editDrag.current;
    if (!drag || drag.id !== event.pointerId || !sheet.current) return;
    drag.state = moveDrag(drag.state, event.clientY, event.timeStamp);
    const offset = drag.state.offsetY;
    sheet.current.style.transform = `translateY(${snap === "expanded" && offset < 0 ? offset * 0.2 : offset}px)`;
    if (backdrop.current)
      backdrop.current.style.opacity = String(
        Math.max(0, 1 - Math.max(0, offset) / sheet.current.offsetHeight),
      );
  }
  function editEnd(
    event: React.PointerEvent<HTMLDivElement>,
    cancelled = false,
  ) {
    const drag = editDrag.current;
    if (!drag || drag.id !== event.pointerId || !sheet.current) return;
    editDrag.current = null;
    const result = cancelled
      ? { action: "snap" as const, to: snap }
      : endDrag(drag.state);
    if (result.action === "dismiss") {
      close();
      return;
    }
    setSnap(result.to);
    sheet.current.style.transition = matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches
      ? "none"
      : "transform 200ms cubic-bezier(0.32, 0.72, 0, 1)";
    sheet.current.style.transform = "";
    if (backdrop.current) backdrop.current.style.opacity = "";
  }
  const store = useFinancial();
  const categories = useRef<CategoryMap>({});
  categories.current = store?.categories ?? {};
  const [form] = useState(() => {
    const workflow = createEntryWorkflow(() => categories.current);
    workflow.reset(entry);
    return workflow;
  });
  const [, render] = useState(0);
  function update(change: () => void) {
    change();
    render((value) => value + 1);
  }
  const { date, direction, description } = form;
  const [activeLeg, setActiveLeg] = useState(0);
  const [legKeys, setLegKeys] = useState([0]);
  const nextLegKey = useRef(1);
  const rail = useRef<HTMLDivElement>(null);
  const legAmounts = useRef<(HTMLInputElement | null)[]>([]);
  function selectLeg(index: number, focus = false) {
    setActiveLeg(index);
    const container = rail.current;
    const panel = container?.children[index] as HTMLElement | undefined;
    if (container && panel) {
      container.scrollTo({ left: panel.offsetLeft, behavior: "instant" });
    }
    if (focus) requestAnimationFrame(() => legAmounts.current[index]?.focus());
  }
  const [error, setError] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const saveAccepted = useRef(false);
  function save() {
    if (!store || saveAccepted.current) return;
    if (!date || form.saveDisabled) {
      setError(form.saveDisabledReason ?? "Choose a date.");
      return;
    }
    const mutation = form.buildMutation(entry?.id);
    const submission =
      mutation.type === "edit"
        ? store.submitUpdateEntry(mutation.id, mutation.patch)
        : store.submitAddEntry(mutation.payload);
    if (submission.accepted) {
      saveAccepted.current = true;
      requestClose();
    }
    else setError(submission.error ?? "Could not save this entry.");
  }
  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open) requestClose();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay ref={backdrop} className="overlay" />
        <Dialog.Content
          ref={sheet}
          data-entry-motion={addOrigin?.source}
          onPointerDownCapture={() => { interaction.current = 'pointer'; }}
          onKeyDownCapture={() => { interaction.current = 'keyboard'; if (closing.current !== null) { clearTimeout(closing.current); closing.current = null; close(); } }}
          className={`settings entry-sheet ${entry ? `entry-edit ${snap}` : ""}`}
          onCloseAutoFocus={(event) => event.preventDefault()}
          onOpenAutoFocus={(event) => { startOpeningMotion(); if (addOrigin?.touch || addOrigin?.source === "pull") { event.preventDefault(); sheet.current?.focus(); } }}
          onKeyDown={(event) => {
            if (
              !confirmDelete &&
              (event.ctrlKey || event.metaKey) &&
              !event.shiftKey &&
              !event.nativeEvent.isComposing &&
              event.key === "Enter"
            ) {
              event.preventDefault();
              save();
            }
          }}
        >
          {confirmDelete && entry ? (
            <>
              <Dialog.Title>Delete entry</Dialog.Title>
              <Dialog.Description>Delete this entry?</Dialog.Description>
              {error && <p role="alert">{error}</p>}
              <button type="button" onClick={() => { setConfirmDelete(false); requestAnimationFrame(() => deleteButton.current?.focus()); }}>
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const result = store?.submitDeleteEntry(entry.id);
                  if (result?.accepted) close();
                  else
                    setError(result?.error ?? "Could not delete this entry.");
                }}
              >
                Delete
              </button>
            </>
          ) : (
            <>
              {!entry && (
                <div
                  className="entry-drag-handle"
                  aria-label="Drag to dismiss"
                  onPointerDown={(event) => {
                    stopOpening(); swipe.current?.start(event as unknown as PointerEvent);
                  }}
                  onPointerMove={(event) =>
                    swipe.current?.move(event as unknown as PointerEvent)
                  }
                  onPointerUp={(event) =>
                    swipe.current?.release(event as unknown as PointerEvent)
                  }
                  onPointerCancel={(event) =>
                    swipe.current?.cancel(event as unknown as PointerEvent)
                  }
                  onLostPointerCapture={(event) =>
                    swipe.current?.cancel(event as unknown as PointerEvent)
                  }
                >
                  <span />
                </div>
              )}
              {entry && (
                <div
                  className="entry-drag-handle"
                  aria-label="Drag to resize or dismiss"
                  onPointerDown={editStart}
                  onPointerMove={editMove}
                  onPointerUp={(event) => editEnd(event)}
                  onPointerCancel={(event) => editEnd(event, true)}
                  onLostPointerCapture={(event) => editEnd(event, true)}
                >
                  <span />
                </div>
              )}
              <div className="form-sheet-header">
                <button type="button" onClick={requestClose}>Cancel</button>
                <Dialog.Title>{entry ? "Edit entry" : "Add entry"}</Dialog.Title>
                <button type="button" onClick={save} disabled={!date || form.saveDisabled} aria-describedby={!date || form.saveDisabled ? "entry-save-reason" : undefined}>Save</button>
              </div>
              <Dialog.Description className="form-sheet-description">Record a transaction.</Dialog.Description>
              <div className="form-sheet-body">
              <div className="form-sheet-help"><HelpButton context="Entry" /></div>
              {error && <p role="alert">{error}</p>}
              {(!date || form.saveDisabled) && <p id="entry-save-reason" className="form-save-reason">{!date ? "Choose a date." : form.saveDisabledReason}</p>}
              <div className="entry-sheet-grid">
              <div className="entry-sheet-primary">
              <fieldset className="direction-segments">
                <legend>Direction</legend>
                {([['O', 'Outgoing'], ['I', 'Incoming']] as const).map(([value, label]) => (
                  <button key={value} type="button" aria-pressed={direction === value}
                    onClick={() => {
                      if (direction !== value) setLegKeys([nextLegKey.current++]);
                      update(() => form.setDirection(value));
                      selectLeg(0);
                    }}>{label}</button>
                ))}
              </fieldset>
              <div className={`leg-rail ${splitStyles.rail} ${form.split.legs.length > 1 ? splitStyles.multiple : ''}`} ref={rail} onScroll={(event) => {
                const element = event.currentTarget;
                const left = element.getBoundingClientRect().left;
                const panels = Array.from(element.children);
                const nearest = panels.reduce((best, panel, index) =>
                  Math.abs(panel.getBoundingClientRect().left - left) < Math.abs(panels[best].getBoundingClientRect().left - left) ? index : best, 0);
                setActiveLeg(nearest);
              }}>
                {form.split.legs.map((leg, index) => <section className={`leg-panel ${splitStyles.panel}`} key={legKeys[index]} aria-label={`Leg ${index + 1}`}>
                  {form.split.legs.length > 1 && <div className={splitStyles.legHeading}>Leg {index + 1} of {form.split.legs.length}</div>}
                  <label className="amount-field">
                    <span>{index === 0 ? 'Amount' : `Split amount ${index + 1}`}</span>
                    <span className="amount-value"><span aria-hidden="true">{store?.config.currency ?? '\u20b1'}</span>
                    <input ref={(element) => { legAmounts.current[index] = element; }} inputMode="decimal" autoFocus={keyboard && index === 0} aria-label={index === 0 ? 'Amount' : `Split amount ${index + 1}`}
                      value={leg.amount} placeholder="0.00"
                      onChange={(event) => update(() => form.updateLeg(index, { amount: entryAmount.sanitize(event.target.value), error: undefined }))}
                      onBlur={() => { const resolved = entryAmount.resolve(leg.amount); if (resolved.amount != null) update(() => form.updateLeg(index, { amount: resolved.amount! })); }} />
                    </span>
                  </label>
                  <TagPicker label={index === 0 ? 'Tag' : `Split tag ${index + 1}`}
                    direction={direction} categories={categories.current} tag={leg.tag}
                    onChange={(tag) => update(() => form.updateLeg(index, { tag }))} />
                  {form.split.legs.length > 1 && <button className={splitStyles.remove} aria-label={`Remove split ${index + 1}`} type="button" onClick={() => {
                    setLegKeys(legKeys.filter((_, legIndex) => legIndex !== index));
                    update(() => form.removeLeg(index));
                    requestAnimationFrame(() => selectLeg(Math.max(0, index - 1), true));
                  }}>Remove</button>}
                </section>)}
              </div>
              {!entry && <div className={splitStyles.actions}>
                {form.split.legs.length > 1 && <>
                  <span className={splitStyles.count}>{form.split.legs.length} legs</span>
                  <nav className={`leg-navigation ${splitStyles.navigation}`} aria-label="Split legs">
                    {form.split.legs.map((_, index) => <button key={index} type="button"
                      aria-current={activeLeg === index ? 'true' : undefined}
                      onClick={() => selectLeg(index)}>Leg {index + 1}</button>)}
                  </nav>
                </>}
                <button className={splitStyles.add} aria-label="Add split" type="button" onClick={() => {
                const next = form.split.legs.length;
                setLegKeys([...legKeys, nextLegKey.current++]);
                update(() => form.addLeg());
                setActiveLeg(next);
                requestAnimationFrame(() => selectLeg(next, true));
              }}><span aria-hidden="true">+</span> {form.split.legs.length === 1 ? 'Split entry' : 'Add leg'}</button>
              </div>}
              </div>
              <div className="entry-details">
                <label>Description <input placeholder={direction === "I" ? "e.g. weekly allowance" : "e.g. lunch at canteen"} value={description} onChange={(event) => update(() => { form.description = event.target.value; })} /></label>
                <label onClick={(event) => {
                  const input = dateInput.current;
                  if (!input || event.detail === 0 || (event.target === input && typeof input.showPicker !== 'function')) return;
                  event.preventDefault(); input.focus();
                  if (typeof input.showPicker === 'function') input.showPicker(); else input.click();
                }}>Date <input ref={dateInput} type="date" value={date} onChange={(event) => update(() => { form.date = event.target.value; })} /></label>
              </div>
              </div>
              {entry && (
                <button
                  ref={deleteButton}
                  className="form-delete"
                  type="button"
                  onClick={() => {
                    setError("");
                    setConfirmDelete(true);
                  }}
                >
                  Delete entry
                </button>
              )}
              </div>
            </>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function DeleteEntries({
  close,
  payload,
}: {
  close: () => void;
  payload: unknown;
}) {
  const store = useFinancial();
  const [error, setError] = useState("");
  const { entries, onAccepted } = payload as {
    entries: Entry[];
    onAccepted: () => void;
  };
  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="overlay" />
        <Dialog.Content
          className="settings bulk-confirm"
          onCloseAutoFocus={(event) => event.preventDefault()}
        >
          <div className="bulk-confirm-handle" aria-hidden="true" />
          <Dialog.Title aria-label="Delete entries">Delete {entries.length} {entries.length === 1 ? "entry" : "entries"}?</Dialog.Title>
          <Dialog.Description>
            This action cannot be undone. The selected {entries.length === 1 ? "entry" : "entries"} will be permanently removed.
          </Dialog.Description>
          {error && <p role="alert">{error}</p>}
          <div className="bulk-confirm-actions">
            <button
              type="button"
              aria-label="Delete"
              onClick={() => {
                const result = store?.submitDeleteEntries(
                  entries.map((entry) => entry.id),
                );
                if (result?.accepted) {
                  onAccepted();
                  close();
                } else
                  setError(result?.error ?? "Could not delete these entries.");
              }}
            >
              Delete {entries.length === 1 ? "entry" : `${entries.length} entries`}
            </button>
            <button type="button" onClick={close}>Cancel</button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function DeleteEntry({
  close,
  payload,
}: {
  close: () => void;
  payload: unknown;
}) {
  const store = useFinancial();
  const [error, setError] = useState("");
  const entry = payload as Entry;
  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="overlay" />
        <Dialog.Content
          className="settings"
          onCloseAutoFocus={(event) => event.preventDefault()}
        >
          <Dialog.Title>Delete entry</Dialog.Title>
          <Dialog.Description>Delete this entry?</Dialog.Description>
          {error && <p role="alert">{error}</p>}
          <button type="button" onClick={close}>
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              const result = store?.submitDeleteEntry(entry.id);
              if (result?.accepted) close();
              else setError(result?.error ?? "Could not delete this entry.");
            }}
          >
            Delete
          </button>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function CommandMenu({ close }: { close: () => void }) {
  const { commands } = useShell();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const filtered = ["Actions", "Navigation", "Sync"].flatMap((name) =>
    commands.filter(
      (command) =>
        command.group === name &&
        [command.label, ...(command.keywords ?? [])]
          .join(" ")
          .toLowerCase()
          .includes(query.toLowerCase().trim()),
    ),
  );
  const selected = Math.min(active, Math.max(0, filtered.length - 1));
  function invoke(command: (typeof commands)[number]) {
    if (command.available === false) return;
    close();
    requestAnimationFrame(() => command.run());
  }
  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="overlay" />
        <Dialog.Content
          className="command-menu"
          onCloseAutoFocus={(event) => event.preventDefault()}
        >
          <div className="command-menu-heading">
            <Dialog.Title>Command menu</Dialog.Title>
            <Dialog.Close className="command-menu-close" aria-label="Close command menu">×</Dialog.Close>
          </div>
          <Dialog.Description className="command-menu-description">
            Find an action or destination. Ctrl/Cmd+K opens this menu.
          </Dialog.Description>
          <input
            role="combobox"
            aria-label="Search commands"
            placeholder="Search commands…"
            className="command-menu-search"
            aria-expanded="true"
            aria-controls="command-options"
            aria-activedescendant={
              filtered[selected]
                ? `command-${filtered[selected].id}`
                : undefined
            }
            autoComplete="off"
            value={query}
            autoFocus
            onChange={(event) => {
              setQuery(event.target.value);
              setActive(0);
            }}
            onKeyDown={(event) => {
              if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                event.preventDefault();
                if (filtered.length)
                  setActive(
                    (selected +
                      (event.key === "ArrowDown" ? 1 : -1) +
                      filtered.length) %
                      filtered.length,
                  );
              }
              if (event.key === "Enter") {
                event.preventDefault();
                if (filtered[selected]) invoke(filtered[selected]);
              }
            }}
          />
          <div id="command-options" role="listbox" aria-label="Commands" className="command-menu-list">
            {["Actions", "Navigation", "Sync"].map((name) => {
              const items = filtered.filter(
                (command) => command.group === name,
              );
              return items.length ? (
                <div key={name} role="group" aria-label={name}>
                  <h3>{name}</h3>
                  {items.map((command) => (
                    <div
                      role="option"
                      id={`command-${command.id}`}
                      aria-selected={filtered[selected]?.id === command.id}
                      aria-disabled={command.available === false}
                      key={command.id}
                      onClick={() => invoke(command)}
                    >
                      <span>{command.label}</span>
                      {command.available === false &&
                        command.unavailableReason && (
                          <p>{command.unavailableReason}</p>
                        )}
                    </div>
                  ))}
                </div>
              ) : null;
            })}
          </div>
          {filtered.length === 0 && <p className="command-menu-empty" role="status">No commands found. Try another search.</p>}
          <p className="command-menu-help">↑ ↓ to navigate · Enter to choose · Esc to close</p>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export function CommandMenuButton() {
  const { activeOverlay, openOverlay } = useShell();
  return (
    <button
      className="icon-button"
      aria-label="Command menu"
      disabled={!!activeOverlay}
      onClick={() => openOverlay("command-menu")}
    >
      <Search size={16} aria-hidden="true" />
    </button>
  );
}

export function AddEntryButton() {
  const { activeOverlay, openOverlay, selectionMode } = useShell();
  const store = useFinancial();
  const preview = useRef<HTMLDivElement>(null),
    shade = useRef<HTMLDivElement>(null);
  const frame = useRef(0),
    distance = useRef(0),
    suppress = useRef(false);
  const drag = useRef<{
    id: number;
    x: number;
    y: number;
    origin: number;
    claimed: boolean;
    samples: { y: number; time: number }[];
  } | null>(null);
  const disabled =
    !!activeOverlay ||
    !!selectionMode ||
    !store ||
    store.loading ||
    !!store.error;
  function paint(value: number) {
    distance.current = value;
    if (!preview.current || !shade.current) return;
    preview.current.style.display = value > 0 ? "block" : "none";
    shade.current.style.display = value > 0 ? "block" : "none";
    preview.current.style.transform = `translateY(calc(100% - ${value}px))`;
    shade.current.style.opacity = String(
      Math.min(1, value / (preview.current.offsetHeight || 500)),
    );
  }
  function settle() {
    cancelAnimationFrame(frame.current);
    const from = distance.current,
      start = performance.now();
    const duration = matchMedia("(prefers-reduced-motion: reduce)").matches
      ? 65
      : 190;
    const step = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      paint(from * (1 - progress) ** 3);
      if (progress < 1) frame.current = requestAnimationFrame(step);
      else paint(0);
    };
    frame.current = requestAnimationFrame(step);
  }
  useEffect(() => {
    if (disabled) {
      drag.current = null;
      cancelAnimationFrame(frame.current);
      paint(0);
    }
  }, [disabled]);
  useEffect(() => {
    const media = matchMedia("(min-width: 1024px)");
    const cancel = () => {
      drag.current = null;
      cancelAnimationFrame(frame.current);
      paint(0);
    };
    media.addEventListener("change", cancel);
    return () => {
      media.removeEventListener("change", cancel);
      cancelAnimationFrame(frame.current);
    };
  }, []);
  if (selectionMode) return null;
  return (
    <>
      <div
        ref={shade}
        data-entry-preview-backdrop
        aria-hidden="true"
        inert
        className="overlay entry-preview-backdrop"
      />
      <div
        ref={preview}
        data-entry-preview
        aria-hidden="true"
        inert
        className="settings entry-sheet entry-preview"
      >
        <div className="entry-drag-handle">
          <span />
        </div>
        <h2>Add entry</h2>
        <p className="muted">Record a transaction.</p>
      </div>
      <button
        className="add-launcher"
        aria-label="Add entry"
        disabled={disabled}
        onPointerDown={(event) => {
          if (
            !event.isPrimary ||
            event.button !== 0 ||
            disabled ||
            matchMedia("(min-width: 1024px)").matches
          )
            return;
          suppress.current = false;
          cancelAnimationFrame(frame.current);
          event.currentTarget.setPointerCapture(event.pointerId);
          drag.current = {
            id: event.pointerId,
            x: event.clientX,
            y: event.clientY,
            origin: distance.current,
            claimed: false,
            samples: [{ y: event.clientY, time: event.timeStamp }],
          };
        }}
        onPointerMove={(event) => {
          const d = drag.current;
          if (!d || d.id !== event.pointerId) return;
          const dx = event.clientX - d.x,
            dy = event.clientY - d.y;
          if (!d.claimed && Math.max(Math.abs(dx), Math.abs(dy)) >= 8) {
            if (Math.abs(dx) >= Math.abs(dy) || (d.origin === 0 && dy >= 0)) {
              drag.current = null;
              settle();
              return;
            }
            d.claimed = true;
          }
          if (!d.claimed) return;
          paint(Math.max(0, d.origin - dy));
          d.samples.push({ y: event.clientY, time: event.timeStamp });
          while (
            d.samples.length > 2 &&
            event.timeStamp - d.samples[1].time > 100
          )
            d.samples.shift();
        }}
        onPointerUp={(event) => {
          const d = drag.current;
          if (!d || d.id !== event.pointerId) return;
          drag.current = null;
          if (!d.claimed) {
            settle();
            return;
          }
          suppress.current = true;
          setTimeout(() => {
            suppress.current = false;
          }, 400);
          const last = d.samples.at(-1)!,
            first =
              d.samples.find(
                (sample) => event.timeStamp - sample.time <= 100,
              ) ?? last;
          const speed =
              (first.y - last.y) / Math.max(1, event.timeStamp - first.time),
            pull = distance.current;
          if (pull >= 72 || (pull >= 32 && speed >= 0.55)) {
            paint(0);
            event.currentTarget.focus({ preventScroll: true });
            openOverlay(
              "add-entry",
              {
                source: "pull",
                initialPull: pull,
                velocity: speed,
                touch: true,
              },
              event.currentTarget,
            );
          } else settle();
        }}
        onPointerCancel={(event) => {
          if (drag.current?.id === event.pointerId) {
            drag.current = null;
            settle();
          }
        }}
        onLostPointerCapture={(event) => {
          if (drag.current?.id === event.pointerId) {
            drag.current = null;
            settle();
          }
        }}
        onClick={(event) => {
          if (suppress.current) {
            suppress.current = false;
            return;
          }
          cancelAnimationFrame(frame.current);
          paint(0);
          openOverlay(
            "add-entry",
            event.detail
              ? {
                  source: "pointer",
                  touch: matchMedia("(pointer: coarse)").matches,
                }
              : { keyboard: true },
            event.currentTarget,
          );
        }}
      >
        <Plus size={18} strokeWidth={2.6} aria-hidden="true" />
      </button>
    </>
  );
}

export function TransactionsFeature() {
  const {
    registerOverlay,
    registerCommands,
    openOverlay,
    activeOverlay,
    selectionMode,
  } = useShell() as ReturnType<typeof useShell> & { selectionMode?: boolean };
  const router = useRouter();
  const pathname = usePathname();
  const [characterShortcuts] = useCharacterShortcuts();
  const sequence = useRef(0);
  const sequenceContext = useRef("");
  const store = useFinancial();
  useEffect(() => {
    sequence.current = 0;
  }, [pathname, activeOverlay, selectionMode]);
  useEffect(
    () => registerOverlay("shortcut-help", ShortcutHelp),
    [registerOverlay],
  );
  useEffect(
    () => registerOverlay("command-menu", CommandMenu),
    [registerOverlay],
  );
  useEffect(() => registerOverlay("add-entry", EntryForm), [registerOverlay]);
  useEffect(() => registerOverlay("edit-entry", EntryForm), [registerOverlay]);
  useEffect(
    () => registerOverlay("delete-entry", DeleteEntry),
    [registerOverlay],
  );
  useEffect(
    () => registerOverlay("delete-entries", DeleteEntries),
    [registerOverlay],
  );
  useEffect(
    () =>
      registerCommands("transactions", [
        {
          id: "home",
          group: "Navigation",
          label: "Home",
          keywords: ["go", "overview"],
          run: () => router.push("/"),
        },
        {
          id: "add-entry",
          group: "Actions",
          label: "Add entry",
          keywords: ["new", "transaction", "shift n"],
          available:
            !!store && !store.loading && !store.error && !selectionMode,
          unavailableReason: store?.error
            ? "Resolve the data loading error first."
            : selectionMode
              ? "Exit bulk selection to add an Entry."
              : "Wait for data to load.",
          run: () => openOverlay("add-entry"),
        },
      ]),
    [
      registerCommands,
      router,
      openOverlay,
      store,
      store?.loading,
      store?.error,
      selectionMode,
    ],
  );
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const target = event.target;
      const context = window.location.pathname + window.location.search;
      if (context !== sequenceContext.current) {
        sequence.current = 0;
        sequenceContext.current = context;
      }
      if (
        activeOverlay ||
        event.isComposing ||
        event.keyCode === 229 ||
        (target instanceof HTMLElement &&
          (target.isContentEditable ||
            /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)))
      ) {
        sequence.current = 0;
        return;
      }
      if (
        (event.ctrlKey || event.metaKey) &&
        !event.altKey &&
        !event.shiftKey &&
        event.key.toLowerCase() === "k"
      ) {
        event.preventDefault();
        const focused = document.activeElement;
        const opener = focused instanceof HTMLElement && focused !== document.body && focused !== document.documentElement
          ? focused
          : document.querySelector<HTMLElement>('button[aria-label="Command menu"]');
        openOverlay("command-menu", undefined, opener);
        return;
      }
      if (
        !characterShortcutsEnabled(characterShortcuts) ||
        event.repeat ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey
      ) {
        sequence.current = 0;
        return;
      }
      if (event.key === "?") {
        event.preventDefault();
        sequence.current = 0;
        openOverlay("shortcut-help");
        return;
      }
      if (
        event.shiftKey &&
        event.key.toLowerCase() === "n" &&
        store &&
        !store.loading &&
        !store.error &&
        !selectionMode
      ) {
        event.preventDefault();
        sequence.current = 0;
        const focused = document.activeElement;
        const launcher = document.querySelector<HTMLElement>(".add-launcher");
        openOverlay(
          "add-entry",
          { keyboard: true },
          focused instanceof HTMLElement && focused !== document.body ? focused : launcher,
          launcher,
        );
        return;
      }
      if (event.shiftKey) {
        sequence.current = 0;
        return;
      }
      const key = event.key.toLowerCase();
      if (
        sequence.current &&
        Date.now() - sequence.current <= 1000 &&
        ["h", "e", "s"].includes(key)
      ) {
        sequence.current = 0;
        event.preventDefault();
        router.push(
          key === "h" ? "/" : key === "e" ? "/entries/" : "/summary/",
        );
        return;
      }
      sequence.current = key === "g" ? Date.now() : 0;
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [
    activeOverlay,
    openOverlay,
    store,
    selectionMode,
    characterShortcuts,
    router,
  ]);
  return null;
}
