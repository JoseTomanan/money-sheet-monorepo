"use client";
import { useShell } from "../lib/shell-contract";
import { useFinancial } from "../lib/financial";
import "./financial-load-state.css";

export function FinancialLoading({ entries = false }: { entries?: boolean }) {
  return (
    <div
      className={`financial-loading${entries ? " loading-entries" : " grid gap-4 px-4 py-3"}`}
      role="status"
      aria-label="Loading your money sheet"
    >
      <div className="loading-heading" aria-hidden="true">
        <div className="skeleton-title" />
      </div>
      {entries && <div className="loading-filters" aria-hidden="true">
        {[0, 1, 2].map((filter) => <div className="skeleton-chip" key={filter} />)}
      </div>}
      {entries && <div className="loading-subheading skeleton-title" aria-hidden="true" />}
      <div
        className={entries ? "loading-rows" : "grid gap-3 rounded-lg border border-border bg-card p-4"}
        aria-hidden="true"
      >
        {Array.from({ length: entries ? 6 : 4 }, (_, row) => (
          <div className="flex items-center gap-3 py-2" key={row}>
            {entries && <div className="loading-date skeleton-label" />}
            <div className="skeleton-row" />
            <div className={entries ? "loading-amount skeleton-row" : "skeleton-label"} />
          </div>
        ))}
      </div>
    </div>
  );
}

export function LoadError({
  title,
  message,
  retry,
}: {
  title?: string;
  message: string;
  retry: () => void;
}) {
  const { commands } = useShell();
  const store = useFinancial();
  const settings = store?.errorIsConnection
    ? commands.find((command) => command.id === "settings")
    : undefined;
  return (
    <>
      {title && <div className="financial-error-heading"><h1>{title}</h1></div>}
      <div className="load-error" role="alert">
        <p className="load-error-title">Could not load data</p>
        <p className="load-error-message">{message}</p>
        <div className="load-error-actions">
          <button className="financial-action" type="button" onClick={retry}>
            Retry
          </button>
          {settings && (
            <button className="financial-settings-action" type="button" onClick={settings.run}>
              Check Settings
            </button>
          )}
        </div>
      </div>
    </>
  );
}
