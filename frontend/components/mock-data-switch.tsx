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
      className="mock-fixtures"
    >
      {mockFixtures.map(([value, label]) => (
        <button
          key={value}
          type="button"
          aria-pressed={value === fixture}
          onClick={() => onChange(value)}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
