"use client";
import { X } from "lucide-react";
import { Icon } from "../components/ui/icon";
import { useEffect, useId, useState, type RefObject } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { usePathname } from "next/navigation";
import { guardEscape, isMac, type KeyboardContext } from "../lib/keyboard";
import { useShell } from "../lib/shell-contract";
import { useCharacterShortcuts } from "./shortcuts";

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
          <dt>{modifier}+K</dt><dd>Open the command menu when outside editable fields and popups</dd>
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

export default function ShortcutHelp({
  close,
  context,
  pointerOpened,
  trigger,
}: {
  close: () => void;
  context?: "Entry" | "Settings";
  pointerOpened?: boolean;
  trigger?: RefObject<HTMLButtonElement | null>;
}) {
  return (
    <Dialog.Root open onOpenChange={(open) => {
      if (!open) close();
    }}>
      <Dialog.Portal>
        <Dialog.Overlay className={context ? "overlay overlay--nested" : "overlay keyboard-help-overlay"} />
        <Dialog.Content
          className={context ? "keyboard-help keyboard-help--nested" : "keyboard-help"}
          data-pointer-opened={pointerOpened || undefined}
          onEscapeKeyDown={guardEscape}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            trigger?.current?.focus({ preventScroll: true });
          }}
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
