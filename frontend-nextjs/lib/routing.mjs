/** Remove only the obsolete Home fragment. Future routes own their own translation. */
export function normalizeHomeHash(location, history) {
  if (location.hash === "#/home")
    history.replaceState(
      history.state,
      "",
      location.pathname + location.search,
    );
}
