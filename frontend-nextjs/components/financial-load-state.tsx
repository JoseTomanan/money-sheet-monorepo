"use client";
import { useShell } from "../lib/shell-contract";
import { useFinancial } from "../lib/financial";
import "./financial-load-state.css";

export function EntriesLoading() {
  return (
    <div
      className="loading-entries"
      role="status"
      aria-label="Loading your money sheet"
    >
      <div className="loading-heading" aria-hidden="true">
        <div className="skeleton-title" />
      </div>
      <div className="loading-filters" aria-hidden="true">
        {[0, 1, 2].map((filter) => <div className="skeleton-chip" key={filter} />)}
      </div>
      <div className="loading-subheading skeleton-title" aria-hidden="true" />
      <div className="loading-rows" aria-hidden="true">
        {Array.from({ length: 6 }, (_, row) => (
          <div className="flex items-center gap-3 py-2" key={row}>
            <div className="loading-date skeleton-label" />
            <div className="skeleton-row" />
            <div className="loading-amount skeleton-row" />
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
