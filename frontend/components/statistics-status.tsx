"use client";

import { useFinancial } from "../lib/financial";

export function StatisticsStatus() {
  const store = useFinancial();
  const message = !store ? null : !store.hasStats
    ? store.statsPending ? "Statistics awaiting first update" : "Statistics unavailable"
    : !store.hasSnapshot
      ? "Balances awaiting first update"
      : store.balancesStale || store.statisticsAwaitingSync
        ? "Balances awaiting sync"
        : store.statsStale
          ? "Statistics awaiting sync"
          : null;
  return message
    ? <p className="stats-status" role="status">{message}</p>
    : <div className="stats-status" aria-hidden="true" />;
}

export function StatisticsUnavailable({ retry }: { retry: () => void }) {
  return (
    <p className="stats-unavailable">
      Statistics unavailable.{" "}
      <button type="button" onClick={retry}>Retry</button>
    </p>
  );
}
