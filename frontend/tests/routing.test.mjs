import { test } from "node:test";
import { strict as assert } from "node:assert";
import { legacyRouteHref, normalizeWeek } from "../lib/routing.mjs";

test("legacy hashes preserve the query and return app-relative routes", () => {
  const search = "?keep=value";
  for (const [hash, href] of [
    ["#/home", "/?keep=value"],
    ["#/entries/2026-12-03", "/entries/?keep=value&week=2026-11-29"],
    ["#/summary", "/summary/?keep=value"],
    ["#/summary/statistics", "/summary/statistics/?keep=value"],
  ]) {
    assert.equal(legacyRouteHref({ hash, search }), href);
  }
});

test("unrecognized hashes and invalid date bookmarks are preserved", () => {
  for (const hash of ["#anchor", "#/entries/2026-02-30"]) {
    assert.equal(legacyRouteHref({ hash, search: "" }), null);
  }
});

test("week links normalize valid dates and fall back on invalid dates", () => {
  assert.equal(normalizeWeek("2026-12-03", "2026-11-29"), "2026-11-29");
  assert.equal(normalizeWeek("2026-02-30", "2026-11-29"), "2026-11-29");
});
