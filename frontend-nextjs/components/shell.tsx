"use client";
import { useEffect, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { Home, Settings, X } from "lucide-react";
import Link from "next/link";
import { FinancialProvider, useConnectionEnvironment, useFinancial } from "../lib/financial";
import { RealAdapter, userMessage } from "../../frontend/src/lib/adapter-real";
import { ShellProvider, useShell } from "../lib/shell-contract";
import { normalizeHomeHash } from "../lib/routing.mjs";
import { FeatureWiring } from "./feature-wiring";
import { SyncStatus } from "./sync-status";

type Preference = "system" | "light" | "dark";
function SettingsPanel() {
  const { setExternalOverlay } = useShell();
  const env = useConnectionEnvironment();
  const [gasUrl, setGasUrl] = useState("");
  const [secret, setSecret] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  async function save() {
    setSaving(true); setError("");
    try {
      const url = gasUrl.trim(), key = secret.trim();
      await new RealAdapter(() => null).validateConnection(url, key);
      env?.connections.setConnection({ gasUrl: url, apiSecret: key });
    } catch (cause) { setError(userMessage(cause)); } finally { setSaving(false); }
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
      onOpenChange={(open) => { setExternalOverlay(open ? "settings" : null); if (open) { setGasUrl(env?.connections.connection.current?.gasUrl ?? ""); setSecret(env?.connections.connection.current?.apiSecret ?? ""); setError(""); } }}
    >
      <Dialog.Trigger asChild>
        <button className="icon-button" aria-label="Settings">
          <Settings size={20} />
        </button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="overlay" />
        <Dialog.Content className="settings">
          <div className="settings-heading">
            <Dialog.Title>Settings</Dialog.Title>
            <Dialog.Close asChild>
              <button className="icon-button" aria-label="Close settings">
                <X size={20} />
              </button>
            </Dialog.Close>
          </div>
          <Dialog.Description className="muted">
            Choose how Money Sheet looks on this device.
          </Dialog.Description>
          <fieldset>
            <legend>Connection</legend>
            <label>GAS web app URL<input aria-label="GAS web app URL" value={gasUrl} onChange={event => setGasUrl(event.target.value)} /></label>
            <label>API secret<input aria-label="API secret" type="password" value={secret} onChange={event => setSecret(event.target.value)} /></label>
            {error && <p role="alert">{error}</p>}
            <button disabled={saving} onClick={() => void save()}>Save Connection</button>
          </fieldset>
          <fieldset>
            <legend>Appearance</legend>
            <div className="theme-options">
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
          </fieldset>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
function MockBanner() {
  const env = useConnectionEnvironment();
  useFinancial();
  return env?.connections.mockMode.current ? <div className="banner">You're viewing mock data</div> : null;
}
export function Shell({ children }: { children: React.ReactNode }) {
  const [month, setMonth] = useState("");
  useEffect(() => {
    setMonth(
      new Date().toLocaleString("en-PH", { month: "long", year: "numeric" }),
    );
  }, []);
  useEffect(() => {
    const normalize = () => normalizeHomeHash(window.location, window.history);
    normalize();
    window.addEventListener("hashchange", normalize);
    return () => window.removeEventListener("hashchange", normalize);
  }, []);
  return (
    <FinancialProvider>
      <ShellProvider>
        <FeatureWiring />
        <SyncStatus />
        <MockBanner />
        <div className="app">
          <header className="topbar">
            <span className="brand">{month}</span>
            <SettingsPanel />
          </header>
          <main>{children}</main>
          <nav className="dock" aria-label="Main navigation">
            <Link href="/" aria-current="page">
              <Home size={19} />
              <span>Home</span>
            </Link>
          </nav>
        </div>
      </ShellProvider>
    </FinancialProvider>
  );
}


