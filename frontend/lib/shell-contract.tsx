"use client";
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  useCallback,
  useRef,
  type ComponentType,
} from "react";
import { useFinancial } from "./financial";

export type ShellCommand = {
  id: string;
  label: string;
  group: "Actions" | "Navigation" | "Sync";
  run: (activation: "keyboard" | "pointer") => void;
  prefetch?: () => void;
  keywords?: string[];
  available?: boolean;
  unavailableReason?: string;
};
export type OverlayRenderer = ComponentType<{
  close: () => void;
  payload: unknown;
}>;
type Overlay = { id: string; payload?: unknown } | null;
type Contract = {
  commands: ShellCommand[];
  selectionMode: boolean;
  setSelectionMode: (value: boolean) => void;
  activeOverlay: string | null;
  setExternalOverlay: (id: string | null) => void;
  registerCommands: (owner: string, commands: ShellCommand[]) => () => void;
  registerOverlay: (id: string, renderer: OverlayRenderer) => () => void;
  openOverlay: (
    id: string,
    payload?: unknown,
    returnFocus?: HTMLElement | null,
    fallbackFocus?: HTMLElement | null,
  ) => void;
  closeOverlay: () => void;
  runAfterOverlayCloses: (run: () => void) => void;
};
const Context = createContext<Contract | null>(null);
export function useShell() {
  const value = useContext(Context);
  if (!value) throw new Error("Shell provider missing");
  return value;
}
export function ShellProvider({ children }: { children: React.ReactNode }) {
  const [commands, setCommands] = useState<Record<string, ShellCommand[]>>({});
  const [renderers, setRenderers] = useState<Record<string, OverlayRenderer>>(
    {},
  );
  const [active, setActive] = useState<Overlay>(null);
  const store = useFinancial();
  const [selectionLifetime, setSelectionLifetime] = useState<number | null>(null);
  const selectionMode = selectionLifetime !== null &&
    selectionLifetime === store?.connectionLifetime;
  const setSelectionMode = useCallback((value: boolean) => {
    setSelectionLifetime(value ? (store?.connectionLifetime ?? null) : null);
  }, [store]);
  const [external, setExternalOverlay] = useState<string | null>(null);
  const focus = useRef<HTMLElement | null>(null);
  const fallbackFocus = useRef<HTMLElement | null>(null);
  const finishClosing = useRef<(() => void) | null>(null);
  const registerCommands = useCallback<Contract["registerCommands"]>(
    (owner, items) => {
      setCommands((old) => ({ ...old, [owner]: items }));
      return () =>
        setCommands((old) => {
          const next = { ...old };
          delete next[owner];
          return next;
        });
    },
    [],
  );
  const registerOverlay = useCallback<Contract["registerOverlay"]>(
    (id, renderer) => {
      setRenderers((old) => ({ ...old, [id]: renderer }));
      return () =>
        setRenderers((old) => {
          const next = { ...old };
          delete next[id];
          return next;
        });
    },
    [],
  );
  const openOverlay = useCallback<Contract["openOverlay"]>(
    (id, payload, target, fallback) => {
      fallbackFocus.current = fallback ?? null;
      focus.current =
        target ??
        (document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null);
      setActive({ id, payload });
    },
    [],
  );
  const runAfterOverlayCloses = useCallback((run?: () => void) => {
    const target = focus.current;
    const fallback = fallbackFocus.current;
    focus.current = null;
    fallbackFocus.current = null;
    finishClosing.current = () => {
      const opener = [target, fallback].find((element) =>
        element?.isConnected && element !== document.body && !element.matches(":disabled"),
      );
      const destination = opener ?? document.querySelector<HTMLElement>(
        'nav[aria-label="Main navigation"] a[aria-current="page"]',
      );
      destination?.focus();
      run?.();
    };
    setActive(null);
  }, []);
  const closeOverlay = useCallback(() => runAfterOverlayCloses(), [runAfterOverlayCloses]);
  useEffect(() => {
    if (active) return;
    // Restore focus after the dialog unmounts and releases its focus trap.
    const finish = finishClosing.current;
    finishClosing.current = null;
    finish?.();
  }, [active]);
  const value = useMemo<Contract>(
    () => ({
      commands: Object.values(commands).flat(),
      selectionMode,
      setSelectionMode,
      activeOverlay: external ?? active?.id ?? null,
      setExternalOverlay,
      registerCommands,
      registerOverlay,
      openOverlay,
      closeOverlay,
      runAfterOverlayCloses,
    }),
    [
      commands,
      selectionMode,
      setSelectionMode,
      active,
      external,
      registerCommands,
      registerOverlay,
      openOverlay,
      closeOverlay,
      runAfterOverlayCloses,
    ],
  );
  const Renderer = active && renderers[active.id];
  return (
    <Context.Provider value={value}>
      {children}
      {Renderer && (
        <Renderer payload={active?.payload} close={value.closeOverlay} />
      )}
    </Context.Provider>
  );
}
