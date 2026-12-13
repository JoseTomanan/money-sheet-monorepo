"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { useConnectionEnvironment, useFinancial } from "../lib/financial";
import { mockFixtures, type MockFixture } from "../lib/mock-stress-data";

export function MockDataSwitch({ fixture, onChange }: {
  fixture: MockFixture;
  onChange: (fixture: MockFixture) => void;
}) {
  const pathname = usePathname();
  const mockMode = useConnectionEnvironment()?.connections.mockMode.current;
  useFinancial();

  useEffect(() => {
    if (!mockMode) return;
    const url = new URL(window.location.href);
    if (fixture === "demo") url.searchParams.delete("data");
    else url.searchParams.set("data", fixture);
    if (url.href !== window.location.href) {
      window.history.replaceState(window.history.state, "", url);
    }
  }, [fixture, mockMode, pathname]);

  if (!mockMode) return null;
  return (
    <div
      role="group"
      aria-label="Mock data"
      className="fixed inset-x-0 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-[90] mx-auto flex w-max max-w-[calc(100%-1rem)] flex-wrap justify-center gap-0.5 rounded-xl bg-neutral-200 p-1 text-center font-sans text-[11px] text-neutral-900"
    >
      {mockFixtures.map(([value, label]) => (
        <button
          key={value}
          type="button"
          aria-pressed={value === fixture}
          onClick={() => onChange(value)}
          className="rounded-lg border-0 px-1.5 py-1 aria-pressed:bg-white aria-pressed:shadow-xs"
        >
          {label}
        </button>
      ))}
    </div>
  );
}
