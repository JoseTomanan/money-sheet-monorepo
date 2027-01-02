"use client";
import { IntentLink } from "./intent-link";
import { ChevronRight, Wallet } from "lucide-react";
import { Icon } from "./ui/icon";
import { useDesktopLayout } from "../lib/use-desktop-layout";
import { useFinancial } from "../lib/financial";
import { CATEGORIES, CATEGORY_ORDER } from "../lib/theme";
import { peso } from "../lib/format";
import { recentForDisplay, splitRunPositions } from "../lib/groupEntries";
import { EntryGroup, EntryRow } from "./entry-row";
import { LoadError } from "./financial-load-state";

export function Home() {
  const store = useFinancial();
  const desktop = useDesktopLayout();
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
        <div className="page-heading" key="heading">
          <h1 aria-hidden="true"><span className="skeleton-title" /></h1>
        </div>
        <div className="columns" key="columns">
          <div>
            <div className="hero">
              <div className="home-card-label">
                <Icon glyph={Wallet} size="prominent" />
                <span className="skeleton-label">On hand</span>
              </div>
              <div className="hero-amount">
                <span><span className="skeleton-label" /></span>
              </div>
            </div>
            <div className="section-heading">
              <h2 aria-hidden="true"><span className="skeleton-label" /></h2>
              <span className="skeleton-label home-link-placeholder" />
            </div>
            <EntryGroup className="entries latest-card">
              {(desktop ? [88, 64, 108, 80] : [88, 64]).map((width) => (
                <div className="entry" key={width}>
                  <span className="entry-date"><span className="skeleton-label" /></span>
                  <span className="entry-stripe skeleton-label" />
                  <div className="entry-description-band">
                    <span className="skeleton-row" style={{ width }} />
                  </div>
                  <span className="entry-amount-wrap"><span className="skeleton-row" /></span>
                </div>
              ))}
            </EntryGroup>
          </div>
          <section className="categories">
            <div className="section-heading">
              <h2 aria-hidden="true"><span className="skeleton-label" /></h2>
              <span className="skeleton-label home-link-placeholder" />
            </div>
            <div className="category-list row-group">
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
          </section>
        </div>
      </div>
    );
  const recent = recentForDisplay(store.entries, desktop ? 4 : 2);
  const positions = splitRunPositions(recent);
  const entriesHref = "/entries/";
  const onHand = store.homeMaster.onHand;
  const onHandAmount = peso(onHand, store.config.currency);
  return (
    <div className="home home-screen">
      {store.error && (
        <LoadError message={store.error} retry={() => void store.retrySync()} />
      )}
      <div className="page-heading" key="heading">
        <h1>
          {store.config.nickname ? <>Hi, <bdi>{store.config.nickname}</bdi>.</> : "Overview"}
        </h1>
      </div>
      <div className="columns" key="columns">
        <div>
          <section className="hero">
            <div className="home-card-label">
              <Icon glyph={Wallet} size="prominent" />
              On hand
            </div>
            <div className="hero-amount" data-long={onHandAmount.length >= 16 || undefined}>
              <span className={onHand < 0 ? "home-money-negative" : undefined}>
                {onHandAmount}
              </span>
            </div>
          </section>
          <div className="section-heading">
            <h2>Recent entries</h2>
            <IntentLink href={entriesHref}>All entries <Icon glyph={ChevronRight} size="inline" /></IntentLink>
          </div>
          <IntentLink href={entriesHref} className="latest-link" aria-label="Go to entries">
            <EntryGroup className="entries latest-card">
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
            </EntryGroup>
          </IntentLink>
        </div>
        <section className="categories">
          <div className="section-heading">
            <h2>By category</h2>
            <IntentLink href="/summary/">See all <Icon glyph={ChevronRight} size="inline" /></IntentLink>
          </div>
          <div className="category-list row-group">
            {CATEGORY_ORDER.map((key) => {
              const category = CATEGORIES[key];
              const balance = store.homeMaster.budgets[key] ?? 0;
              return (
                <div
                  className="category"
                  key={key}
                  data-negative={balance < 0 || undefined}
                  style={
                    {
                      "--category-pastel": category.pastel,
                      "--category-dot": category.dot,
                      "--category-color": category.color,
                      "--category-dark-dot": category.darkDot,
                      "--category-dark-color": category.darkColor,
                    } as React.CSSProperties
                  }
                >
                  <div className="category-label">
                    <span className="dot" />
                    {category.label}
                  </div>
                  <div className="category-amount">
                    <span>{peso(balance, store.config.currency)}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
