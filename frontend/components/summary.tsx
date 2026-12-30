"use client";

import { ChevronDown, ChevronRight, ChevronUp, Minus } from "lucide-react";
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

function MonthChangeLoading({ announce = false }: { announce?: boolean }) {
  return (
    <div className="summary-change" aria-label={announce ? "Loading statistics" : undefined}>
      <span className="summary-skeleton summary-change-skeleton" />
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
        <div className="summary-card summary-list row-group">
          {CATEGORY_ORDER.map((key) => (
            <div className="summary-row" key={key}>
              <div className="summary-name">
                <span className="summary-dot summary-skeleton" />
                <span className="summary-skeleton summary-name-skeleton" />
              </div>
              <div className="summary-value">
                <strong className="summary-money summary-total">
                  <span className="summary-skeleton summary-value-skeleton" />
                </strong>
                <MonthChangeLoading />
              </div>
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
  const pace = store.stats.spendingPace;
  const upToDay = Math.min(new Date().getDate(), pace.length || 1);
  const latest = pace[upToDay - 1] ?? pace[pace.length - 1];
  const delta =
    latest && latest.cumulativeThisMonth >= 0 && latest.cumulativeUsual > 0
      ? ((latest.cumulativeThisMonth - latest.cumulativeUsual) /
          latest.cumulativeUsual) * 100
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
        <div className="summary-card summary-list row-group">
          {CATEGORY_ORDER.map((key) => {
            const category = CATEGORIES[key];
            const balance = store.master.budgets[key] ?? 0;
            const change = store.stats.categoryMonthChange.find((row) => row.category === key)?.netChange ?? 0;
            const low = balance >= 0 && balance < 1000;
            const amount = peso(Math.abs(change), store.config.currency);
            const monthChange = change > 0 ? `increase of ${amount}`
              : change < 0 ? `decrease of ${amount}`
              : `no change, ${amount}`;
            return (
              <div className="summary-row" key={key} data-low={low || undefined}>
                <div className="summary-name">
                  <span
                    className="summary-dot"
                    style={{
                      "--category-light": category.dot,
                      "--category-dark": category.darkDot,
                    } as React.CSSProperties}
                  />
                  <span className="summary-category-label">{category.label}</span>
                  {low && <span className="summary-low-label">Low</span>}
                </div>
                <div className="summary-value">
                  <strong className="summary-money summary-total" data-negative={balance < 0 || undefined}>
                    {peso(balance, store.config.currency)}
                  </strong>
                  {store.hasStats ? (
                    <div className="summary-change" role="group" aria-label={`This month: ${monthChange}`}>
                      <span aria-hidden="true">This month</span>
                      <span aria-hidden="true" className={change > 0 ? "summary-increase" : change < 0 ? "summary-decrease" : undefined}>
                        <Icon glyph={change > 0 ? ChevronUp : change < 0 ? ChevronDown : Minus} size="inline" />
                      </span>
                      <span aria-hidden="true">
                        <span className="summary-money" data-negative={change < 0 || undefined}>
                          {peso(change, store.config.currency)}
                        </span>
                      </span>
                    </div>
                  ) : store.statsPending ? (
                    <MonthChangeLoading announce />
                  ) : (
                    <span className="summary-change summary-row-unavailable">Statistics unavailable</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
        <section>
          <div className="summary-section-heading">
            <h2>Spending pace</h2>
            <span className="pace-headline">
              {store.hasStats && latest && latest.cumulativeThisMonth < 0 && (
                <span className="summary-increase">Net refunds this month</span>
              )}
              {store.hasStats && delta !== null && (
                <span className={delta > 0 ? "summary-decrease" : "summary-increase"}>
                  {delta >= 0 ? `+${delta.toFixed(0)}% faster than usual` : `${Math.abs(delta).toFixed(0)}% slower than usual`}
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
