"use client";
import { prefetchOnIntent } from "../lib/prefetch";
import { Plus, Search } from "lucide-react";
import { Icon } from "../components/ui/icon";
import { Suspense, type ComponentProps, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import "./bulk-selection.css";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { characterShortcutsEnabled, ShortcutHelp, useCharacterShortcuts } from "./shortcuts";
import { useShell, type OverlayRenderer } from "../lib/shell-contract";
import { useFinancial } from "../lib/financial";
import { installNavigationSequence, isEditable } from "../lib/keyboard";
import dynamic from "next/dynamic";

export const loadEntryForm = () => import("./entry-form").then((module) => module.EntryForm);
const loadCommandMenu = () => import("./command-menu").then((module) => module.CommandMenu);
export const loadDeleteEntries = () => import("./delete-entries");
const EntryForm = dynamic(loadEntryForm);
const CommandMenu = dynamic<ComponentProps<OverlayRenderer>>(loadCommandMenu);
const DeleteEntries = dynamic(() => loadDeleteEntries().then((module) => module.DeleteEntries));
const DeleteEntry = dynamic(() => loadDeleteEntries().then((module) => module.DeleteEntry));

export function CommandMenuButton({ desktop = false }: { desktop?: boolean }) {
  const { activeOverlay, openOverlay } = useShell();
  return (
    <button
      className={desktop ? "sidebar-command" : "icon-button"}
      aria-label={desktop ? undefined : "Command menu"}
      data-command-launcher
      {...prefetchOnIntent(loadCommandMenu)}
      disabled={!!activeOverlay}
      onClick={(event) => openOverlay("command-menu", undefined, event.currentTarget)}
    >
      <Icon glyph={Search} />
      {desktop && <span>Commands</span>}
    </button>
  );
}

export function AddEntryButton({ desktopSlot }: { desktopSlot: HTMLElement | null }) {
  const { activeOverlay, openOverlay, selectionMode } = useShell();
  const store = useFinancial();
  const preview = useRef<HTMLDivElement>(null),
    shade = useRef<HTMLDivElement>(null);
  const previewSize = useRef<{ height: number; observer: ResizeObserver } | null>(null);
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
  const unavailable = !store || store.loading || !!store.error;
  const disabled = !!activeOverlay || !!selectionMode || unavailable;
  const [previewActive, setPreviewActive] = useState(false);
  function paint(value: number) {
    distance.current = value;
    const surface = preview.current;
    const backdrop = shade.current;
    if (value === 0) {
      if (!drag.current) setPreviewActive(false);
      if (previewSize.current) {
        previewSize.current.observer.disconnect();
        previewSize.current = null;
        if (surface) surface.style.display = "";
        if (backdrop) backdrop.style.display = "";
      }
      return;
    }
    if (!surface || !backdrop) return;
    if (!previewSize.current) {
      surface.style.display = "flex";
      backdrop.style.display = "block";
      const height = surface.offsetHeight || 500;
      const observer = new ResizeObserver(([size]) => {
        if (previewSize.current?.observer !== observer) return;
        const height = Math.round(size.borderBoxSize?.[0]?.blockSize ?? surface.offsetHeight) || 500;
        previewSize.current.height = height;
        backdrop.style.opacity = String(Math.min(1, distance.current / height));
      });
      previewSize.current = { height, observer };
      observer.observe(surface, { box: "border-box" });
    }
    surface.style.transform = `translateY(max(0px, calc(100% - ${value}px)))`;
    backdrop.style.opacity = String(Math.min(1, value / previewSize.current.height));
  }
  function settle() {
    cancelAnimationFrame(frame.current);
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      paint(0);
      return;
    }
    const from = distance.current,
      start = performance.now();
    const step = (now: number) => {
      const progress = Math.min(1, (now - start) / 190);
      paint(from * (1 - progress) ** 3);
      if (progress < 1) frame.current = requestAnimationFrame(step);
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
      previewSize.current?.observer.disconnect();
      previewSize.current = null;
    };
  }, []);
  if (selectionMode) return null;
  const launcher = (
      <button
        className="add-launcher"
        type="button"
        aria-label="Add entry"
        disabled={disabled}
        {...prefetchOnIntent(loadEntryForm)}
        data-unavailable={unavailable ? "" : undefined}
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
          setPreviewActive(true);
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
        <Icon glyph={Plus} size="prominent" />
        {desktopSlot && <span>Add Entry</span>}
      </button>
  );
  return (
    <>
      <div
        ref={shade}
        data-entry-preview-backdrop
        aria-hidden="true"
        inert
        className="overlay overlay--sheet entry-preview-backdrop"
      />
      <div
        ref={preview}
        data-entry-preview
        aria-hidden="true"
        inert
        className="dialog-surface sheet-surface entry-sheet entry-form-sheet entry-preview"
      >
        {previewActive && <EntryForm close={() => {}} preview />}
      </div>
      {desktopSlot ? createPortal(launcher, desktopSlot) : launcher}
    </>
  );
}

function EntryOverlay(props: ComponentProps<OverlayRenderer>) {
  return <EntryForm {...props} />;
}

const shortcutOverlays = '[role="dialog"], [role="alertdialog"], [role="listbox"]';

// Reading the query suspends during static export. Keep the keyboard listeners
// outside that boundary so they're ready as soon as the shell hydrates.
function ResetOnQueryChange({ sequence }: {
  sequence: React.RefObject<ReturnType<typeof installNavigationSequence> | null>;
}) {
  const search = useSearchParams().toString();
  const previous = useRef(search);
  useLayoutEffect(() => {
    if (previous.current !== search) sequence.current?.reset();
    previous.current = search;
  }, [sequence, search]);
  return null;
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
  const store = useFinancial();
  const navigationSequence = useRef<ReturnType<typeof installNavigationSequence> | null>(null);
  useLayoutEffect(() => {
    const sequence = installNavigationSequence(shortcutOverlays);
    navigationSequence.current = sequence;
    return () => {
      sequence.dispose();
      navigationSequence.current = null;
    };
  }, []);
  useLayoutEffect(() => {
    navigationSequence.current?.reset();
  }, [pathname, activeOverlay, selectionMode, characterShortcuts]);
  useLayoutEffect(
    () => registerOverlay("shortcut-help", ShortcutHelp),
    [registerOverlay],
  );
  useLayoutEffect(
    () => registerOverlay("command-menu", CommandMenu),
    [registerOverlay],
  );
  useLayoutEffect(() => registerOverlay("add-entry", EntryOverlay), [registerOverlay]);
  useLayoutEffect(() => registerOverlay("edit-entry", EntryOverlay), [registerOverlay]);
  useLayoutEffect(
    () => registerOverlay("delete-entry", DeleteEntry),
    [registerOverlay],
  );
  useLayoutEffect(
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
          prefetch: () => router.prefetch("/"),
          run: () => router.push("/"),
        },
        {
          id: "add-entry",
          group: "Actions",
          label: "Add Entry",
          keywords: ["new", "transaction", "shift n"],
          available:
            !!store && !store.loading && !store.error && !selectionMode,
          unavailableReason: !store || store.loading
            ? "Wait for data to load."
            : store.error
              ? "Resolve the data loading error first."
              : selectionMode
                ? "Exit bulk selection to add an Entry."
                : undefined,
          prefetch: loadEntryForm,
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
  useLayoutEffect(() => {
    function onKey(event: KeyboardEvent) {
      const context = window.location.pathname + window.location.search;
      const available =
        !activeOverlay &&
        !event.defaultPrevented &&
        !document.querySelector(shortcutOverlays) &&
        !event.isComposing &&
        event.keyCode !== 229 &&
        !isEditable(event.target);
      const characters =
        available &&
        characterShortcutsEnabled(characterShortcuts) &&
        !event.repeat &&
        !event.ctrlKey &&
        !event.metaKey &&
        !event.altKey;
      const destination = navigationSequence.current?.keydown(event, characters, context);
      if (destination) {
        router.push({ home: "/", entries: "/entries/", summary: "/summary/" }[destination]);
        return;
      }
      if (!available) return;
      if (
        (event.ctrlKey !== event.metaKey) &&
        !event.repeat &&
        !event.altKey &&
        !event.shiftKey &&
        event.key.toLowerCase() === "k"
      ) {
        event.preventDefault();
        const focused = document.activeElement;
        const opener = focused instanceof HTMLElement && focused !== document.body && focused !== document.documentElement
          ? focused
          : document.querySelector<HTMLElement>('button[data-command-launcher]');
        openOverlay("command-menu", undefined, opener);
        return;
      }
      if (!characters) return;
      if (event.key === "?") {
        event.preventDefault();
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
        const focused = document.activeElement;
        const launcher = document.querySelector<HTMLElement>(".add-launcher");
        openOverlay(
          "add-entry",
          { keyboard: true },
          focused instanceof HTMLElement && focused !== document.body ? focused : launcher,
          launcher,
        );
      }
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
  return (
    <Suspense fallback={null}>
      <ResetOnQueryChange sequence={navigationSequence} />
    </Suspense>
  );
}
