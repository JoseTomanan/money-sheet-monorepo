"use client";
import Link from "next/link";
import { useFinancial } from "../lib/financial";
import { CATEGORIES, CATEGORY_ORDER } from "../../frontend/src/lib/theme";
import { peso, fmtDate, dayOfWeek } from "../../frontend/src/lib/format";
import {
  recentForDisplay,
  splitRunPositions,
} from "../../frontend/src/lib/groupEntries";
import { latestEntryDate } from "../../frontend/src/lib/aggregations";
import { EntryRow } from "./entry-row";
import { LoadError } from "./financial-load-state";

export function Home() {
  const store = useFinancial();
  if (store?.error && !store.hasSnapshot)
    return (
      <LoadError message={store.error} retry={() => void store.retrySync()} />
    );
  if (!store?.hasSnapshot || store.loading)
    return (
      <div
        className="home home-screen skeleton"
        role="status"
        aria-label="Loading your money sheet"
      >
        <div className="page-heading">
          <div className="skeleton-title" />
        </div>
        <div className="columns">
          <div>
            <div className="hero home-hero-placeholder">
              <div className="skeleton-label" />
              <div className="skeleton-money" />
            </div>
            <div className="home-section-placeholder">
              <div className="skeleton-label" />
            </div>
            <div className="entries home-rows-placeholder">
              {[0, 1].map((row) => (
                <div className="home-row-placeholder" key={row}>
                  <div className="skeleton-label" />
                  <div className="skeleton-row" />
                  <div className="skeleton-row" />
                </div>
              ))}
            </div>
          </div>
          <div>
            <div className="home-section-placeholder">
              <div className="skeleton-label" />
            </div>
            <div className="home-chips-placeholder">
              {[0, 1, 2, 3, 4].map((n) => (
                <div className="skeleton-chip" key={n} />
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  const recent = recentForDisplay(store.entries, 2);
  const positions = splitRunPositions(recent);
  const date = latestEntryDate(store.entries);
  const entriesHref = "/entries/";
  const onHand = store.homeMaster.onHand;
  return (
    <div className="home home-screen">
      {store.error && (
        <LoadError message={store.error} retry={() => void store.retrySync()} />
      )}
      <div className="page-heading">
        <h1>
          {store.config.nickname ? `Hi, ${store.config.nickname}.` : "Hi!"}
        </h1>
      </div>
      {store.homeBalancesEstimated ? (
        <p className="home-balance-status" role="status">Estimated balances · awaiting sync</p>
      ) : store.balancesStale ? (
        <p className="home-balance-status" role="status">{store.syncStatus.action === "Sync now" || store.syncStatus.phase === "busy" ? "Balances awaiting sync" : "Balances may be out of date."}</p>
      ) : null}
      <div className="columns">
        <div>
          <section className="hero card-hero rounded-[var(--radius-lg)]">
            <div className="home-card-label">On hand</div>
            <div className="hero-amount">
              <span className={onHand < 0 ? "home-money-negative" : undefined}>
                {peso(onHand, store.config.currency)}
              </span>
            </div>
          </section>
          <div className="section-heading">
            <h2>
              Latest · {date ? `${dayOfWeek(date)}, ${fmtDate(date)}` : "Today"}
            </h2>
            <Link href={entriesHref}>All entries <span aria-hidden="true">→</span></Link>
          </div>
          <Link href={entriesHref} className="latest-link" aria-label="Go to entries">
            <div className="entries latest-card">
              {recent.length ? (
                recent.map((entry, i) => (
                  <EntryRow
                    key={entry.id}
                    entry={entry}
                    position={positions[i]}
                    currency={store.config.currency}
                  />
                ))
              ) : (
                <p className="empty">No entries yet.</p>
              )}
            </div>
          </Link>
        </div>
        <section className="categories">
          <div className="section-heading">
            <h2>By category</h2>
            <Link href="/summary/">See all <span aria-hidden="true">→</span></Link>
          </div>
          <div className="home-category-rail">
            <div className="category-list">
              {CATEGORY_ORDER.map((key) => {
                const c = CATEGORIES[key];
                return (
                  <div
                    className="category"
                    key={key}
                    style={
                      {
                        "--category-pastel": c.pastel,
                        "--category-dot": c.dot,
                        "--category-color": c.color,
                        "--category-dark-dot": c.darkDot,
                        "--category-dark-color": c.darkColor,
                      } as React.CSSProperties
                    }
                  >
                    <div className="category-label">
                      <span className="dot" />
                      {c.label}
                    </div>
                    <div className="category-amount">
                      <span>
                        {peso(store.homeMaster.budgets[key] ?? 0, store.config.currency)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
