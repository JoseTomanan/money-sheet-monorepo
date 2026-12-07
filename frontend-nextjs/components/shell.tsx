"use client";
import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import "./launcher.css";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  FinancialProvider,
  useConnectionEnvironment,
  useFinancial,
} from "../lib/financial";
import { RealAdapter, userMessage } from "../../frontend/src/lib/adapter-real";
import { ShellProvider, useShell } from "../lib/shell-contract";
import { normalizeHomeHash, normalizeEntriesHash } from "../lib/routing.mjs";
import { pressFeedback } from "../../frontend/src/lib/pressFeedback";
import { FeatureWiring } from "./feature-wiring";
import { AddEntryButton, CommandMenuButton } from "../features/transactions";
import { SyncStatus } from "./sync-status";
import { HelpButton, useCharacterShortcuts } from "../features/shortcuts";
import "./settings.css";

type Preference = "system" | "light" | "dark";

const pressControls =
  'button, a[href^="/"], [data-entry-row], [role="option"], label:has(> input:is([type="checkbox"], [type="radio"]):enabled)';

function SettingsPanel() {
  const returnFocus = useRef<HTMLElement | null>(null);
  const { setExternalOverlay, registerCommands } = useShell();
  const env = useConnectionEnvironment();
  const financial = useFinancial();
  const [open, setOpen] = useState(false);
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
          run: () => {
            returnFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
            setGasUrl(env?.connections.connection.current?.gasUrl ?? "");
            setSecret(env?.connections.connection.current?.apiSecret ?? "");
            setError("");
            setShowSecret(false);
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
  }
  return (
    <Dialog.Root
      open={gate || open}
      onOpenChange={(open) => {
        if (gate && !open) return;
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
      <Dialog.Trigger asChild>
        <button className="icon-button header-settings" aria-label="Settings">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="3" />
            <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09A1.65 1.65 0 0 0 15 4.6a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
          </svg>
          <span>Settings</span>
        </button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className={`overlay ${gate ? "settings-gate-overlay" : "overlay--sheet settings-sheet-overlay"}`} />
        <Dialog.Content
          className={`settings-panel ${gate ? "settings-gate" : "sheet-surface settings-sheet"}`}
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
                <span aria-hidden="true">🌻</span>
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
              <div className="settings-handle" aria-hidden="true"><span /></div>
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
                      autoComplete="current-password"
                      placeholder="your-api-secret"
                      value={secret}
                      onChange={(event) => setSecret(event.target.value)}
                    />
                  </div>
                  <button
                    type="button"
                    aria-label={showSecret ? "Hide secret" : "Show secret"}
                    onClick={() => setShowSecret((value) => !value)}
                  >
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      {showSecret ? (
                        <>
                          <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
                          <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
                          <line x1="1" y1="1" x2="23" y2="23" />
                        </>
                      ) : (
                        <>
                          <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                          <circle cx="12" cy="12" r="3" />
                        </>
                      )}
                    </svg>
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
              {error && <p className="settings-error" role="alert">{error}</p>}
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
                  {copied ? "Copied!" : "Copy setup link"}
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
  return env?.connections.mockMode.current ? (
    <div className="banner">
      <span>Mock mode</span>
      <span aria-hidden="true">·</span>
      <button
        onClick={() => {
          const prefix =
            process.env.NEXT_PUBLIC_STORAGE_MODE === "fixture-svelte"
              ? ""
              : "next_";
          localStorage.setItem(prefix + "ms_mock_dismissed", "1");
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
      <div id="entries-week-slot">
        {!store?.hasSnapshot && !coldError && (
          <span className="entries-week-placeholder" aria-hidden="true">
            <span className="home-context-placeholder" />
          </span>
        )}
      </div>
    );
  }
  if (coldError) return null;
  if (pathname === "/") {
    return loading
      ? <span className="home-context-placeholder" aria-hidden="true" />
      : <span>{month}</span>;
  }
  if (pathname === "/summary/" || pathname === "/summary")
    return loading
      ? <span className="home-context-placeholder" aria-hidden="true" />
      : <span>Funds health</span>;
  return (
    <Link className="summary-route-link" href="/summary/" aria-label="Back to Summary">
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <polyline points="15 18 9 12 15 6" />
      </svg>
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
      onClick={() => {
        const scrollOwner =
          document.querySelector<HTMLElement>(".app:has(.entries-view)") ?? window;
        scrollOwner.scrollTo({
          top: 0,
          behavior: window.matchMedia("(prefers-reduced-motion: reduce)")
            .matches
            ? "instant"
            : "smooth",
        });
      }}
    >
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <polyline points="18 15 12 9 6 15" />
      </svg>
    </button>
  );
}
export function Shell({ children }: { children: React.ReactNode }) {
  const [month, setMonth] = useState("");
  const pathname = usePathname();
  const router = useRouter();
  const main = useRef<HTMLElement>(null);
  const dockDestination = useRef<string | null>(null);

  function trackDockNavigation(event: MouseEvent<HTMLAnchorElement>) {
    const { detail, button, altKey, ctrlKey, metaKey, shiftKey, currentTarget } = event;
    dockDestination.current =
      detail > 0 && button === 0 && !altKey && !ctrlKey && !metaKey && !shiftKey
        && currentTarget.pathname !== pathname
        ? currentTarget.pathname
        : null;
  }

  useLayoutEffect(() => {
    const destination = dockDestination.current;
    dockDestination.current = null;
    const content = main.current;
    if (pathname !== destination || !content?.animate) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const animation = content.animate(
      [{ opacity: reduced ? 0.9 : 0.65 }, { opacity: 1 }],
      { duration: 160, easing: getComputedStyle(content).getPropertyValue("--ease-out").trim() },
    );
    return () => animation.cancel();
  }, [pathname]);

  useEffect(() => pressFeedback(document.documentElement, pressControls).destroy, []);
  useEffect(() => {
    setMonth(
      new Date().toLocaleString("en-PH", { month: "long", year: "numeric" }),
    );
  }, []);
  useEffect(() => {
    const normalize = () => {
      const target =
        window.location.hash === "#/summary"
          ? "/summary/"
          : window.location.hash === "#/summary/statistics"
            ? "/summary/statistics/"
            : null;
      if (target) {
        window.history.replaceState(
          window.history.state,
          "",
          target + window.location.search,
        );
        router.replace(target + window.location.search);
      }
      const before = window.location.hash;
      normalizeEntriesHash(window.location, window.history);
      if (before.startsWith("#/entries/") && !window.location.hash)
        router.replace(window.location.pathname + window.location.search);

      normalizeHomeHash(window.location, window.history);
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
          <SyncStatus />
          <header className="topbar flex items-center justify-between">
            <div className="brand text-muted-foreground">
              <HeaderContext pathname={pathname} month={month} />
            </div>
            <div className="header-actions">
              <CommandMenuButton />
              <HelpButton className="icon-button desktop-help-slot" />
              <SettingsPanel />
            </div>
          </header>
          <main ref={main}>{children}</main>
          <ScrollToTop pathname={pathname} />
          <AddEntryButton />
          <div className="dock-position">
            <nav className="dock" aria-label="Main navigation">
              <Link
                href="/"
                onClick={trackDockNavigation}
                aria-current={pathname === "/" ? "page" : undefined}
              >
                <span className="dock-icon" aria-hidden="true">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M3 9.5L12 3l9 6.5V21a1 1 0 0 1-1 1h-5v-7h-6v7H4a1 1 0 0 1-1-1V9.5z" />
                  </svg>
                </span>
                <span className="dock-label">Home</span>
              </Link>
              <Link
                href="/entries/"
                onClick={trackDockNavigation}
                aria-current={
                  pathname.startsWith("/entries") ? "page" : undefined
                }
              >
                <span className="dock-icon" aria-hidden="true">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M4 7h16M4 12h16M4 17h10" />
                  </svg>
                </span>
                <span className="dock-label">Entries</span>
              </Link>
              <Link
                href="/summary/"
                onClick={trackDockNavigation}
                aria-current={
                  pathname.startsWith("/summary") ? "page" : undefined
                }
              >
                <span className="dock-icon" aria-hidden="true">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M6 20v-7M12 20V4M18 20V9" />
                  </svg>
                </span>
                <span className="dock-label">Summary</span>
              </Link>
            </nav>
          </div>
        </div>
      </ShellProvider>
    </FinancialProvider>
  );
}
