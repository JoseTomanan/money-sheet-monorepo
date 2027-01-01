"use client";
import { Eye, EyeOff } from "lucide-react";
import { Icon } from "./ui/icon";
import { useEffect, useRef, useState } from "react";
import {
  Sheet,
  SheetDescription,
  SheetContent,
  useSheetMotion,
  SheetTitle,
  SheetClose,
} from "./ui/sheet";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
  guardNestedEscape,
} from "./ui/alert-dialog";
import { useConnectionEnvironment, useFinancial } from "../lib/financial";
import { RealAdapter, userMessage } from "../lib/adapter-real";
import { CharacterShortcutsSwitch, HelpButton } from "../features/shortcuts";
import "./settings.css";

type Preference = "system" | "light" | "dark";

export default function SettingsSheet({
  gate,
  pointerOpened,
  returnFocus,
  afterClose,
}: {
  gate: boolean;
  pointerOpened: boolean;
  returnFocus: HTMLElement | null;
  afterClose: () => void;
}) {
  const { open, dismiss, content } = useSheetMotion(pointerOpened && !gate);
  const env = useConnectionEnvironment();
  const financial = useFinancial();
  const connection = env?.connections.connection.current;
  const [gasUrl, setGasUrl] = useState(connection?.gasUrl ?? "");
  const [secret, setSecret] = useState(connection?.apiSecret ?? "");
  const [showSecret, setShowSecret] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const recoveryTrigger = useRef<HTMLButtonElement>(null);
  const [recovery, setRecovery] = useState<{
    url: string;
    lifetime: number;
  } | null>(null);
  const [copied, setCopied] = useState(false);
  async function save() {
    if (saving || !gasUrl.trim() || !secret.trim()) return;
    setSaving(true);
    setError("");
    try {
      const url = gasUrl.trim(),
        key = secret.trim();
      await new RealAdapter(() => null).validateConnection(url, key);
      env?.connections.setConnection({ gasUrl: url, apiSecret: key });
      dismiss();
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
  const recoveryOpen =
    !!recovery
    && !!financial?.legacyWork
    && recovery.lifetime === financial.connectionLifetime
    && recovery.url === connection?.gasUrl;
  function confirmRecovery() {
    if (!recovery || !financial?.legacyWork || !env) return;
    // Settings may have an unsaved URL, or another tab may have changed the saved one.
    if (
      financial.connectionLifetime !== recovery.lifetime ||
      env.connections.connection.current?.gasUrl !== recovery.url ||
      env.savedGasUrl() !== recovery.url
    ) {
      setError("The Connection changed. Reload the page and review the destination again.");
      return;
    }
    void financial.recoverLegacyWork();
  }
  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (!next && !gate) dismiss();
      }}
    >
      <SheetContent
        {...content}
        placement={gate ? "custom" : "responsive"}
        overlayClassName={gate ? "settings-gate-overlay" : ""}
        className={`settings-panel ${gate ? "settings-gate" : "settings-sheet"}`}
        handle
        onEscapeKeyDown={(event) => {
          content.onEscapeKeyDown();
          guardNestedEscape(event, recoveryOpen ? () => setRecovery(null) : undefined);
        }}
        onOpenAutoFocus={(event) => {
          if (!gate) return;
          const template = event.currentTarget instanceof HTMLElement
            ? event.currentTarget.querySelector("a")
            : null;
          if (template) {
            event.preventDefault();
            template.focus();
          }
        }}
        onKeyDown={(event) => {
          if (event.key !== "Tab" || event.defaultPrevented) return;
          // Radix counts every radio as a scope edge. Tab only visits the checked theme.
          const panel = event.currentTarget;
          const first = panel.querySelector<HTMLElement>(".settings-dismiss, .settings-steps a");
          const last = panel.querySelector<HTMLInputElement>('input[name="theme"]:checked');
          if (!first || !last) return;
          if (event.shiftKey && event.target === first) {
            event.preventDefault();
            last.focus();
          } else if (!event.shiftKey && event.target === last) {
            event.preventDefault();
            first.focus();
          }
        }}
        onCloseAutoFocus={(event) => {
          afterClose();
          event.preventDefault();
          const target = returnFocus?.isConnected && returnFocus !== document.body
            ? returnFocus
            : document.querySelector<HTMLElement>('nav a[aria-current="page"]');
          target?.focus();
        }}
      >
        {gate ? (
          <div className="settings-gate-header">
            <div className="settings-wordmark">
              <span aria-hidden="true">🌻</span>
              <span>I/O money</span>
            </div>
            <SheetTitle asChild>
              <h1>Connect your spreadsheet</h1>
            </SheetTitle>
            <SheetDescription className="settings-gate-intro">
              Follow these steps to get started:
            </SheetDescription>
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
            <div className="settings-heading">
              <SheetTitle>Settings</SheetTitle>
              <SheetClose asChild>
                <button type="button" className="settings-dismiss" aria-label="Close settings">
                  Done
                </button>
              </SheetClose>
            </div>
            <SheetDescription className="settings-description">
              Manage your Connection and preferences on this device.
            </SheetDescription>
          </>
        )}
        <div className="settings-layout">
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void save();
            }}
            className="settings-connection"
            role="group"
            aria-label="Connection"
          >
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
              type="submit"
              className="settings-save"
              disabled={!gasUrl.trim() || !secret.trim()}
              aria-disabled={saving}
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
            {financial?.legacyWork && connection && (
              <div className="settings-legacy">
                <p>
                  Older pending saves are retained but have no known destination.
                  Associate them only if this saved GAS URL is their original destination.
                </p>
                <p>{connection.gasUrl}</p>
                <button
                  type="button"
                  ref={recoveryTrigger}
                  onClick={() => {
                    setError("");
                    setRecovery({ url: connection.gasUrl, lifetime: financial.connectionLifetime });
                  }}
                >
                  Confirm original destination and recover
                </button>
              </div>
            )}
          </form>
          <div className="settings-preferences">
            <section className="settings-keyboard" role="group" aria-labelledby="settings-keyboard-title">
              <div className="settings-keyboard-heading">
                <h2 id="settings-keyboard-title">Keyboard</h2>
                <HelpButton context="Settings" className="settings-help" />
              </div>
              <CharacterShortcutsSwitch />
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
      </SheetContent>
      <AlertDialog
        open={recoveryOpen}
        onOpenChange={(next) => { if (!next) setRecovery(null); }}
      >
        <AlertDialogContent
          className="modal-dialog overlay-content--nested settings-recovery"
          overlayClassName="overlay--nested"
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            const trigger = recoveryTrigger.current ?? content.ref.current?.querySelector<HTMLButtonElement>(".settings-dismiss");
            trigger?.focus();
          }}
        >
          <AlertDialogTitle>Recover older pending saves?</AlertDialogTitle>
          <AlertDialogDescription>
            Confirm that these saves originally belonged to <strong>{recovery?.url}</strong>.
            They may be delivered there on the next sync.
          </AlertDialogDescription>
          <div className="settings-recovery-actions">
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={confirmRecovery}>Recover saves</AlertDialogAction>
          </div>
        </AlertDialogContent>
      </AlertDialog>
    </Sheet>
  );
}
