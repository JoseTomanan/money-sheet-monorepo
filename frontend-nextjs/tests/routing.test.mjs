import { test } from "node:test";
import { strict as assert } from "node:assert";
import { normalizeHomeHash, normalizeEntriesHash } from "../lib/routing.mjs";

test("legacy Home replaces only the hash and preserves setup query", () => {
  const calls = [];
  normalizeHomeHash(
    { pathname: "/", search: "?url=example&secret=abc", hash: "#/home" },
    { state: null, replaceState: (...args) => calls.push(args) },
  );
  assert.equal(calls.length, 1);
  assert.equal(calls[0][2], "/?url=example&secret=abc");
});

test("deferred Entries and Summary hashes are left untouched", () => {
  for (const hash of [
    "#/entries/2026-11-29",
    "#/summary",
    "#/summary/statistics",
  ]) {
    const calls = [];
    normalizeHomeHash(
      { pathname: "/", search: "?setup=1", hash },
      { state: null, replaceState: (...args) => calls.push(args) },
    );
    assert.deepEqual(calls, []);
  }
});

test("legacy Entries translates a date and preserves setup parameters", () => {
  const calls = [];
  normalizeEntriesHash(
    { pathname: "/", search: "?gasUrl=example", hash: "#/entries/2026-12-03" },
    { state: null, replaceState: (...args) => calls.push(args) },
  );
  assert.equal(calls[0][2], "/entries/?gasUrl=example&week=2026-11-29");
});


test("week links normalize valid dates and fall back on invalid dates", async () => {
  const { normalizeWeek } = await import("../lib/routing.mjs");
  assert.equal(normalizeWeek("2026-12-03", "2026-11-29"), "2026-11-29");
  assert.equal(normalizeWeek("2026-02-30", "2026-11-29"), "2026-11-29");
});
