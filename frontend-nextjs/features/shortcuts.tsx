"use client";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { usePathname } from "next/navigation";

const key =
  (process.env.NEXT_PUBLIC_STORAGE_MODE === "fixture-svelte" ? "" : "next_") +
  "ms_character_shortcuts";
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
function HelpContent({
  close,
  context,
}: {
  close?: () => void;
  context?: string;
}) {
  const pathname = usePathname();
  const current =
    context ??
    (pathname.startsWith("/entries")
      ? "Entries"
      : pathname.startsWith("/summary")
        ? "Summary"
        : "Home");
  return (
    <>
      <Dialog.Title>Keyboard shortcuts</Dialog.Title>
      <Dialog.Description className="muted">
        Shortcuts for {current}.
      </Dialog.Description>
      <p>Tab / Shift+Tab: Move between controls</p>
      <p>Escape: Close the current dialog</p>
      {current !== "Entry" && current !== "Settings" && (
        <>
          <p>Ctrl or Cmd + K: Command menu</p>
          <p>Shift + N: Add entry</p>
          <p>G then H, E or S: Home, Entries or Summary</p>
        </>
      )}
      {current === "Entries" && <p>Up / Down: Move between entries</p>}
      <p>?: Keyboard shortcuts</p>
      {current === "Entry" && <p>Ctrl or Cmd + Enter: Save entry</p>}
      <CharacterShortcutsSwitch />
      <Dialog.Close asChild>
        <button type="button" onClick={close}>
          Close
        </button>
      </Dialog.Close>
    </>
  );
}
export function HelpButton({
  className = "",
  context,
}: {
  className?: string;
  context?: string;
}) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const [enabled] = useCharacterShortcuts();
  useLayoutEffect(() => {
    if (!open) return;
    function closeHelp(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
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
      const target = event.target;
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
        (target instanceof HTMLElement &&
          (target.isContentEditable ||
            /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)))
      )
        return;
      const dialogs = document.querySelectorAll('[role="dialog"]');
      if (
        !dialogs.length ||
        !dialogs[dialogs.length - 1].contains(trigger.current)
      )
        return;
      event.preventDefault();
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
          className={className}
          aria-label="Keyboard shortcuts"
        >
          ?
        </button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="overlay overlay--nested" />
        <Dialog.Content
          className="settings overlay-content--nested"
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
        <Dialog.Overlay className="overlay" />
        <Dialog.Content
          className="settings"
          onCloseAutoFocus={(event) => event.preventDefault()}
        >
          <HelpContent />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
