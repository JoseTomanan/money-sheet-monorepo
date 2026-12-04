"use client";
import { useEffect, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { Home, Settings, X } from "lucide-react";
import Link from "next/link";
import { FinancialProvider } from "../lib/financial";
import { ShellProvider, useShell } from "../lib/shell-contract";
import { normalizeHomeHash } from "../lib/routing.mjs";
import { FeatureWiring } from "./feature-wiring";
import { AddEntryButton, CommandMenuButton } from "../features/transactions";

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
        <div className="banner">You&apos;re viewing mock data</div>
        <div className="app">
          <header className="topbar">
            <span className="brand">{month}</span>
            <CommandMenuButton />
            <SettingsPanel />
          </header>
          <main>{children}</main>
          <AddEntryButton />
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
