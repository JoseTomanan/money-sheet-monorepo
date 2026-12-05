"use client";
import { useEffect, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { Home, List, ChartPie, Settings, X, ArrowUp } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  FinancialProvider,
  useConnectionEnvironment,
  useFinancial,
} from "../lib/financial";
import { RealAdapter, userMessage } from "../../frontend/src/lib/adapter-real";
import { ShellProvider, useShell } from "../lib/shell-contract";
import {
  normalizeHomeHash,
  normalizeEntriesHash,
  normalizeWeek,
} from "../lib/routing.mjs";
import { FeatureWiring } from "./feature-wiring";
import { AddEntryButton, CommandMenuButton } from "../features/transactions";
import { SyncStatus } from "./sync-status";
import { CharacterShortcutsSwitch, HelpButton } from "../features/shortcuts";
import { today } from "../../frontend/src/lib/format";
import { weekStartOf, weekLabel } from "../../frontend/src/lib/groupEntries";

type Preference = "system" | "light" | "dark";
function SettingsPanel() {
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
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (gate) setExternalOverlay("settings");
    else if (!open) setExternalOverlay(null);
  }, [gate, open, setExternalOverlay]);
  useEffect(
    () =>
      registerCommands("settings-sync", [
        {
          id: "settings",
          group: "Navigation",
          label: "Settings",
          run: () => {
            setGasUrl(env?.connections.connection.current?.gasUrl ?? "");
            setSecret(env?.connections.connection.current?.apiSecret ?? "");
            setError("");
            setOpen(true);
            setExternalOverlay("settings");
          },
        },
        {
          id: "sync",
          group: "Sync",
          label: financial?.syncStatus.action || "Sync",
          run: () => {
            void financial?.retrySync();
          },
          available: !!financial?.syncStatus.action,
          unavailableReason: "Connect a spreadsheet first.",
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
          setGasUrl(env?.connections.connection.current?.gasUrl ?? "");
          setSecret(env?.connections.connection.current?.apiSecret ?? "");
          setError("");
        }
      }}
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
            <Dialog.Title>
              {gate ? "Connect your spreadsheet" : "Settings"}
            </Dialog.Title>
            {!gate && (
              <Dialog.Close asChild>
                <button className="icon-button" aria-label="Close settings">
                  <X size={20} />
                </button>
              </Dialog.Close>
            )}
          </div>
          <Dialog.Description className="muted">
            Choose how Money Sheet looks on this device.
          </Dialog.Description>
          <fieldset>
            <legend>Connection</legend>
            <label>
              GAS web app URL
              <input
                aria-label="GAS web app URL"
                value={gasUrl}
                onChange={(event) => setGasUrl(event.target.value)}
              />
            </label>
            <label>
              API secret
              <input
                aria-label="API secret"
                type="password"
                value={secret}
                onChange={(event) => setSecret(event.target.value)}
              />
            </label>
            {error && <p role="alert">{error}</p>}
            <button disabled={saving} onClick={() => void save()}>
              Save Connection
            </button>
            {env?.connections.connection.current && (
              <button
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
              <div>
                <p>
                  Older pending saves are retained without a known destination.
                  Associate them only if this URL is their original destination.
                </p>
                <p>{env.connections.connection.current.gasUrl}</p>
                <button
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
          <fieldset>
            <legend>Keyboard</legend>
            <CharacterShortcutsSwitch />
            <HelpButton context="Settings" />
          </fieldset>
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
      You're viewing mock data{" "}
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
  const [week, setWeek] = useState("");
  useEffect(() => {
    const read = () =>
      setWeek(
        normalizeWeek(
          new URL(window.location.href).searchParams.get("week"),
          weekStartOf(today()),
        ),
      );
    read();
    window.addEventListener("popstate", read);
    window.addEventListener("entries-week-change", read);
    return () => {
      window.removeEventListener("popstate", read);
      window.removeEventListener("entries-week-change", read);
    };
  }, [pathname]);
  if (pathname.startsWith("/entries"))
    return <span>{week ? weekLabel(week) : "Entries"}</span>;
  if (pathname === "/") return <span>{month}</span>;
  if (pathname === "/summary/" || pathname === "/summary")
    return <span>Funds health</span>;
  return <Link href="/summary/">Back to Summary</Link>;
}
function ScrollToTop({ pathname }: { pathname: string }) {
  const store = useFinancial();
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const update = () => setScrolled(window.scrollY > 200);
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, [pathname]);
  if (!store?.hasSnapshot || store.loading || store.error || !scrolled)
    return null;
  return (
    <button
      className="scroll-top"
      aria-label="Scroll to top"
      onClick={() =>
        window.scrollTo({
          top: 0,
          behavior: window.matchMedia("(prefers-reduced-motion: reduce)")
            .matches
            ? "instant"
            : "smooth",
        })
      }
    >
      <ArrowUp size={20} />
    </button>
  );
}
export function Shell({ children }: { children: React.ReactNode }) {
  const [month, setMonth] = useState("");
  const pathname = usePathname();
  const router = useRouter();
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
          <header className="topbar flex items-center justify-between">
            <span className="brand text-muted-foreground">
              <HeaderContext pathname={pathname} month={month} />
            </span>
            <div className="header-actions">
              <SyncStatus />
              <CommandMenuButton />
              <HelpButton className="icon-button desktop-help-slot" />
              <SettingsPanel />
            </div>
          </header>
          <main>{children}</main>
          <ScrollToTop pathname={pathname} />
          <AddEntryButton />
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
            <Link
              href="/summary/"
              aria-current={
                pathname.startsWith("/summary") ? "page" : undefined
              }
            >
              <ChartPie size={19} />
              <span>Summary</span>
            </Link>
          </nav>
        </div>
      </ShellProvider>
    </FinancialProvider>
  );
}
