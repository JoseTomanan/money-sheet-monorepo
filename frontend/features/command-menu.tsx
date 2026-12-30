"use client";
import { prefetchOnIntent } from "../lib/prefetch";
import { X } from "lucide-react";
import { Icon } from "../components/ui/icon";
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { Command, useCommandState } from "cmdk";
import { guardEscape, isMac } from "../lib/keyboard";
import { useShell, type ShellCommand } from "../lib/shell-contract";
import "./command-menu.css";

const groups = ["Actions", "Navigation", "Sync"] as const;
const order = ["add-entry", "redistribute", "settings", "home", "navigate-entries", "summary", "sync"];

function CommandSearch({ input, query, setQuery }: {
  input: RefObject<HTMLInputElement | null>;
  query: string;
  setQuery: (query: string) => void;
}) {
  const selectedValue = useCommandState((state) => state.value);
  const selectedItemId = useCommandState((state) => state.selectedItemId);

  useLayoutEffect(() => {
    // cmdk can read the active option before React commits its aria-selected update.
    const field = input.current;
    const listId = field?.getAttribute("aria-controls");
    const selected = listId && document.getElementById(listId)?.querySelector(
      '[role="option"][aria-selected="true"][aria-disabled="false"]',
    );
    if (selected) field?.setAttribute("aria-activedescendant", selected.id);
    else field?.removeAttribute("aria-activedescendant");
  }, [input, query, selectedValue, selectedItemId]);

  return (
    <Command.Input
      ref={input}
      placeholder="Search commands…"
      className="command-menu-search"
      value={query}
      onValueChange={setQuery}
      onKeyDown={(event) => {
        // Keep native caret movement in the search field.
        if (event.key === "Home" || event.key === "End") event.stopPropagation();
      }}
    />
  );
}

export function CommandMenu({ close }: { close: () => void }) {
  const { commands, runAfterOverlayCloses } = useShell();
  const [query, setQuery] = useState("");
  const [modifier, setModifier] = useState("Ctrl");
  const search = useRef<HTMLInputElement>(null);
  const activating = useRef(false);
  const activation = useRef<"keyboard" | "pointer">("keyboard");
  useEffect(() => setModifier(isMac() ? "Cmd" : "Ctrl"), []);
  const filtered = commands
    .filter((command) => [command.label, ...(command.keywords ?? [])]
      .join(" ").toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));

  function invoke(command: ShellCommand) {
    if (command.available === false || activating.current) return;
    activating.current = true;
    const source = activation.current;
    runAfterOverlayCloses(() => command.run(source));
  }

  return (
    <Dialog.Root open onOpenChange={(open) => { if (!open) close(); }}>
      <Dialog.Portal>
        <Dialog.Overlay
          className="overlay command-overlay"
          onClick={(event) => {
            if (event.button === 0 && !event.ctrlKey) close();
          }}
        />
        <Dialog.Content
          className="command-menu"
          // The backdrop handles clicks immediately, including before Radix's listener is ready.
          onPointerDownOutside={(event) => event.preventDefault()}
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
              <Icon glyph={X} />
            </Dialog.Close>
          </div>
          <Dialog.Description className="command-menu-description">
            {`Find an action or destination. ${modifier}+K opens this menu.`}
          </Dialog.Description>
          <Command
            label="Search commands"
            shouldFilter={false}
            vimBindings={false}
            onKeyDown={(event) => {
              if (event.key !== "Enter") return;
              activation.current = "keyboard";
              if (event.repeat || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey)
                event.preventDefault();
            }}
          >
            <CommandSearch input={search} query={query} setQuery={setQuery} />
            <Command.List label="Commands" className="command-menu-list">
              {groups.map((name) => {
                const items = filtered.filter((command) => command.group === name);
                return items.length ? (
                  <Command.Group key={name} heading={name}>
                    {items.map((command) => {
                      const disabled = command.available === false;
                      const reason = disabled && command.unavailableReason;
                      return (
                        <Command.Item
                          // Re-register on availability changes so cmdk can update its selection.
                          key={`${command.id}-${disabled}`}
                          value={command.id}
                          disabled={disabled}
                          aria-label={command.label}
                          aria-describedby={reason ? `command-reason-${command.id}` : undefined}
                          {...prefetchOnIntent(disabled ? undefined : command.prefetch)}
                          onMouseDown={(event) => event.preventDefault()}
                          onClickCapture={(event) => {
                            activation.current = event.detail > 0 ? "pointer" : "keyboard";
                          }}
                          onSelect={() => invoke(command)}
                        >
                          <span>{command.label}</span>
                          {reason && <span className="command-menu-reason" id={`command-reason-${command.id}`}>{reason}</span>}
                        </Command.Item>
                      );
                    })}
                  </Command.Group>
                ) : null;
              })}
              {!filtered.length && <p className="command-menu-empty" role="status">No commands found. Try another search.</p>}
            </Command.List>
          </Command>
          <p className="command-menu-help">↑ ↓ to navigate · Enter to choose · Esc to close</p>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
