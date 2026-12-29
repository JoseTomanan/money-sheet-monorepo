"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useShell } from "../lib/shell-contract";
export function SummaryFeature() {
  const router = useRouter();
  const { registerCommands } = useShell();
  useEffect(
    () =>
      registerCommands("summary", [
        {
          id: "summary",
          group: "Navigation",
          label: "Summary",
          keywords: ["go", "budgets", "statistics"],
          prefetch: () => router.prefetch("/summary/"),
          run: () => router.push("/summary/"),
        },
      ]),
    [registerCommands, router],
  );
  return null;
}
