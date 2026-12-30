"use client";
import { useEffect } from "react";
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { useShell } from "../lib/shell-contract";
import { useFinancial } from "../lib/financial";

export const loadRedistribution = () => import("./redistribution-sheet");
const RedistributionSheet = dynamic(loadRedistribution);

export function RedistributionFeature() {
  const { registerOverlay, registerCommands, openOverlay } = useShell();
  const store = useFinancial();
  const pathname = usePathname();
  const onEntries = pathname.startsWith("/entries");
  const ready = !!store && !store.loading && store.hasSnapshot !== false;
  useEffect(
    () => registerOverlay("redistribute", RedistributionSheet),
    [registerOverlay],
  );
  useEffect(
    () =>
      registerCommands("redistribution", [
        {
          id: "redistribute",
          group: "Actions",
          label: "Fund Redistribution",
          keywords: ["redistribute", "move", "transfer", "budget"],
          available: onEntries && ready,
          unavailableReason: !onEntries
            ? "Go to Entries to redistribute funds."
            : "Wait for Entries to load.",
          prefetch: loadRedistribution,
          run: (activation) => openOverlay("redistribute", activation),
        },
      ]),
    [registerCommands, openOverlay, onEntries, ready],
  );
  return null;
}
