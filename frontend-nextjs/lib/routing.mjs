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
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== match[1]) return;
  date.setUTCDate(date.getUTCDate() - date.getUTCDay());
  const params = new URLSearchParams(location.search);
  params.set("week", date.toISOString().slice(0, 10));
  history.replaceState(history.state, "", "/entries/?" + params);
}
