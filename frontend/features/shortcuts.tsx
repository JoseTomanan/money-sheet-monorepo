"use client";
import { prefetchOnIntent } from "../lib/prefetch";
import { CircleQuestionMark } from "lucide-react";
import { Icon } from "../components/ui/icon";
import { type ComponentProps, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { guardEscape, isEditable } from "../lib/keyboard";
import type { OverlayRenderer } from "../lib/shell-contract";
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
  const [enabled, change] = useCharacterShortcuts();
  const descriptionId = useId();
  return (
    <>
      <label className="shortcut-switch">
        <span>Enable character shortcuts</span>
        <input
          type="checkbox"
          role="switch"
          aria-describedby={descriptionId}
          checked={enabled}
          onChange={(event) => change(event.target.checked)}
        />
        <span className="shortcut-switch-track" aria-hidden="true" />
      </label>
      <p className="shortcut-description" id={descriptionId}>
        Shift+N, ?, and G sequences. Saved for this browser/device. Tab, arrows, and Ctrl/Cmd shortcuts remain available.
      </p>
    </>
  );
}

const loadShortcutHelp = () => import("./shortcut-help");
const HelpDialog = dynamic(loadShortcutHelp);

export function ShortcutHelp(props: ComponentProps<OverlayRenderer>) {
  return <HelpDialog close={props.close} />;
}

export function HelpButton({
  className = "",
  showLabel = false,
  context,
}: {
  className?: string;
  showLabel?: boolean;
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
    <>
      <button
        ref={trigger}
        type="button"
        className={`keyboard-help-trigger ${className}`}
        aria-label="Keyboard shortcuts"
        title="Keyboard shortcuts"
        aria-haspopup="dialog"
        aria-expanded={open}
        {...prefetchOnIntent(loadShortcutHelp)}
        onClick={(event) => {
          setPointerOpened(Boolean(context && event.detail > 0));
          setOpen(true);
        }}
      >
        <Icon glyph={CircleQuestionMark} />
        {showLabel && <span>Keyboard shortcuts</span>}
      </button>
      {open && (
        <HelpDialog
          trigger={trigger}
          context={context}
          pointerOpened={pointerOpened}
          close={() => setOpen(false)}
        />
      )}
    </>
  );
}
