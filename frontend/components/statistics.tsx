"use client";

import { useState } from "react";
import { useFinancial } from "../lib/financial";
import { CATEGORIES, CATEGORY_ORDER } from "../lib/theme";
import { peso } from "../lib/format";
import type { StatsWindow } from "../lib/types";
import { LoadError } from "./financial-load-state";
import { StatisticsStatus, StatisticsUnavailable } from "./statistics-status";
import "./summary.css";

const WINDOWS: readonly [StatsWindow, string][] = [
  ["30d", "30 days"],
  ["3mo", "3 months"],
  ["12mo", "12 months"],
];

function StatisticsLoading() {
  return (
    <div role="status" aria-label="Loading statistics">
      <div className="stats-windows stats-windows-loading" aria-hidden="true">
        {WINDOWS.map(([key]) => <span className="summary-skeleton" key={key} />)}
      </div>
      <div className="stats-columns" aria-hidden="true">
        <section>
          <div className="summary-card stats-net stats-net-loading">
            <span>Net</span>
            <div className="summary-skeleton summary-value-skeleton" />
          </div>
          <div className="summary-card stats-flow stats-flow-loading">
            {["Incoming", "Outgoing"].map((label) => (
              <div className="flow-readout" key={label}>
                <div className="flow-area summary-skeleton" />
                <div>
                  <div className="stats-secondary-label">{label}</div>
                  <span className="summary-skeleton summary-value-skeleton" />
                </div>
              </div>
            ))}
          </div>
        </section>
        <section>
          <div className="summary-section-heading"><h2>Spending</h2></div>
          <div className="summary-card stats-categories stats-categories-loading row-group">
            {CATEGORY_ORDER.map((key) => (
              <div className="stats-category" key={key}>
                <div className="stats-category-line">
                  <div className="summary-skeleton summary-name-skeleton" />
                  <div className="summary-skeleton summary-value-skeleton" />
                </div>
                <div className="stats-track summary-skeleton" />
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}

export function Statistics() {
  const store = useFinancial();
  const [selected, setSelected] = useState<StatsWindow>("30d");
  const header = (
    <div className="page-heading summary-heading">
      <h1>Deeper stats</h1>
    </div>
  );

  if (store?.error && !store.hasSnapshot) {
    return (
      <LoadError title="Deeper stats" message={store.error} retry={() => void store.refreshAll()} />
    );
  }

  if (!store || !store.hasStats) {
    return (
      <div className="summary-page">
        {header}
        {!store || store.statsPending ? (
          <StatisticsLoading />
        ) : (
          <StatisticsUnavailable retry={() => void store.retrySync()} />
        )}
      </div>
    );
  }

  const totals = store.stats.windowTotals.find((row) => row.window === selected)
    ?? { incoming: 0, outgoing: 0, net: 0 };
  const cats = CATEGORY_ORDER.map((key) => ({
    key,
    category: CATEGORIES[key],
    outgoing:
      store.stats.windowCategorySpend.find(
        (row) => row.window === selected && row.category === key,
      )?.outgoing ?? 0,
  })).sort((a, b) => b.outgoing - a.outgoing);
  const spend = cats.filter(({ outgoing }) => outgoing > 0);
  const spendTotal = spend.reduce((sum, cat) => sum + cat.outgoing, 0);
  const maxSpend = Math.max(spend[0]?.outgoing ?? 0, 1);
  const flowMax = Math.max(Math.abs(totals.incoming), Math.abs(totals.outgoing), 1);
  const signedFlow = totals.incoming < 0 || totals.outgoing < 0;
  const net = totals.net;
  const money = (value: number) => peso(value, store.config.currency);
  return (
    <div className="summary-page">
      {header}
      <StatisticsStatus />
      <fieldset className="stats-windows" aria-label="Rolling window">
        {WINDOWS.map(([value, label]) => (
          <label key={value}>
            <input
              type="radio"
              name="window"
              value={value}
              checked={selected === value}
              onChange={() => setSelected(value)}
            />
            <span>{label}</span>
          </label>
        ))}
      </fieldset>
      <div className="stats-columns">
        <section>
          <div className="summary-card stats-net">
            <h2>Net</h2>
            <strong
              className="summary-money summary-total"
              data-positive={net > 0 || undefined}
              data-negative={net < 0 || undefined}
            >
              {net > 0 && "+"}{money(net)}
            </strong>
          </div>
          <div className="summary-card stats-flow" data-signed={signedFlow || undefined}>
            {(
              [
                ["Incoming", totals.incoming],
                ["Outgoing", totals.outgoing],
              ] as const
            ).map(([label, value]) => (
              <div className="flow-readout" key={label}>
                <div className="flow-area">
                  <div
                    className={label === "Incoming" ? "flow-bar incoming" : "flow-bar"}
                    data-negative={value < 0 || undefined}
                    style={{ height: `${value === 0 ? 0 : Math.max((Math.abs(value) / flowMax) * (signedFlow ? 50 : 100), 2)}%` }}
                  />
                </div>
                <div>
                  <div className="stats-secondary-label">{label}</div>
                  <span className="summary-money">{money(value)}</span>
                </div>
              </div>
            ))}
          </div>
        </section>
        <section>
          <div className="summary-section-heading">
            <h2>Spending</h2>
            {spendTotal === 0 && (
              <div className="stats-no-spend">
                {totals.outgoing < 0 ? "Net refunds" : "No spending"}
              </div>
            )}
          </div>
          <div className="summary-card stats-categories">
            <div className="row-group">
              {cats.map(({ key, category, outgoing }) => (
                <div className="stats-category" key={key} data-empty={outgoing === 0 || undefined}>
                  <div className="stats-category-line">
                    <span
                      className="summary-dot"
                      style={{
                        "--category-light": category.dot,
                        "--category-dark": category.darkDot,
                      } as React.CSSProperties}
                    />
                    <span className="stats-category-label">{category.label}</span>
                    <span className="stats-category-percent">
                      {outgoing < 0 ? "Refund" : outgoing > 0 ? `${((outgoing / spendTotal) * 100).toFixed(1)}%` : null}
                    </span>
                    <div className="stats-category-amount">
                      <span className="summary-money">{money(outgoing)}</span>
                    </div>
                  </div>
                  <div
                    className="stats-track"
                    style={{
                      "--category-light": category.pastel,
                      "--category-dark": category.darkSoft,
                    } as React.CSSProperties}
                  >
                    <div
                      style={{
                        width: `${(Math.max(outgoing, 0) / maxSpend) * 100}%`,
                        "--category-light": category.color,
                        "--category-dark": category.darkColor,
                      } as React.CSSProperties}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
