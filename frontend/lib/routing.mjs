import { weekStartOfStr } from "../../clasp/src/lib/domain/calendar.ts";

/** Return an App Router href; Next.js applies the configured deployment base path. */
export function legacyRouteHref({ hash, search }) {
  switch (hash) {
    case "#/home":
      return "/" + search;
    case "#/summary":
      return "/summary/" + search;
    case "#/summary/statistics":
      return "/summary/statistics/" + search;
  }

  const match = /^#\/entries\/(\d{4}-\d{2}-\d{2})$/.exec(hash);
  const week = normalizeWeek(match?.[1], null);
  if (!week) return null;
  const params = new URLSearchParams(search);
  params.set("week", week);
  return "/entries/?" + params;
}

export function normalizeWeek(value, fallback) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value ?? "")) return fallback;
  const date = new Date(value + "T00:00:00Z");
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value)
    return fallback;
  return weekStartOfStr(value);
}
