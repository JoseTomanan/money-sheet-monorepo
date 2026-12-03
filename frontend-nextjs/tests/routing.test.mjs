import { test } from "node:test";
import { strict as assert } from "node:assert";
import { normalizeHomeHash } from "../lib/routing.mjs";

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
