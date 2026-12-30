/** A failed speculative request should leave activation to the normal loader. */
export function prefetchOnIntent(load?: () => unknown) {
  if (!load) return {};
  function prefetch() {
    void Promise.resolve(load()).catch(() => {});
  }
  return {
    onMouseEnter: prefetch,
    onFocus: prefetch,
    onTouchStart: prefetch,
  };
}
