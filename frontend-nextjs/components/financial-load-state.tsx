export function FinancialLoading() {
  return (
    <div
      className="financial-loading grid gap-4 px-4 py-3"
      role="status"
      aria-label="Loading your money sheet"
    >
      <div className="skeleton-title" aria-hidden="true" />
      <div
        className="grid gap-3 rounded-lg border border-border bg-card p-4"
        aria-hidden="true"
      >
        {[0, 1, 2, 3].map((row) => (
          <div className="flex items-center gap-3 py-2" key={row}>
            <div className="skeleton-row" />
            <div className="skeleton-label" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function LoadError({
  message,
  retry,
}: {
  message: string;
  retry: () => void;
}) {
  return (
    <div className="load-error" role="alert">
      <strong>Could not load data</strong>
      <p>{message}</p>
      <button className="financial-action" type="button" onClick={retry}>
        Retry
      </button>
    </div>
  );
}
