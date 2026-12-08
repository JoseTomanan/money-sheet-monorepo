"use client";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { Icon } from "./ui/icon";
import { useFinancial } from "../lib/financial";
import { CATEGORIES, CATEGORY_ORDER } from "../../legacy/frontend/src/lib/theme";
import { peso, fmtDate, dayOfWeek } from "../../legacy/frontend/src/lib/format";
import {
  recentForDisplay,
  splitRunPositions,
} from "../../legacy/frontend/src/lib/groupEntries";
import { latestEntryDate } from "../../legacy/frontend/src/lib/aggregations";
import { EntryRow } from "./entry-row";
import { LoadError } from "./financial-load-state";

export function Home() {
  const store = useFinancial();
  if (store?.error && !store.hasSnapshot)
    return (
      <LoadError title="Home" message={store.error} retry={() => void store.refreshAll()} />
    );
  if (!store?.hasSnapshot || store.loading)
    return (
      <div
        className="home home-screen skeleton"
        role="status"
        aria-label="Loading your money sheet"
      >
        <div className="page-heading">
          <h1 aria-hidden="true"><span className="skeleton-title" /></h1>
        </div>
        <div className="columns">
          <div>
            <div className="hero card-hero">
              <div className="home-card-label"><span className="skeleton-label" /></div>
              <div className="hero-amount">
                <span><span className="skeleton-label" /></span>
              </div>
            </div>
            <div className="section-heading">
              <h2 aria-hidden="true"><span className="skeleton-label" /></h2>
              <span className="skeleton-label home-link-placeholder" />
            </div>
            <div className="entries latest-card">
              {[88, 64].map((width) => (
                <div className="entry" key={width}>
                  <span className="entry-date"><span className="skeleton-label" /></span>
                  <span className="entry-stripe skeleton-label" />
                  <div className="entry-description-band">
                    <span className="skeleton-row" style={{ width }} />
                  </div>
                  <span className="entry-amount-wrap"><span className="skeleton-row" /></span>
                </div>
              ))}
            </div>
          </div>
          <section className="categories">
            <div className="section-heading">
              <h2 aria-hidden="true"><span className="skeleton-label" /></h2>
              <span className="skeleton-label home-link-placeholder" />
            </div>
            <div className="home-category-rail">
              <div className="category-list">
                {CATEGORY_ORDER.map((key) => (
                  <div className="category" key={key}>
                    <div className="category-label">
                      <span className="dot skeleton-label" />
                      <span className="skeleton-label" />
                    </div>
                    <div className="category-amount">
                      <span><span className="skeleton-label" /></span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>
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
        <p className="home-balance-status" role="status">Balances awaiting sync</p>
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
            <Link href={entriesHref}>All entries <Icon glyph={ChevronRight} size="inline" /></Link>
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
            <Link href="/summary/">See all <Icon glyph={ChevronRight} size="inline" /></Link>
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
