export function normalizeHomeHash(
  location: Pick<Location, "pathname" | "search" | "hash">,
  history: Pick<History, "state" | "replaceState">,
): void;
export function normalizeEntriesHash(
  location: Pick<Location, "pathname" | "search" | "hash">,
  history: Pick<History, "state" | "replaceState">,
): void;
export function normalizeWeek(value: string | null, fallback: string): string;
