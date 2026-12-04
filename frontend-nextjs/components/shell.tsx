"use client";
import { useEffect, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { Home, List, Settings, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { FinancialProvider } from "../lib/financial";
import { ShellProvider, useShell } from "../lib/shell-contract";
import { normalizeHomeHash, normalizeEntriesHash } from "../lib/routing.mjs";
import { FeatureWiring } from "./feature-wiring";

type Preference = "system" | "light" | "dark";
function SettingsPanel() {
  const { setExternalOverlay } = useShell();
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
      onOpenChange={(open) => setExternalOverlay(open ? "settings" : null)}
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
export function Shell({ children }: { children: React.ReactNode }) {
  const [month, setMonth] = useState("");
  const router = useRouter();
  const pathname = usePathname();
  useEffect(() => {
    setMonth(
      new Date().toLocaleString("en-PH", { month: "long", year: "numeric" }),
    );
  }, []);
  useEffect(() => {
    const normalize = () => {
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
        <div className="banner">You&apos;re viewing mock data</div>
        <div className="app">
          <header className="topbar">
            <span className="brand">{month}</span>
            <SettingsPanel />
          </header>
          <main>{children}</main>
          <nav className="dock" aria-label="Main navigation">
            <Link href="/" aria-current={pathname === "/" ? "page" : undefined}>
              <Home size={19} />
              <span>Home</span>
            </Link>
            <Link
              href="/entries/"
              aria-current={
                pathname.startsWith("/entries") ? "page" : undefined
              }
            >
              <List size={19} />
              <span>Entries</span>
            </Link>
          </nav>
        </div>
      </ShellProvider>
    </FinancialProvider>
  );
}
