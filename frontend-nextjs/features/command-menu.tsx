"use client";
import { useEffect, useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { guardEscape, isMac } from "../../frontend/src/lib/keyboard";
import { useShell, type ShellCommand } from "../lib/shell-contract";
import "./command-menu.css";

const groups = ["Actions", "Navigation", "Sync"] as const;
const order = ["add-entry", "redistribute", "settings", "home", "navigate-entries", "summary", "sync"];

export function CommandMenu({ close }: { close: () => void }) {
  const { commands, runAfterOverlayCloses } = useShell();
  const [query, setQuery] = useState("");
  const [activeId, setActiveId] = useState<string>();
  const [modifier, setModifier] = useState("Ctrl");
  const search = useRef<HTMLInputElement>(null);
  const activating = useRef(false);
  useEffect(() => setModifier(isMac() ? "Cmd" : "Ctrl"), []);
  const filtered = commands
    .filter((command) => [command.label, ...(command.keywords ?? [])]
      .join(" ").toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
  const enabled = groups.flatMap((group) =>
    filtered.filter((command) => command.group === group && command.available !== false),
  );
  const selected = enabled.find((command) => command.id === activeId) ?? enabled[0];

  function invoke(command: ShellCommand) {
    if (command.available === false || activating.current) return;
    activating.current = true;
    runAfterOverlayCloses(command.run);
  }

  return (
    <Dialog.Root open onOpenChange={(open) => { if (!open) close(); }}>
      <Dialog.Portal>
        <Dialog.Overlay className="overlay command-overlay" />
        <Dialog.Content
          className="command-menu"
          onEscapeKeyDown={guardEscape}
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            search.current?.focus();
          }}
          onCloseAutoFocus={(event) => event.preventDefault()}
        >
          <div className="command-menu-heading">
            <Dialog.Title>Command menu</Dialog.Title>
            <Dialog.Close className="command-menu-close" aria-label="Close command menu">
              <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="m6 6 12 12M6 18 18 6" />
              </svg>
            </Dialog.Close>
          </div>
          <Dialog.Description className="command-menu-description">
            {`Find an action or destination. ${modifier}+K opens this menu.`}
          </Dialog.Description>
          <input
            ref={search}
            role="combobox"
            aria-label="Search commands"
            placeholder="Search commands…"
            className="command-menu-search"
            aria-expanded="true"
            aria-autocomplete="list"
            aria-controls="command-options"
            aria-activedescendant={selected ? `command-${selected.id}` : undefined}
            autoComplete="off"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setActiveId(undefined);
            }}
            onKeyDown={(event) => {
              const native = event.nativeEvent;
              if (native.isComposing || native.keyCode === 229) return;
              if (selected && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
                event.preventDefault();
                const offset = event.key === "ArrowDown" ? 1 : -1;
                const next = enabled[enabled.indexOf(selected) + offset];
                if (next) {
                  setActiveId(next.id);
                  document.getElementById(`command-${next.id}`)?.scrollIntoView({ block: "nearest" });
                }
              }
              if (event.key === "Enter") {
                event.preventDefault();
                if (selected && !event.repeat && !event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey)
                  invoke(selected);
              }
            }}
          />
          <div id="command-options" role="listbox" aria-label="Commands" className="command-menu-list">
            {groups.map((name) => {
              const items = filtered.filter((command) => command.group === name);
              return items.length ? (
                <div key={name} role="group" aria-label={name}>
                  <h3>{name}</h3>
                  {items.map((command) => {
                    const disabled = command.available === false;
                    const reason = disabled && command.unavailableReason;
                    return (
                      <div
                        role="option"
                        id={`command-${command.id}`}
                        aria-label={command.label}
                        aria-selected={selected?.id === command.id}
                        aria-disabled={disabled}
                        aria-describedby={reason ? `command-reason-${command.id}` : undefined}
                        key={command.id}
                        onPointerMove={(event) => {
                          if (!disabled && event.buttons === 0) setActiveId(command.id);
                        }}
                        onClick={() => invoke(command)}
                      >
                        <span>{command.label}</span>
                        {reason && <span className="command-menu-reason" id={`command-reason-${command.id}`}>{reason}</span>}
                      </div>
                    );
                  })}
                </div>
              ) : null;
            })}
            {!filtered.length && <p className="command-menu-empty" role="status">No commands found. Try another search.</p>}
          </div>
          <p className="command-menu-help">↑ ↓ to navigate · Enter to choose · Esc to close</p>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
