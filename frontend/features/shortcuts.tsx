"use client";
import { CircleQuestionMark, X } from "lucide-react";
import { Icon } from "../components/ui/icon";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { usePathname } from "next/navigation";
import { guardEscape, isEditable, isMac, type KeyboardContext } from "../lib/keyboard";
import { useShell } from "../lib/shell-contract";
import { storageKey } from "../lib/storage-key";
import "./shortcuts.css";

const key = storageKey("ms_character_shortcuts");
const eventName = "money-sheet-shortcut-preference";
export function characterShortcutsEnabled(fallback = true) {
  try {
    return localStorage.getItem(key) !== "false";
  } catch {
    return fallback;
  }
}
export function useCharacterShortcuts() {
  const [enabled, setEnabled] = useState(true);
  useEffect(() => {
    const read = () => {
      try {
        setEnabled(localStorage.getItem(key) !== "false");
      } catch {
        setEnabled(true);
      }
    };
    read();
    window.addEventListener(eventName, read);
    window.addEventListener("storage", read);
    return () => {
      window.removeEventListener(eventName, read);
      window.removeEventListener("storage", read);
    };
  }, []);
  const change = (value: boolean) => {
    setEnabled(value);
    try {
      localStorage.setItem(key, String(value));
    } catch {
      /* Keep the in-memory preference. */
    }
    window.dispatchEvent(new Event(eventName));
  };
  return [enabled, change] as const;
}
export function CharacterShortcutsSwitch() {
  const [enabled, setEnabled] = useCharacterShortcuts();
  return (
    <label className="shortcut-switch">
      <input
        type="checkbox"
        role="switch"
        checked={enabled}
        onChange={(event) => setEnabled(event.target.checked)}
      />{" "}
      Character shortcuts
    </label>
  );
}
const descriptions: Record<KeyboardContext, string> = {
  entry: "Add / Edit Entry, including Split Entry",
  bulk: "Entries · bulk selection",
  settings: "Settings",
  statistics: "Deeper statistics",
  entries: "Entries",
  summary: "Summary",
  home: "Home",
};

function HelpContent({ context }: { context?: "Entry" | "Settings" }) {
  const pathname = usePathname();
  const { selectionMode } = useShell();
  const [enabled, setEnabled] = useCharacterShortcuts();
  const [modifier, setModifier] = useState("Ctrl");
  const descriptionId = useId();
  useEffect(() => setModifier(isMac() ? "Cmd" : "Ctrl"), []);
  const current = context === "Entry" ? "entry"
    : context === "Settings" ? "settings"
    : pathname.startsWith("/entries") ? (selectionMode ? "bulk" : "entries")
    : pathname.startsWith("/summary/statistics") ? "statistics"
    : pathname.startsWith("/summary") ? "summary"
    : "home";
  const page = current !== "entry" && current !== "settings";

  return (
    <>
      <div className="keyboard-help-heading">
        <Dialog.Title>Keyboard shortcuts</Dialog.Title>
        <Dialog.Close type="button" aria-label="Close keyboard shortcuts">
          <Icon glyph={X} />
        </Dialog.Close>
      </div>
      <Dialog.Description className="keyboard-help-description">{descriptions[current]}</Dialog.Description>
      <dl className="keyboard-help-keys">
        <dt>Tab / Shift+Tab</dt><dd>Next / previous field or control</dd>
        <dt>Esc</dt><dd>Close the innermost popup, then cancel the sheet{current === "bulk" ? " or exit bulk selection" : ""}</dd>
        {current === "entry" && <>
          <dt>{modifier}+Enter</dt><dd>Save all legs through Save</dd>
          <dt>← / →</dt><dd>Focus Category / Subcategory choices</dd>
          <dt>Enter / Space</dt><dd>Activate the focused choice; Subcategory is optional on Outgoing</dd>
        </>}
        {page && <>
          <dt>{modifier}+K</dt><dd>Open command menu, or use its header button; available outside editable fields and popups</dd>
          {current !== "bulk" && <><dt>Shift+N</dt><dd>Add Entry when available; focus Amount</dd></>}
          <dt>G then H / E / S</dt><dd>Home / Entries / Summary within one second</dd>
        </>}
        {(current === "entries" || current === "bulk") && <>
          <dt>↑ / ↓</dt><dd>Focus previous / next visible Entry</dd>
          <dt>{current === "bulk" ? "Enter / Space" : "Enter"}</dt><dd>{current === "bulk" ? "Toggle an eligible Entry" : "Edit an available Entry"}</dd>
        </>}
        {current === "bulk" && <>
          <dt>{modifier}+A</dt><dd>Select all eligible Entries in this filtered week</dd>
          <dt>Delete</dt><dd>Confirm deletion of selected Entries</dd>
        </>}
        <dt>?</dt><dd>Open help when outside editable fields</dd>
      </dl>
      <p className="keyboard-help-note">Page commands pause while typing or using another popup. Browser shortcuts keep their usual behavior.</p>
      {!enabled && <p className="keyboard-help-disabled">Character shortcuts are off. Use the visible ? help button or enable them below.</p>}
      <div className="keyboard-help-preference">
        <label className="keyboard-help-switch">
          <span>Enable character shortcuts</span>
          <input type="checkbox" role="switch" aria-describedby={descriptionId} checked={enabled} onChange={(event) => setEnabled(event.target.checked)} />
          <span className="keyboard-help-switch-track" aria-hidden="true" />
        </label>
        <p id={descriptionId} className="keyboard-help-note keyboard-help-preference-note">Shift+N, ?, and G sequences. Saved for this browser/device. Tab, arrows, and Ctrl/Cmd shortcuts remain available.</p>
      </div>
    </>
  );
}
export function HelpButton({
  className = "",
  context,
}: {
  className?: string;
  context?: "Entry" | "Settings";
}) {
  const [open, setOpen] = useState(false);
  const [pointerOpened, setPointerOpened] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const [enabled] = useCharacterShortcuts();
  useLayoutEffect(() => {
    if (!open) return;
    function closeHelp(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      guardEscape(event);
      if (event.defaultPrevented) return;
      event.preventDefault();
      // Run before the parent Radix dialog's document-level listener.
      event.stopPropagation();
      setOpen(false);
    }
    window.addEventListener("keydown", closeHelp, true);
    return () => window.removeEventListener("keydown", closeHelp, true);
  }, [open]);
  useEffect(() => {
    if (context !== "Entry" && context !== "Settings") return;
    function onKey(event: KeyboardEvent) {
      if (
        open ||
        !characterShortcutsEnabled(enabled) ||
        event.defaultPrevented ||
        event.repeat ||
        event.isComposing ||
        event.keyCode === 229 ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        event.key !== "?" ||
        isEditable(event.target)
      )
        return;
      const dialogs = document.querySelectorAll('[role="dialog"], [role="alertdialog"], [role="listbox"]');
      if (
        !dialogs.length ||
        !dialogs[dialogs.length - 1].contains(trigger.current)
      )
        return;
      event.preventDefault();
      setPointerOpened(false);
      setOpen(true);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [context, enabled, open]);
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>
        <button
          ref={trigger}
          type="button"
          className={`keyboard-help-trigger ${className}`}
          aria-label="Keyboard shortcuts"
          title="Keyboard shortcuts"
          onClick={(event) => {
            setPointerOpened(Boolean(context && event.detail > 0));
          }}
        >
          <Icon glyph={CircleQuestionMark} />
        </button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className={context ? "overlay overlay--nested" : "overlay keyboard-help-overlay"} />
        <Dialog.Content
          className={context ? "keyboard-help keyboard-help--nested" : "keyboard-help"}
          data-pointer-opened={pointerOpened || undefined}
          onKeyDownCapture={(event) => {
            if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
              event.preventDefault();
              event.stopPropagation();
            }
          }}
        >
          <HelpContent context={context} />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
export function ShortcutHelp({ close }: { close: () => void }) {
  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="overlay keyboard-help-overlay" />
        <Dialog.Content
          className="keyboard-help"
          onEscapeKeyDown={guardEscape}
          onCloseAutoFocus={(event) => event.preventDefault()}
        >
          <HelpContent />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
