import { weekStartOfStr } from "../../clasp/src/lib/domain/calendar.ts";
/** Remove only the obsolete Home fragment. Future routes own their own translation. */
export function normalizeHomeHash(location, history) {
  if (location.hash === "#/home")
    history.replaceState(
      history.state,
      "",
      location.pathname + location.search,
    );
}

export function normalizeEntriesHash(location, history) {
  const match = /^#\/entries\/(\d{4}-\d{2}-\d{2})$/.exec(location.hash);
  if (!match) return;
  const date = new Date(match[1] + "T00:00:00Z");
  if (
    Number.isNaN(date.getTime()) ||
    date.toISOString().slice(0, 10) !== match[1]
  )
    return;

  const params = new URLSearchParams(location.search);
  params.set("week", weekStartOfStr(match[1]));
  history.replaceState(history.state, "", "/entries/?" + params);
}

export function normalizeWeek(value, fallback) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value ?? "")) return fallback;
  const date = new Date(value + "T00:00:00Z");
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value)
    return fallback;
  return weekStartOfStr(value);
}
