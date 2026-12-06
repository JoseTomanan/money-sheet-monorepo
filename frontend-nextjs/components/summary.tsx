"use client";
import Link from "next/link";
import { useFinancial } from "../lib/financial";
import { CATEGORIES, CATEGORY_ORDER } from "../../frontend/src/lib/theme";
import { peso } from "../../frontend/src/lib/format";
import { FinancialLoading, LoadError } from "./financial-load-state";
import "./summary.css";

function PaceChart({
  current,
  previous,
}: {
  current: number[];
  previous: number[];
}) {
  const days = Math.max(current.length, previous.length, 2);
  const last = Math.min(Math.max(new Date().getDate(), 1), current.length || 1);
  const max = Math.max(
    current[last - 1] ?? 0,
    previous[previous.length - 1] ?? 0,
    1,
  );
  const x = (i: number) => 6 + (i / (days - 1)) * 308;
  const y = (v: number) => 8 + (1 - v / max) * 86;
  const path = (values: number[]) =>
    values
      .map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`)
      .join(" ");
  const cur = path(current.slice(0, last)),
    prev = path(previous);
  return (
    <div>
      <svg
        viewBox="0 0 320 110"
        className="summary-chart"
        role="img"
        aria-label="Cumulative spending, This month versus Usual"
      >
        <line x1="6" y1="94" x2="314" y2="94" stroke="var(--border)" />
        {prev && (
          <path
            d={prev}
            fill="none"
            stroke="var(--muted-foreground)"
            strokeWidth="1.5"
            strokeDasharray="2 4"
            strokeLinecap="round"
            opacity=".5"
          />
        )}
        {cur && (
          <>
            <path
              d={`${cur} L${x(last - 1)},94 L6,94 Z`}
              fill="var(--accent)"
              opacity=".08"
            />
            <path d={cur} fill="none" stroke="var(--accent)" strokeWidth="2" />
            {last < current.length && (
              <>
                <line
                  x1={x(last - 1)}
                  y1={y(current[last - 1] ?? 0)}
                  x2={x(last - 1)}
                  y2="94"
                  stroke="var(--accent)"
                  strokeDasharray="1 3"
                />
                <circle
                  cx={x(last - 1)}
                  cy={y(current[last - 1] ?? 0)}
                  r="3.5"
                  fill="var(--accent)"
                />
              </>
            )}
          </>
        )}
        <text x="6" y="106">
          1
        </text>
        <text x="160" y="106" textAnchor="middle">
          {Math.round(days / 2)}
        </text>
        <text x="314" y="106" textAnchor="end">
          {days}
        </text>
      </svg>
      <div className="pace-legend">
        <span>This month</span>
        <span>Usual</span>
      </div>
    </div>
  );
}
export function Summary() {
  const store = useFinancial();
  if (!store?.hasSnapshot) {
    if (!store?.error) return <FinancialLoading />;
    return (
      <>
        <div className="page-heading">
          <h1>Summary</h1>
        </div>
        <LoadError
          message={store.error}
          retry={() => void store.refreshAll()}
        />
      </>
    );
  }
  const pace = store.stats.spendingPace;
  const latest =
    pace[Math.min(new Date().getDate(), pace.length || 1) - 1] ??
    pace[pace.length - 1];
  const delta =
    latest && latest.cumulativeUsual > 0
      ? ((latest.cumulativeThisMonth - latest.cumulativeUsual) /
          latest.cumulativeUsual) *
        100
      : null;
  return (
    <div className="summary-page">
      <div className="page-heading summary-heading">
        <div>
          <h1>Summary</h1>
        </div>
        <Link href="/summary/statistics/">Deeper stats ›</Link>
      </div>
      {store.hasStats && store.statsStale && (
        <p className="stats-status" role="status">
          Statistics awaiting sync
        </p>
      )}
      <div className="summary-columns">
        <div className="summary-card summary-list">
          {CATEGORY_ORDER.map((key) => {
            const c = CATEGORIES[key],
              balance = store.master.budgets[key] ?? 0,
              change =
                store.stats.categoryMonthChange.find(
                  (row) => row.category === key,
                )?.netChange ?? 0;
            return (
              <div className="summary-row" key={key} data-low={balance >= 0 && balance < 1000 || undefined}>
                <div className="summary-name">
                  <span
                    className="summary-dot"
                    style={
                      {
                        "--category-light": c.dot,
                        "--category-dark": c.darkDot,
                      } as React.CSSProperties
                    }
                  />
                  {c.label}
                  {balance >= 0 && balance < 1000 && <small>Low</small>}
                </div>
                <div className="summary-value">
                  <strong className={balance < 0 ? "negative" : undefined}>
                    {peso(balance, store.config.currency)}
                  </strong>
                  {store.hasStats ? (
                    <div
                      className="summary-change"
                      aria-label={`This month: ${change > 0 ? "increase" : change < 0 ? "decrease" : "no change"} of ${peso(Math.abs(change), store.config.currency)}`}
                    >
                      <span aria-hidden="true">This month </span>
                      <span aria-hidden="true" className={change > 0 ? "summary-increase" : change < 0 ? "summary-decrease" : undefined}>{change > 0 ? "▲" : change < 0 ? "▼" : "–"}</span>{" "}
                      <span aria-hidden="true">{peso(change, store.config.currency)}</span>
                    </div>
                  ) : (
                    <small>
                      {store.statsPending
                        ? "Loading statistics"
                        : "Statistics unavailable"}
                    </small>
                  )}
                </div>
              </div>
            );
          })}
        </div>
        <section>
          <div className="section-heading">
            <h2>Spending pace</h2>
            {store.hasStats && delta !== null && (
              <span className={delta > 0 ? "negative" : "positive"}>
                {delta >= 0
                  ? `+${delta.toFixed(0)}% faster than usual`
                  : `${Math.abs(delta).toFixed(0)}% slower than usual`}
              </span>
            )}
          </div>
          <div className="summary-card pace-card">
            {store.hasStats ? (
              <PaceChart
                current={pace.map((d) => d.cumulativeThisMonth)}
                previous={pace.map((d) => d.cumulativeUsual)}
              />
            ) : store.statsPending ? (
              <p role="status">Loading statistics</p>
            ) : (
              <p>
                Statistics unavailable.{" "}
                <button onClick={() => void store.retrySync()}>Retry</button>
              </p>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
