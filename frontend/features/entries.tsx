"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useShell } from "../lib/shell-contract";

export function EntriesFeature() {
  const router = useRouter();
  const { registerCommands } = useShell();
  useEffect(
    () =>
      registerCommands("entries-navigation", [
        {
          id: "navigate-entries",
          group: "Navigation",
          label: "Entries",
          keywords: ["go", "transactions", "week"],
          prefetch: () => router.prefetch("/entries/"),
          run: () => router.push("/entries/"),
        },
      ]),
    [registerCommands, router],
  );
  return null;
}
