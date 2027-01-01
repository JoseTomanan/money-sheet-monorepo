"use client";

import { ChevronRight } from "lucide-react";
import { Icon } from "./ui/icon";
import { IntentLink } from "./intent-link";
import { useFinancial } from "../lib/financial";
import { CATEGORIES, CATEGORY_ORDER } from "../lib/theme";
import { peso } from "../lib/format";
import { LoadError } from "./financial-load-state";
import { StatisticsUnavailable } from "./statistics-status";
import "./summary.css";

function PaceChart({
  current,
  previous,
  upToDay,
}: {
  current: number[];
  previous: number[];
  upToDay: number;
}) {
  const days = Math.max(current.length, previous.length, 2);
  const last = Math.min(Math.max(upToDay, 1), current.length || 1);
  const currentDays = current.slice(0, last);
  const values = [...currentDays, ...previous];
  const min = Math.min(0, ...values);
  const max = Math.max(min === 0 ? 1 : 0, ...values);
  const x = (i: number) => 6 + (i / (days - 1)) * 308;
  const y = (v: number) => 8 + ((max - v) / (max - min)) * 86;
  const baseline = y(0);
  const path = (values: number[]) =>
    values
      .map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`)
      .join(" ");
  const cur = path(currentDays);
  const prev = path(previous);
  return (
    <div className="pace-chart">
      <svg
        viewBox="0 0 320 110"
        className="summary-chart"
        role="img"
        aria-label="Cumulative spending, This month versus Usual"
      >
        <line x1="6" y1={baseline} x2="314" y2={baseline} stroke="var(--border)" strokeWidth="1" />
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
              d={`${cur} L${x(last - 1).toFixed(1)},${baseline} L6.0,${baseline} Z`}
              fill="var(--accent)"
              opacity=".08"
            />
            <path
              d={cur}
              fill="none"
              stroke="var(--accent)"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {last < current.length && (
              <>
                <line
                  x1={x(last - 1)}
                  y1={y(current[last - 1] ?? 0)}
                  x2={x(last - 1)}
                  y2={baseline}
                  stroke="var(--accent)"
                  strokeWidth="1"
                  strokeDasharray="1 3"
                  opacity=".6"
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
        <text x="6" y="106">1</text>
        <text x="160" y="106" textAnchor="middle">{Math.round(days / 2)}</text>
        <text x="314" y="106" textAnchor="end">{days}</text>
      </svg>
      <div className="pace-legend">
        <span>This month</span>
        {prev && <span>Usual</span>}
      </div>
    </div>
  );
}

function PaceLoading({ announce = false }: { announce?: boolean }) {
  return (
    <div
      className="pace-chart"
      role={announce ? "status" : undefined}
      aria-label={announce ? "Loading statistics" : undefined}
    >
      <div className="summary-chart summary-skeleton" />
      <div className="pace-legend pace-legend-loading">
        <span className="summary-skeleton" />
        <span className="summary-skeleton" />
      </div>
    </div>
  );
}

function BudgetHeading({ showChange }: { showChange: boolean }) {
  return (
    <div className="summary-row summary-labels" role="row">
      <span role="columnheader">Category</span>
      {showChange && <span role="columnheader" aria-label="Change this month">This month</span>}
      <span role="columnheader">Balance</span>
    </div>
  );
}

function SummaryLoading() {
  return (
    <div className="summary-page" role="status" aria-label="Loading your money sheet">
      <div className="page-heading summary-heading">
        <h1 aria-hidden="true"><span className="summary-skeleton summary-title-skeleton" /></h1>
        <span className="summary-route-link summary-deeper">
          <span className="summary-skeleton summary-route-skeleton" />
        </span>
      </div>
      <div className="summary-columns">
        <div className="summary-card summary-list row-group" aria-hidden="true">
          <BudgetHeading showChange />
          {CATEGORY_ORDER.map((key) => (
            <div className="summary-row" key={key}>
              <div className="summary-name">
                <span className="summary-dot summary-skeleton" />
                <span className="summary-skeleton summary-name-skeleton" />
              </div>
              <span className="summary-skeleton summary-change-skeleton" />
              <span className="summary-skeleton summary-value-skeleton" />
            </div>
          ))}
        </div>
        <section>
          <div className="summary-section-heading">
            <h2 aria-hidden="true"><span className="summary-skeleton summary-section-skeleton" /></h2>
            <span className="pace-headline">
              <span className="summary-skeleton summary-pace-headline-skeleton" />
            </span>
          </div>
          <div className="summary-card pace-card">
            <PaceLoading />
          </div>
        </section>
      </div>
    </div>
  );
}

export function Summary() {
  const store = useFinancial();
  if (!store?.hasSnapshot) {
    if (!store?.error) return <SummaryLoading />;
    return (
      <LoadError title="Summary" message={store.error} retry={() => void store.refreshAll()} />
    );
  }
  const showChange = store.hasStats || store.statsPending;
  const rows = CATEGORY_ORDER.map((key) => {
    const balance = store.master.budgets[key] ?? 0;
    const change = store.stats.categoryMonthChange.find((row) => row.category === key)?.netChange ?? 0;
    return {
      key,
      category: CATEGORIES[key],
      balance,
      amount: peso(balance, store.config.currency),
      change: change === 0 ? "" : (change > 0 ? "+" : "") + peso(change, store.config.currency),
      low: balance >= 0 && balance < 1000,
    };
  });
  // Reserve a second line for long currencies and large balances on narrow screens.
  const wideAmounts = rows.some(({ amount, change }) =>
    amount.length > 11 || (store.hasStats && change.length > 11)
  );
  const pace = store.stats.spendingPace;
  const upToDay = Math.min(new Date().getDate(), pace.length || 1);
  const latest = pace[upToDay - 1] ?? pace[pace.length - 1];
  const delta =
    latest && latest.cumulativeThisMonth >= 0 && latest.cumulativeUsual > 0
      ? Math.round(((latest.cumulativeThisMonth - latest.cumulativeUsual) / latest.cumulativeUsual) * 100)
      : null;
  return (
    <div className="summary-page">
      <div className="page-heading summary-heading">
        <h1>Summary</h1>
        <IntentLink className="summary-route-link summary-deeper" href="/summary/statistics/" aria-label="Deeper statistics">
          Deeper stats
          <Icon glyph={ChevronRight} size="inline" />
        </IntentLink>
      </div>
      <div className="summary-columns">
        <div
          className="summary-card summary-list row-group"
          role="table"
          aria-label="Category balances"
          data-balances-only={!showChange || undefined}
          data-wide={wideAmounts || undefined}
        >
          <BudgetHeading showChange={showChange} />
          {rows.map(({ key, category, balance, amount, change, low }) => (
            <div className="summary-row" role="row" key={key} data-low={low || undefined}>
              <div className="summary-name" role="rowheader">
                <span
                  className="summary-dot"
                  style={{
                    "--category-light": category.dot,
                    "--category-dark": category.darkDot,
                  } as React.CSSProperties}
                />
                <span className="summary-category-label">{category.label}</span>
                {low && <span className="sr-only">Low balance</span>}
              </div>
              {store.hasStats ? (
                <span className="summary-change summary-money" role="cell">
                  {change || (
                    <>
                      <span aria-hidden="true">—</span>
                      <span className="sr-only">No change</span>
                    </>
                  )}
                </span>
              ) : store.statsPending && (
                <span role="cell" className="summary-skeleton summary-change-skeleton" />
              )}
              <strong className="summary-money summary-total" role="cell" data-negative={balance < 0 || undefined}>
                {amount}
              </strong>
            </div>
          ))}
        </div>
        <section>
          <div className="summary-section-heading">
            <h2>Spending pace</h2>
            <span className="pace-headline">
              {store.hasStats && latest && latest.cumulativeThisMonth < 0 && (
                <span className="summary-increase">Net refunds</span>
              )}
              {store.hasStats && delta !== null && (
                <span className={delta > 0 ? "summary-decrease" : delta < 0 ? "summary-increase" : undefined}>
                  {`${delta > 0 ? "+" : ""}${delta}% vs usual`}
                </span>
              )}
              {!store.hasStats && store.statsPending && (
                <span className="summary-skeleton summary-pace-headline-skeleton" />
              )}
            </span>
          </div>
          <div className="summary-card pace-card">
            {store.hasStats ? (
              <PaceChart
                current={pace.map((d) => d.cumulativeThisMonth)}
                previous={pace.map((d) => d.cumulativeUsual)}
                upToDay={upToDay}
              />
            ) : store.statsPending ? (
              <PaceLoading announce />
            ) : (
              <div className="pace-chart">
                <div className="summary-chart">
                  <StatisticsUnavailable retry={() => void store.retrySync()} />
                </div>
                <div className="pace-legend pace-legend-loading" aria-hidden="true" />
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
