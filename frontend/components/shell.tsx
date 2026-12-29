"use client";
import { Wallet, AlignLeft, ChartNoAxesColumn, ChevronLeft, ChevronUp, Eye, EyeOff, House, Settings as SettingsIcon } from "lucide-react";
import { Icon } from "./ui/icon";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import * as Dialog from "@radix-ui/react-dialog";
import "./launcher.css";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  FinancialProvider,
  useConnectionEnvironment,
  useFinancial,
} from "../lib/financial";
import { RealAdapter, userMessage } from "../lib/adapter-real";
import { ShellProvider, useShell } from "../lib/shell-contract";
import { legacyRouteHref } from "../lib/routing.mjs";
import { storageKey } from "../lib/storage-key";
import { pressFeedback } from "../lib/pressFeedback";
import { captureSheetExit } from "../lib/sheet-exit";
import { FeatureWiring } from "./feature-wiring";
import { AddEntryButton, CommandMenuButton } from "../features/transactions";
import { SyncStatus } from "./sync-status";
import { HelpButton, useCharacterShortcuts } from "../features/shortcuts";
import "./settings.css";
import { useDesktopLayout } from "../lib/use-desktop-layout";

type Preference = "system" | "light" | "dark";

const pressControls =
  'button, a[href^="/"], [data-entry-row], [role="option"], label:has(> input:is([type="checkbox"], [type="radio"]):enabled)';

function SettingsPanel({
  desktop,
  desktopSlot,
}: {
  desktop: boolean;
  desktopSlot: HTMLDivElement | null;
}) {
  const returnFocus = useRef<HTMLElement | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  const overlay = useRef<HTMLDivElement>(null);
  const { setExternalOverlay, registerCommands } = useShell();
  const env = useConnectionEnvironment();
  const financial = useFinancial();
  const [open, setOpen] = useState(false);
  const [motion, setMotion] = useState(false);
  const pointer = useRef(false);
  const gate =
    !!env &&
    !env.connections.connection.current &&
    !env.connections.mockMode.current;
  const [gasUrl, setGasUrl] = useState("");
  const [secret, setSecret] = useState("");
  const [showSecret, setShowSecret] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);
  const [shortcutsEnabled, setShortcutsEnabled] = useCharacterShortcuts();
  useEffect(() => {
    if (gate) setExternalOverlay("settings");
    else if (!open) setExternalOverlay(null);
  }, [gate, open, setExternalOverlay]);
  useEffect(
    () =>
      registerCommands("settings-sync", [
        {
          id: "settings",
          group: "Actions",
          label: "Settings",
          keywords: ["connection", "theme", "keyboard"],
          run: (activation) => {
            returnFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
            setGasUrl(env?.connections.connection.current?.gasUrl ?? "");
            setSecret(env?.connections.connection.current?.apiSecret ?? "");
            setError("");
            setShowSecret(false);
            pointer.current = activation === "pointer";
            setMotion(pointer.current);
            setOpen(true);
            setExternalOverlay("settings");
          },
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
  async function save() {
    if (saving || !gasUrl.trim() || !secret.trim()) return;
    setSaving(true);
    setError("");
    try {
      const url = gasUrl.trim(),
        key = secret.trim();
      await new RealAdapter(() => null).validateConnection(url, key);
      env?.connections.setConnection({ gasUrl: url, apiSecret: key });
      if (pointer.current && !gate) captureSheetExit(panel.current, overlay.current);
      setMotion(pointer.current);
      setOpen(false);
      setExternalOverlay(null);
    } catch (cause) {
      setError(userMessage(cause));
    } finally {
      setSaving(false);
    }
  }
  const [preference, setPreference] = useState<Preference>("system");
  useEffect(() => {
    const value = localStorage.getItem("theme-preference");
    if (value === "light" || value === "dark") setPreference(value);
  }, []);
  function choose(value: Preference) {
    setPreference(value);
    localStorage.setItem("theme-preference", value);
    document.documentElement.classList.toggle("theme-dark", value === "dark");
    document.documentElement.classList.toggle("theme-light", value === "light");
    const chrome = document.querySelector<HTMLMetaElement>("#app-theme-color");
    if (chrome) {
      chrome.content = getComputedStyle(document.documentElement).getPropertyValue("--app-bg").trim();
      chrome.media = value === "system" ? "not all" : "all";
    }
  }
  const trigger = (
    <Dialog.Trigger asChild>
      <button
        className={desktop ? "sidebar-settings" : "icon-button header-settings"}
        aria-label="Settings"
        onClick={(event) => { pointer.current = event.detail > 0; }}
      >
        <Icon glyph={SettingsIcon} />
        <span>Settings</span>
      </button>
    </Dialog.Trigger>
  );
  return (
    <Dialog.Root
      open={gate || open}
      onOpenChange={(open) => {
        if (gate && !open) return;
        if (!open && pointer.current) captureSheetExit(panel.current, overlay.current);
        setMotion(pointer.current);
        setOpen(open);
        setExternalOverlay(open ? "settings" : null);
        if (open) {
          setShowSecret(false);
          setGasUrl(env?.connections.connection.current?.gasUrl ?? "");
          setSecret(env?.connections.connection.current?.apiSecret ?? "");
          setError("");
        }
      }}
    >
      {desktop ? desktopSlot && createPortal(trigger, desktopSlot) : trigger}
      <Dialog.Portal>
        <Dialog.Overlay
          ref={overlay}
          className={`overlay ${gate ? "settings-gate-overlay" : "overlay--sheet settings-sheet-overlay"}`}
          data-settings-motion={motion && !gate ? "" : undefined}
        />
        <Dialog.Content
          ref={panel}
          className={`settings-panel ${gate ? "settings-gate" : `settings-sheet ${desktop ? "modal-dialog" : "sheet-surface"}`}`}
          data-settings-motion={motion && !gate ? "" : undefined}
          onClickCapture={(event) => { pointer.current = event.detail > 0; }}
          onPointerDownOutside={() => { pointer.current = true; }}
          onEscapeKeyDown={() => { pointer.current = false; }}
          onOpenAutoFocus={(event) => {
            if (gate) {
              event.preventDefault();
              (event.currentTarget as HTMLElement).focus();
            }
          }}
          onCloseAutoFocus={(event) => {
            const target = returnFocus.current;
            returnFocus.current = null;
            if (target?.isConnected && target !== document.body) {
              event.preventDefault();
              target.focus({ preventScroll: true });
            }
          }}
        >
          {gate ? (
            <div className="settings-gate-header">
              <div className="settings-wordmark">
                <Icon glyph={Wallet} size="prominent" />
                <span>I/O money</span>
              </div>
              <Dialog.Title asChild>
                <h1>Connect your spreadsheet</h1>
              </Dialog.Title>
              <Dialog.Description className="settings-gate-intro">
                Follow these steps to get started:
              </Dialog.Description>
              <ol className="settings-steps" role="list">
                <li>
                  <span aria-hidden="true">1.</span>
                  <span>
                    <a href="https://docs.google.com/spreadsheets/d/1dW0X378z9MXCqZ9YK2oxCqk3FjX6TUP2h7yLSdjmd6g/template/preview" target="_blank" rel="noopener noreferrer">Copy the template</a>
                    {" — opens a pre-configured Google Sheet with the script included."}
                  </span>
                </li>
                <li>
                  <span aria-hidden="true">2.</span>
                  <span>In your sheet, open Connection → Show connection details. Your unique secret is automatically created; copy it.</span>
                </li>
                <li>
                  <span aria-hidden="true">3.</span>
                  <span>Deploy as a <strong>web app</strong> (execute as Me, access Anyone) — copy the URL.</span>
                </li>
                <li>
                  <span aria-hidden="true">4.</span>
                  <span>Paste the URL and secret into the fields below.</span>
                </li>
              </ol>
            </div>
          ) : (
            <>
              {!desktop && <div className="settings-handle" aria-hidden="true"><span /></div>}
              <div className="settings-heading">
                <Dialog.Title>Settings</Dialog.Title>
                <Dialog.Close asChild>
                  <button type="button" className="settings-dismiss" aria-label="Close settings">
                    Done
                  </button>
                </Dialog.Close>
              </div>
              <Dialog.Description className="settings-description">
                Manage your Connection and preferences on this device.
              </Dialog.Description>
            </>
          )}
          <div className="settings-layout">
            <section className="settings-connection" role="group" aria-label="Connection">
              <h2>Connection Settings</h2>
              <div className="settings-fields">
                <div className="settings-url">
                  <label className="settings-label" htmlFor="settings-gas-url">GAS URL</label>
                  <input
                    id="settings-gas-url"
                    placeholder="https://script.google.com/macros/s/…/exec"
                    inputMode="url"
                    autoCapitalize="none"
                    autoComplete="off"
                    autoCorrect="off"
                    spellCheck={false}
                    value={gasUrl}
                    onChange={(event) => setGasUrl(event.target.value)}
                  />
                </div>
                <div className="settings-divider" aria-hidden="true" />
                <div className="settings-secret">
                  <div>
                    <label className="settings-label" htmlFor="settings-secret">API Secret</label>
                    <input
                      id="settings-secret"
                      type={showSecret ? "text" : "password"}
                      autoCapitalize="none"
                      autoComplete="current-password"
                      autoCorrect="off"
                      placeholder="your-api-secret"
                      spellCheck={false}
                      value={secret}
                      onChange={(event) => setSecret(event.target.value)}
                    />
                  </div>
                  <button
                    type="button"
                    aria-label={showSecret ? "Hide secret" : "Show secret"}
                    onClick={() => setShowSecret((value) => !value)}
                  >
                    {showSecret ? <Icon glyph={EyeOff} /> : <Icon glyph={Eye} />}
                  </button>
                </div>
              </div>
              <button
                type="button"
                className="settings-save"
                disabled={saving || !gasUrl.trim() || !secret.trim()}
                onClick={() => void save()}
              >
                <span aria-live="polite">{saving ? "Checking…" : "Save"}</span>
              </button>
              <p className="settings-error" role={error ? "alert" : undefined}>{error}</p>
              {env?.connections.connection.current && (
                <button
                  type="button"
                  className="settings-copy"
                  onClick={() => {
                    const connection = env.connections.connection.current;
                    if (!connection) return;
                    const url = new URL(
                      window.location.pathname,
                      window.location.origin,
                    );
                    url.search = new URLSearchParams({
                      gasUrl: connection.gasUrl,
                      apiSecret: connection.apiSecret,
                    }).toString();
                    void navigator.clipboard
                      .writeText(url.toString())
                      .then(() => {
                        setCopied(true);
                        window.setTimeout(() => setCopied(false), 2000);
                      })
                      .catch(() => setError("Could not copy setup link."));
                  }}
                >
                  <span className="settings-copy-size" aria-hidden="true">Copy setup link</span>
                  <span aria-live="polite">{copied ? "Copied!" : "Copy setup link"}</span>
                </button>
              )}
              {financial?.legacyWork && env?.connections.connection.current && (
                <div className="settings-legacy">
                  <p>
                    Older pending saves are retained but have no known destination.
                    Associate them only if this saved GAS URL is their original destination.
                  </p>
                  <p>{env.connections.connection.current.gasUrl}</p>
                  <button
                    type="button"
                    onClick={() => {
                      if (
                        window.confirm(
                          `Confirm these older pending saves originally belonged to ${env.connections.connection.current?.gasUrl}. They may be delivered there on the next sync.`,
                        )
                      )
                        void financial.recoverLegacyWork();
                    }}
                  >
                    Confirm original destination and recover
                  </button>
                </div>
              )}
            </section>
            <div className="settings-preferences">
              <section className="settings-keyboard" role="group" aria-labelledby="settings-keyboard-title">
                <div className="settings-keyboard-heading">
                  <h2 id="settings-keyboard-title">Keyboard</h2>
                  <HelpButton context="Settings" className="settings-help" />
                </div>
                <label className="settings-shortcut-switch">
                  <span>Enable character shortcuts</span>
                  <input
                    type="checkbox"
                    role="switch"
                    aria-describedby="settings-shortcut-description"
                    checked={shortcutsEnabled}
                    onChange={(event) => setShortcutsEnabled(event.target.checked)}
                  />
                  <span className="settings-switch-track" aria-hidden="true" />
                </label>
                <p className="settings-shortcut-description" id="settings-shortcut-description">
                  Shift+N, ?, and G sequences. Saved for this browser/device. Tab, arrows, and Ctrl/Cmd shortcuts remain available.
                </p>
              </section>
              <section className="settings-appearance" role="group" aria-labelledby="settings-appearance-title">
                <h2 id="settings-appearance-title">Appearance</h2>
                <div className="settings-field-card">
                  <p className="settings-label" id="settings-theme-label">Theme</p>
                  <div className="settings-theme-options" role="radiogroup" aria-labelledby="settings-theme-label">
                    {(["system", "light", "dark"] as const).map((value) => (
                      <label key={value}>
                        <input
                          type="radio"
                          name="theme"
                          checked={preference === value}
                          onChange={() => choose(value)}
                        />
                        <span>{value[0].toUpperCase() + value.slice(1)}</span>
                      </label>
                    ))}
                  </div>
                </div>
              </section>
              <section className="settings-spreadsheet" role="group" aria-labelledby="settings-spreadsheet-title">
                <h2 id="settings-spreadsheet-title">Spreadsheet Settings</h2>
                <div className="settings-field-card">
                  <p className="settings-label">Currency symbol</p>
                  <p>
                    Set in the <strong>Config</strong> sheet of your spreadsheet — change the value in the <em>currency</em> row.
                    Picked up automatically on next load.
                  </p>
                </div>
                <div className="settings-field-card">
                  <p className="settings-label">Subcategories</p>
                  <p>
                    Add or remove subcategories by editing the <strong>Categories</strong> sheet directly.
                    Changes are picked up automatically.
                  </p>
                </div>
              </section>
            </div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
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
  if (pathname === "/" || pathname === "/summary/" || pathname === "/summary") {
    if (coldError) return null;
    return (
      <span className="header-context">
        {loading
          ? <span className="home-context-placeholder" aria-hidden="true" />
          : pathname === "/" ? month : "Funds health"}
      </span>
    );
  }
  if (!pathname.startsWith("/summary/")) return null;
  return (
    <Link className="summary-route-link" href="/summary/" aria-label="Back to Summary">
      <Icon glyph={ChevronLeft} size="inline" />
      Summary
    </Link>
  );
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
  return (
    <div className="dock-position">
      <div className="sidebar-navigation">
        {addSlotRef && (
          <>
            <span className="desktop-wordmark"><Icon glyph={Wallet} size="prominent" /> I/O Money</span>
            <div className="sidebar-actions">
              <div className="desktop-add-slot" ref={addSlotRef} />
              <CommandMenuButton desktop />
            </div>
          </>
        )}
        <nav className="dock" aria-label="Main navigation">
          {[
            { href: "/", label: "Home", icon: House, active: pathname === "/" },
            { href: "/entries/", label: "Entries", icon: AlignLeft, active: pathname.startsWith("/entries") },
            { href: "/summary/", label: "Summary", icon: ChartNoAxesColumn, active: pathname.startsWith("/summary") },
          ].map(({ href, label, icon, active }) => (
            <Link key={href} href={href} aria-current={active ? "page" : undefined}>
              <span className="dock-icon" aria-hidden="true">
                <Icon glyph={icon} size="prominent" />
              </span>
              <span className="dock-label">{label}</span>
            </Link>
          ))}
        </nav>
      </div>
      {settingsSlotRef && (
        <div className="sidebar-footer">
          <div ref={syncSlotRef} />
          <div className="sidebar-utilities">
            <div className="sidebar-settings-slot" ref={settingsSlotRef} />
            <HelpButton className="sidebar-help" />
          </div>
        </div>
      )}
    </div>
  );
}

export function Shell({ children }: { children: React.ReactNode }) {
  const [month, setMonth] = useState("");
  const [addSlot, setAddSlot] = useState<HTMLDivElement | null>(null);
  const [settingsSlot, setSettingsSlot] = useState<HTMLDivElement | null>(null);
  const [syncSlot, setSyncSlot] = useState<HTMLDivElement | null>(null);
  const desktop = useDesktopLayout();
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => pressFeedback(document.documentElement, pressControls).destroy, []);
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
