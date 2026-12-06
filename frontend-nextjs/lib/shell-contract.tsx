"use client";
import {
  createContext,
  useContext,
  useMemo,
  useState,
  useCallback,
  useRef,
  type ComponentType,
} from "react";

export type ShellCommand = {
  id: string;
  label: string;
  group: "Actions" | "Navigation" | "Sync";
  run: () => void;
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
  const [selectionMode, setSelectionMode] = useState(false);
  const [external, setExternalOverlay] = useState<string | null>(null);
  const focus = useRef<HTMLElement | null>(null);
  const fallbackFocus = useRef<HTMLElement | null>(null);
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
  const closeOverlay = useCallback(() => {
    setActive(null);
    const target = focus.current;
    const fallback = fallbackFocus.current;
    focus.current = null;
    fallbackFocus.current = null;
    requestAnimationFrame(() => {
      if (target?.isConnected) target.focus({ preventScroll: true });
      else {
        (fallback?.isConnected ? fallback : document.querySelector<HTMLElement>(
            'nav[aria-label="Main navigation"] a[aria-current="page"]',
          ))?.focus({ preventScroll: true });
      }
    });
  }, []);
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
    }),
    [
      commands,
      selectionMode,
      active,
      external,
      registerCommands,
      registerOverlay,
      openOverlay,
      closeOverlay,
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
