"use client";
import { useNoticeFocus } from "./ui/use-notice-focus";
import { prefetchOnIntent } from "../lib/prefetch";
import { useShell } from "../lib/shell-contract";
import { useFinancial } from "../lib/financial";
import { useDesktopLayout } from "../lib/use-desktop-layout";
import { EntryGroup } from "./entry-row";
import "./financial-load-state.css";

export function EntriesLoading() {
  const desktop = useDesktopLayout();
  return (
    <div
      className="entries-view loading-entries"
      role="status"
      aria-label="Loading your money sheet"
    >
      <div className="page-heading entries-heading" aria-hidden="true">
        <div className="entries-title">
          <h1><span className="skeleton-title" /></h1>
          <span className="entries-count"><span className="skeleton-label" /></span>
        </div>
        <span className="entries-redistribute loading-entry-action"><span className="skeleton-label" /></span>
        <span className="loading-entry-action"><span className="skeleton-label" /></span>
      </div>
      <div className="entries-body" aria-hidden="true">
        <div className="entries-filter-panel">
          <div className="entries-filters">
            {desktop && (
              <>
                <span className="entries-week-placeholder">
                  <span className="home-context-placeholder" />
                </span>
                <span className="entries-week-placeholder">
                  <span className="home-context-placeholder entries-direction-placeholder" />
                </span>
              </>
            )}
            <div className="entries-categories">
              {[28, 52, 64, 44].map((width) => (
                <span className="loading-filter-option" key={width}>
                  <span className="skeleton-label" style={{ width }} />
                </span>
              ))}
            </div>
          </div>
        </div>
        <div className="entries-list">
          <div className="entries-date-groups">
            {[[96, 134], [124], [148, 86, 110]].map((widths) => (
              <EntryGroup key={widths[0]}>
                {widths.map((width) => (
                  <div className="entry" key={width}>
                    <span className="entry-date"><span className="skeleton-label" /></span>
                    <span className="entry-stripe skeleton-label" />
                    <span className="entry-description-band">
                      <span className="skeleton-row" style={{ width }} />
                    </span>
                    <span className="entry-amount-wrap"><span className="skeleton-row" /></span>
                  </div>
                ))}
              </EntryGroup>
            ))}
            <span className="entries-add entries-add-populated"><span className="skeleton-label" /></span>
          </div>
        </div>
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
  const focus = useNoticeFocus();
  const { commands } = useShell();
  const store = useFinancial();
  const settings = store?.errorIsConnection
    ? commands.find((command) => command.id === "settings")
    : undefined;
  return (
    <>
      {title && <div className="page-heading"><h1>{title}</h1></div>}
      <div className="load-error" {...focus} role="alert">
        <p className="load-error-title">Could not load data</p>
        <p className="load-error-message">{message}</p>
        <div className="load-error-actions">
          <button className="load-error-retry" type="button" onClick={retry}>
            Retry
          </button>
          {settings && (
            <button
              className="load-error-settings"
              {...prefetchOnIntent(settings.prefetch)}
              type="button"
              onClick={(event) => settings.run(event.detail > 0 ? "pointer" : "keyboard")}
            >
              Check Settings
            </button>
          )}
        </div>
      </div>
    </>
  );
}
