"use client";
import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  characterShortcutsEnabled,
  HelpButton,
  ShortcutHelp,
  useCharacterShortcuts,
} from "./shortcuts";
import * as Dialog from "@radix-ui/react-dialog";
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
  const keyboard =
    !!payload && typeof payload === "object" && "keyboard" in payload;
  const entry = keyboard ? undefined : (payload as Entry | undefined);
  const dateInput = useRef<HTMLInputElement>(null);
  const deleteButton = useRef<HTMLButtonElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const backdrop = useRef<HTMLDivElement>(null);
  const swipe = useRef<ReturnType<typeof createAddEntrySwipe> | null>(null);
  const editDrag = useRef<{ id: number; state: DragState } | null>(null);
  const [snap, setSnap] = useState<Snap>("default");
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
  const rail = useRef<HTMLDivElement>(null);
  const legControls = useRef<(HTMLButtonElement | null)[]>([]);
  function selectLeg(index: number, focus = false) {
    setActiveLeg(index);
    const container = rail.current;
    if (container) container.scrollTo({ left: index * container.clientWidth, behavior: "instant" });
    if (focus) requestAnimationFrame(() => legControls.current[index]?.focus());
  }
  const [error, setError] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  function save() {
    if (!store) return;
    if (!date || form.saveDisabled) {
      setError(form.saveDisabledReason ?? "Choose a date.");
      return;
    }
    const mutation = form.buildMutation(entry?.id);
    const submission =
      mutation.type === "edit"
        ? store.submitUpdateEntry(mutation.id, mutation.patch)
        : store.submitAddEntry(mutation.payload);
    if (submission.accepted) close();
    else setError(submission.error ?? "Could not save this entry.");
  }
  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay ref={backdrop} className="overlay" />
        <Dialog.Content
          ref={sheet}
          className={`settings entry-sheet ${entry ? `entry-edit ${snap}` : ""}`}
          onCloseAutoFocus={(event) => event.preventDefault()}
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
                  onPointerDown={(event) =>
                    swipe.current?.start(event as unknown as PointerEvent)
                  }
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
              <Dialog.Title>{entry ? "Edit entry" : "Add entry"}</Dialog.Title>
              <Dialog.Description className="muted">
                Record a transaction.
              </Dialog.Description>
              <HelpButton context="Entry" />
              <fieldset className="direction-segments">
                <legend>Direction</legend>
                {([['O', 'Outgoing'], ['I', 'Incoming']] as const).map(([value, label]) => (
                  <button key={value} type="button" aria-pressed={direction === value}
                    onClick={() => { update(() => form.setDirection(value)); selectLeg(0); }}>{label}</button>
                ))}
              </fieldset>
              {form.split.legs.length > 1 && <nav className="leg-navigation" aria-label="Split legs">
                {form.split.legs.map((_, index) => <button key={index} type="button"
                  ref={(element) => { legControls.current[index] = element; }}
                  aria-current={activeLeg === index ? 'true' : undefined}
                  onClick={() => selectLeg(index)}>Leg {index + 1}</button>)}
              </nav>}
              <div className="leg-rail" ref={rail} onScroll={(event) => {
                const element = event.currentTarget;
                setActiveLeg(Math.round(element.scrollLeft / element.clientWidth));
              }}>
                {form.split.legs.map((leg, index) => <section className="leg-panel" key={index} aria-label={`Leg ${index + 1}`}>
                  <label className="amount-field">
                    <span>{index === 0 ? 'Amount' : `Split amount ${index + 1}`}</span>
                    <span className="amount-value"><span aria-hidden="true">{store?.config.currency ?? '\u20b1'}</span>
                    <input inputMode="decimal" autoFocus={keyboard && index === 0} aria-label={index === 0 ? 'Amount' : `Split amount ${index + 1}`}
                      value={leg.amount} placeholder="0.00"
                      onChange={(event) => update(() => form.updateLeg(index, { amount: entryAmount.sanitize(event.target.value), error: undefined }))}
                      onBlur={() => { const resolved = entryAmount.resolve(leg.amount); if (resolved.amount != null) update(() => form.updateLeg(index, { amount: resolved.amount! })); }} />
                    </span>
                  </label>
                  <TagPicker label={index === 0 ? 'Tag' : `Split tag ${index + 1}`}
                    direction={direction} categories={categories.current} tag={leg.tag}
                    onChange={(tag) => update(() => form.updateLeg(index, { tag }))} />
                  {index > 0 && <button type="button" onClick={() => {
                    update(() => form.removeLeg(index)); selectLeg(index - 1, true);
                  }}>Remove split {index + 1}</button>}
                </section>)}
              </div>
              {!entry && <button type="button" onClick={() => {
                const next = form.split.legs.length;
                update(() => form.addLeg());
                setActiveLeg(next);
                requestAnimationFrame(() => selectLeg(next, true));
              }}>Add split</button>}
              <div className="entry-details">
                <label>Description <input value={description} onChange={(event) => update(() => { form.description = event.target.value; })} /></label>
                <label onClick={(event) => {
                  const input = dateInput.current;
                  if (!input || event.detail === 0 || (event.target === input && typeof input.showPicker !== 'function')) return;
                  event.preventDefault(); input.focus();
                  if (typeof input.showPicker === 'function') input.showPicker(); else input.click();
                }}>Date <input ref={dateInput} type="date" value={date} onChange={(event) => update(() => { form.date = event.target.value; })} /></label>
              </div>
              {error && <p role="alert">{error}</p>}
              {(!date || form.saveDisabled) && <p id="entry-save-reason" className="muted">{!date ? "Choose a date." : form.saveDisabledReason}</p>}
              <button type="button" onClick={close}>
                Cancel
              </button>
              <button type="button" onClick={save} disabled={!date || form.saveDisabled} aria-describedby={!date || form.saveDisabled ? "entry-save-reason" : undefined}>
                Save
              </button>
              {entry && (
                <button
                  ref={deleteButton}
                  type="button"
                  onClick={() => {
                    setError("");
                    setConfirmDelete(true);
                  }}
                >
                  Delete entry
                </button>
              )}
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
          className="settings"
          onCloseAutoFocus={(event) => event.preventDefault()}
        >
          <Dialog.Title>Delete entries</Dialog.Title>
          <Dialog.Description>
            Delete {entries.length} selected entries?
          </Dialog.Description>
          {error && <p role="alert">{error}</p>}
          <button type="button" onClick={close}>
            Cancel
          </button>
          <button
            type="button"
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
            Delete
          </button>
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
          className="settings"
          onCloseAutoFocus={(event) => event.preventDefault()}
        >
          <Dialog.Title>Command menu</Dialog.Title>
          <Dialog.Description className="muted">
            Search actions and navigation.
          </Dialog.Description>
          <input
            role="combobox"
            aria-label="Search commands"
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
          <div id="command-options" role="listbox" aria-label="Commands">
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
          {filtered.length === 0 && <p role="status">No commands found.</p>}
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
      ⌘
    </button>
  );
}

export function AddEntryButton() {
  const { activeOverlay, openOverlay, selectionMode } =
    useShell() as ReturnType<typeof useShell> & { selectionMode?: boolean };
  const store = useFinancial();
  if (selectionMode) return null;
  return (
    <button
      className="add-launcher"
      aria-label="Add entry"
      disabled={
        !!activeOverlay ||
        !!selectionMode ||
        !store ||
        store.loading ||
        !!store.error
      }
      onClick={() => openOverlay("add-entry")}
    >
      +
    </button>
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
        openOverlay("command-menu");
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
        openOverlay("add-entry", { keyboard: true });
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
