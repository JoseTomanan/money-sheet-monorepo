"use client";
import { Suspense } from "react";
import { EntriesFeature } from "../features/entries";
import { SummaryFeature } from "../features/summary";
import { TransactionsFeature } from "../features/transactions";
import { RedistributionFeature } from "../features/redistribution";

/** Mounted once under both providers. Each slice owns its own feature module. */
export function FeatureWiring() {
  return (
    <>
      <EntriesFeature />
      <SummaryFeature />
      <Suspense fallback={null}>
        <TransactionsFeature />
      </Suspense>
      <RedistributionFeature />
    </>
  );
}
