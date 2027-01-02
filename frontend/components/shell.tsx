"use client";
import { prefetchOnIntent } from "../lib/prefetch";
import { AlignLeft, ChartNoAxesColumn, ChevronLeft, ChevronUp, House, Settings as SettingsIcon } from "lucide-react";
import { Icon } from "./ui/icon";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import dynamic from "next/dynamic";
import Image from "next/image";
import "./launcher.css";
import { IntentLink } from "./intent-link";
import { usePathname, useRouter } from "next/navigation";
import {
  FinancialProvider,
  useConnectionEnvironment,
  useFinancial,
} from "../lib/financial";
import { ShellProvider, useShell } from "../lib/shell-contract";
import { legacyRouteHref } from "../lib/routing.mjs";
import { storageKey } from "../lib/storage-key";
import { pressFeedback } from "../lib/pressFeedback";
import { FeatureWiring } from "./feature-wiring";
import { AddEntryButton, CommandMenuButton } from "../features/transactions";
import { SyncStatus } from "./sync-status";
import { HelpButton } from "../features/shortcuts";
import { useDesktopLayout } from "../lib/use-desktop-layout";
import { isEditable, openOverlays } from "../lib/keyboard";

const loadSettings = () => import("./settings-sheet");
const SettingsSheet = dynamic(loadSettings);

const pressControls =
  'button, a[href^="/"], [data-entry-row], [role="option"], label:has(> input:is([type="checkbox"], [type="radio"]):enabled)';

function SettingsPanel({
  desktop,
  desktopSlot,
}: {
  desktop: boolean;
  desktopSlot: HTMLDivElement | null;
}) {
  const [opener, setOpener] = useState<{
    target: HTMLElement | null;
    pointer: boolean;
  } | null>(null);
  const { setExternalOverlay, registerCommands } = useShell();
  const env = useConnectionEnvironment();
  const financial = useFinancial();
  const gate =
    !!env &&
    !env.connections.connection.current &&
    !env.connections.mockMode.current;
  function showSettings(pointer: boolean, target = document.activeElement) {
    setOpener({ target: target instanceof HTMLElement ? target : null, pointer });
    setExternalOverlay("settings");
  }
  useEffect(() => {
    if (gate) setExternalOverlay("settings");
    else if (!opener) setExternalOverlay(null);
  }, [gate, opener, setExternalOverlay]);
  useEffect(
    () =>
      registerCommands("settings-sync", [
        {
          id: "settings",
          group: "Actions",
          label: "Settings",
          keywords: ["connection", "theme", "keyboard"],
          prefetch: loadSettings,
          run: (activation) => showSettings(activation === "pointer"),
        },
        {
          id: "sync",
          group: "Sync",
          label: financial?.syncStatus.action || "Sync unavailable",
          keywords: ["retry", "recover", "refresh", "sync"],
          run: () => {
            void financial?.retrySync();
          },
          available: !!financial?.syncStatus.action,
          unavailableReason: "Sync is currently unavailable.",
        },
      ]),
    [
      registerCommands,
      setExternalOverlay,
      env,
      financial,
      financial?.syncStatus.action,
    ],
  );
  const trigger = (
    <button
      className={desktop ? "sidebar-settings" : "icon-button header-settings"}
      aria-label="Settings"
      aria-haspopup="dialog"
      aria-expanded={gate || !!opener}
      {...prefetchOnIntent(loadSettings)}
      onClick={(event) => showSettings(event.detail > 0, event.currentTarget)}
    >
      <Icon glyph={SettingsIcon} />
      <span>Settings</span>
    </button>
  );
  return (
    <>
      {desktop ? desktopSlot && createPortal(trigger, desktopSlot) : trigger}
      {(gate || opener) && (
        <SettingsSheet
          gate={gate}
          pointerOpened={opener?.pointer ?? false}
          returnFocus={opener?.target ?? null}
          afterClose={() => {
            setOpener(null);
            setExternalOverlay(null);
          }}
        />
      )}
    </>
  );
}

function MockBanner() {
  const env = useConnectionEnvironment();
  useFinancial();
  useEffect(() => {
    if (env) document.documentElement.removeAttribute("data-initial-mock");
  }, [env]);
  return env?.connections.mockMode.current ? (
    <div className="banner">
      <span>Mock mode</span>
      <span aria-hidden="true">·</span>
      <button
        onClick={() => {
          localStorage.setItem(storageKey("ms_mock_dismissed"), "1");
          window.location.reload();
        }}
        aria-label="Exit Mock Mode"
      >
        Exit
      </button>
    </div>
  ) : null;
}
function HeaderContext({
  pathname,
  month,
}: {
  pathname: string;
  month: string;
}) {
  const store = useFinancial();
  const coldError = !!store?.error && !store.hasSnapshot;
  const loading = !store?.hasSnapshot || store.loading;
  if (pathname.startsWith("/entries")) {
    return (
      <div id="entries-week-slot" className="mobile-week-slot">
        {!store?.hasSnapshot && !coldError && (
          <span className="entries-week-placeholder" aria-hidden="true">
            <span className="home-context-placeholder" />
            <span className="home-context-placeholder entries-direction-placeholder" />
          </span>
        )}
      </div>
    );
  }
  if (pathname === "/") {
    if (coldError) return null;
    return (
      <span className="header-context">
        {loading
          ? <span className="home-context-placeholder" aria-hidden="true" />
          : month}
      </span>
    );
  }
  if (pathname === "/summary/" || !pathname.startsWith("/summary/")) return null;
  return (
    <IntentLink className="summary-route-link" href="/summary/" aria-label="Back to Summary">
      <Icon glyph={ChevronLeft} size="inline" />
      Summary
    </IntentLink>
  );
}
function focusFirstControl(selector: string) {
  const controls = document.querySelectorAll<HTMLElement>(selector);
  Array.from(controls).find((control) =>
    !control.closest("[inert]") && control.checkVisibility(),
  )?.focus();
}

function ScrollToTop({ pathname }: { pathname: string }) {
  const store = useFinancial();
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const update = () =>
      setScrolled(
        (document.querySelector<HTMLElement>(".app:has(.entries-view)")?.scrollTop ??
          window.scrollY) > 200,
      );
    update();
    window.addEventListener("scroll", update, { passive: true, capture: true });
    return () => window.removeEventListener("scroll", update, true);
  }, [pathname]);
  if (
    !store?.hasSnapshot ||
    store.loading ||
    store.error ||
    !scrolled
  )
    return null;
  return (
    <button
      className="scroll-top"
      type="button"
      aria-label="Scroll to top"
      onClick={(event) => {
        const scrollOwner =
          document.querySelector<HTMLElement>(".app:has(.entries-view)") ?? window;
        const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        if (event.detail === 0) {
          focusFirstControl(".topbar :is(a, button:enabled), main :is(a[href], button:enabled, input:checked)");
        }
        scrollOwner.scrollTo({
          top: 0,
          behavior: event.detail > 0 && !reducedMotion ? "smooth" : "instant",
        });
      }}
    >
      <Icon glyph={ChevronUp} size="prominent" />
    </button>
  );
}

function DesktopSidebar({ children }: { children: React.ReactNode }) {
  const sidebar = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const rail = sidebar.current!;
    function reset() {
      delete rail.dataset.dismissed;
    }
    function dismiss(event: KeyboardEvent) {
      if (event.key !== "Escape" || event.defaultPrevented || event.isComposing) return;
      if (!rail.querySelector(":is(button, a):is(:hover, :focus-visible)") || openOverlays().length) return;
      rail.dataset.dismissed = "";
    }
    rail.addEventListener("pointerover", reset);
    rail.addEventListener("focusin", reset);
    window.addEventListener("keydown", dismiss);
    return () => {
      rail.removeEventListener("pointerover", reset);
      rail.removeEventListener("focusin", reset);
      window.removeEventListener("keydown", dismiss);
    };
  }, []);

  return (
    <div ref={sidebar} className="dock-position">
      {children}
    </div>
  );
}

function MainNavigation({
  pathname,
  addSlotRef,
  settingsSlotRef,
  syncSlotRef,
}: {
  pathname: string;
  addSlotRef?: (node: HTMLDivElement | null) => void;
  settingsSlotRef?: (node: HTMLDivElement | null) => void;
  syncSlotRef?: (node: HTMLDivElement | null) => void;
}) {
  const content = (
    <>
      <div className="sidebar-navigation">
        <span className="sidebar-sunflower" aria-hidden="true">
          {addSlotRef && (
            <Image
              src={`${process.env.NEXT_PUBLIC_PAGES_BASE_PATH ?? ""}/sunflower.svg`}
              alt=""
              width={28}
              height={28}
              unoptimized
            />
          )}
        </span>
        <div className="sidebar-actions">
          <div className="desktop-add-slot" ref={addSlotRef} />
          {addSlotRef && <CommandMenuButton desktop />}
        </div>
        <nav className="dock" aria-label="Main navigation">
          {[
            { href: "/", label: "Home", icon: House, active: pathname === "/" },
            { href: "/entries/", label: "Entries", icon: AlignLeft, active: pathname.startsWith("/entries") },
            { href: "/summary/", label: "Summary", icon: ChartNoAxesColumn, active: pathname.startsWith("/summary") },
          ].map(({ href, label, icon, active }) => (
            <IntentLink key={href} href={href} aria-current={active ? "page" : undefined}>
              <span className="dock-icon" aria-hidden="true">
                <Icon glyph={icon} size="prominent" />
              </span>
              <span className="dock-label">{label}</span>
            </IntentLink>
          ))}
        </nav>
      </div>
      {settingsSlotRef && (
        <div className="sidebar-footer">
          <div className="sidebar-sync-slot" ref={syncSlotRef} />
          <div className="sidebar-utilities">
            <div className="sidebar-settings-slot" ref={settingsSlotRef} />
            <HelpButton className="sidebar-help" showLabel />
          </div>
        </div>
      )}
    </>
  );
  return addSlotRef
    ? <DesktopSidebar>{content}</DesktopSidebar>
    : <div className="dock-position">{content}</div>;
}

export function Shell({ children }: { children: React.ReactNode }) {
  const [month, setMonth] = useState("");
  const [addSlot, setAddSlot] = useState<HTMLDivElement | null>(null);
  const [settingsSlot, setSettingsSlot] = useState<HTMLDivElement | null>(null);
  const [syncSlot, setSyncSlot] = useState<HTMLDivElement | null>(null);
  const desktop = useDesktopLayout();
  const pathname = usePathname();
  const previousPath = useRef(pathname);
  const router = useRouter();

  useEffect(() => {
    if (previousPath.current === pathname) return;
    previousPath.current = pathname;
    const frame = requestAnimationFrame(() => {
      if (document.activeElement === document.body) {
        focusFirstControl("main :is(a[href], button:enabled, input:checked)");
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [pathname]);

  useEffect(() => pressFeedback(document.documentElement, pressControls).destroy, []);
  useEffect(() => {
    const root = document.documentElement;
    function onPointerDown(event: PointerEvent) {
      root.toggleAttribute("data-touch-focus", event.pointerType === "touch");
    }
    function onKeyDown(event: KeyboardEvent) {
      // Typing on the software keyboard should keep the tapped field ring-free.
      if (!isEditable(event.target) || event.key === "Tab" || event.key === "Escape" ||
          event.key.startsWith("Arrow") || event.ctrlKey || event.metaKey) {
        root.removeAttribute("data-touch-focus");
      }
    }
    window.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("keydown", onKeyDown, true);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("keydown", onKeyDown, true);
      root.removeAttribute("data-touch-focus");
    };
  }, []);
  useEffect(() => {
    setMonth(
      new Date().toLocaleString("en-PH", { month: "long", year: "numeric" }),
    );
  }, []);
  useEffect(() => {
    const normalize = () => {
      const href = legacyRouteHref(window.location);
      if (href) router.replace(href);
    };
    normalize();
    window.addEventListener("hashchange", normalize);
    return () => window.removeEventListener("hashchange", normalize);
  }, [router]);
  return (
    <FinancialProvider>
      <ShellProvider>
        <FeatureWiring />
        <MockBanner />
        <div className="app">
          <SyncStatus desktop={desktop} desktopSlot={syncSlot} />
          {desktop && (
            <MainNavigation
              pathname={pathname}
              addSlotRef={setAddSlot}
              settingsSlotRef={setSettingsSlot}
              syncSlotRef={setSyncSlot}
            />
          )}
          <header className="topbar flex items-center justify-between">
            <div className="brand text-muted-foreground">
              <HeaderContext pathname={pathname} month={month} />
            </div>
            <div className="header-actions">
              {!desktop && <CommandMenuButton />}
              <SettingsPanel desktop={desktop} desktopSlot={settingsSlot} />
            </div>
          </header>
          <main>{children}</main>
          <ScrollToTop pathname={pathname} />
          <AddEntryButton desktopSlot={desktop ? addSlot : null} />
          {!desktop && <MainNavigation pathname={pathname} />}
        </div>
      </ShellProvider>
    </FinancialProvider>
  );
}
