// The Pages release replaces Svelte at the same origin and continues its saved work.
// Local previews use isolated keys; fixture-svelte opts into compatibility for tests.
const prefix =
  process.env.NEXT_PUBLIC_PAGES_BASE_PATH ||
  process.env.NEXT_PUBLIC_STORAGE_MODE === "fixture-svelte"
    ? ""
    : "next_";

export function storageKey(key: string) {
  return prefix + key;
}
