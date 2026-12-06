"use client";
import { useShell } from "../lib/shell-contract";
import "./financial-load-state.css";

export function FinancialLoading({ entries = false }: { entries?: boolean }) {
  return (
    <div
      className={`financial-loading grid gap-4 px-4 py-3${entries ? " loading-entries" : ""}`}
      role="status"
      aria-label="Loading your money sheet"
    >
      <div className="skeleton-title" aria-hidden="true" />
      {entries && <div className="loading-filters" aria-hidden="true">
        {[0, 1, 2].map((filter) => <div className="skeleton-chip" key={filter} />)}
      </div>}
      {entries && <div className="loading-subheading skeleton-title" aria-hidden="true" />}
      <div
        className={`grid gap-3 rounded-lg border border-border bg-card p-4${entries ? " loading-rows" : ""}`}
        aria-hidden="true"
      >
        {Array.from({ length: entries ? 6 : 4 }, (_, row) => (
          <div className="flex items-center gap-3 py-2" key={row}>
            {entries && <div className="loading-date skeleton-label" />}
            <div className="skeleton-row" />
            <div className="skeleton-label" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function LoadError({
  message,
  retry,
}: {
  message: string;
  retry: () => void;
}) {
  const { commands } = useShell();
  const settings = commands.find((command) => command.id === "settings");
  return (
    <div className="load-error" role="alert">
      <strong>Could not load data</strong>
      <p>{message}</p>
      <button className="financial-action" type="button" onClick={retry}>
        Retry
      </button>
      {settings && <button className="financial-settings-action" type="button" onClick={settings.run}>
        Check Settings
      </button>}
    </div>
  );
}
