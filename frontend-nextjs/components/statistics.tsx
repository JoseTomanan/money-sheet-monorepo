"use client";
import { useState } from "react";
import { useFinancial } from "../lib/financial";
import { CATEGORIES, CATEGORY_ORDER } from "../../frontend/src/lib/theme";
import { peso } from "../../frontend/src/lib/format";
import type { StatsWindow } from "../../frontend/src/lib/types";
import "./summary.css";

export function Statistics() {
  const store = useFinancial();
  const [selected, setSelected] = useState<StatsWindow>("30d");
  const header = (
    <div className="page-heading">
      <h1>Deeper stats</h1>
    </div>
  );
  if (!store || (store.statsPending && !store.hasStats))
    return (
      <div className="summary-page">
        {header}
        <p className="loading" role="status">
          Loading statistics
        </p>
      </div>
    );
  if (!store.hasStats)
    return (
      <div className="summary-page">
        {header}
        <p className="stats-status">
          Statistics unavailable.{" "}
          <button onClick={() => void store.retrySync()}>Retry</button>
        </p>
      </div>
    );
  const totals = store.stats.windowTotals.find(
    (row) => row.window === selected,
  ) ?? { incoming: 0, outgoing: 0, net: 0 };
  const cats = CATEGORY_ORDER.map((key) => ({
    key,
    c: CATEGORIES[key],
    outgoing:
      store.stats.windowCategorySpend.find(
        (row) => row.window === selected && row.category === key,
      )?.outgoing ?? 0,
  })).sort((a, b) => b.outgoing - a.outgoing);
  const total = cats.reduce((sum, cat) => sum + cat.outgoing, 0),
    max = Math.max(...cats.map((cat) => cat.outgoing), 1),
    flowMax = Math.max(totals.incoming, totals.outgoing, 1);
  const money = (value: number) => peso(value, store.config.currency);
  return (
    <div className="summary-page">
      {header}
      {store.statsStale && (
        <p className="stats-status" role="status">
          Statistics awaiting sync
        </p>
      )}
      <fieldset className="stats-windows">
        <legend className="sr-only">Rolling window</legend>
        {(
          [
            ["30d", "30 days"],
            ["3mo", "3 months"],
            ["12mo", "12 months"],
          ] as const
        ).map(([value, label]) => (
          <label key={value}>
            <input
              type="radio"
              name="window"
              checked={selected === value}
              onChange={() => setSelected(value)}
            />
            <span>{label}</span>
          </label>
        ))}
      </fieldset>
      <div className="stats-columns">
        <div>
          <div className="section-heading">
            <h2>Flow</h2>
          </div>
          <div className="summary-card stats-flow">
            {(
              [
                ["Incoming", totals.incoming],
                ["Outgoing", totals.outgoing],
              ] as const
            ).map(([label, value]) => (
              <div key={label}>
                <div className="flow-area">
                  <div
                    className={
                      label === "Incoming" ? "flow-bar incoming" : "flow-bar"
                    }
                    style={{
                      height: `${value <= 0 ? 0 : Math.max((value / flowMax) * 100, 2)}%`,
                    }}
                  />
                </div>
                <div className="muted">{label}</div>
                <strong>{money(value)}</strong>
              </div>
            ))}
          </div>
          <div className="summary-card stats-net" data-negative={totals.net < 0 || undefined}>
            <div>
              <div className="muted">Net over the window</div>
              <span className={totals.net >= 0 ? "positive" : "negative"}>
                {totals.net >= 0 ? "Grew" : "Shrank"}
              </span>
            </div>
            <strong><span className={totals.net >= 0 ? "summary-increase" : "summary-decrease"} aria-hidden="true">{totals.net >= 0 ? "▲" : "▼"} </span>{money(totals.net)}</strong>
          </div>
        </div>
        <section>
          <div className="section-heading">
            <h2>Where it went</h2>
          </div>
          <div className="summary-card stats-categories">
            <div className="stats-distribution">
              {total > 0 ? (
                cats
                  .filter((cat) => cat.outgoing > 0)
                  .map((cat) => (
                    <div
                      key={cat.key}
                      title={`${cat.c.label}: ${money(cat.outgoing)}`}
                      style={
                        {
                          flexGrow: cat.outgoing,
                          "--category-light": cat.c.color,
                          "--category-dark": cat.c.darkColor,
                        } as React.CSSProperties
                      }
                    />
                  ))
              ) : (
                <div className="stats-empty-bar" />
              )}
            </div>
            {total <= 0 && (
              <p className="stats-no-spend">No spending in this window.</p>
            )}
            {cats.map((cat) => (
              <div className="stats-category" key={cat.key}>
                <div className="stats-category-line">
                  <span
                    className="summary-dot"
                    style={
                      {
                        "--category-light": cat.c.dot,
                        "--category-dark": cat.c.darkDot,
                      } as React.CSSProperties
                    }
                  />
                  <span>{cat.c.label}</span>
                  <small>
                    {total > 0
                      ? ((cat.outgoing / total) * 100).toFixed(1)
                      : "0.0"}
                    %
                  </small>
                  <strong>{money(cat.outgoing)}</strong>
                </div>
                <div
                  className="stats-track"
                  style={
                    {
                      "--category-light": cat.c.pastel,
                      "--category-dark": cat.c.darkSoft,
                    } as React.CSSProperties
                  }
                >
                  <div
                    style={
                      {
                        width: `${(cat.outgoing / max) * 100}%`,
                        "--category-light": cat.c.color,
                        "--category-dark": cat.c.darkColor,
                      } as React.CSSProperties
                    }
                  />
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
