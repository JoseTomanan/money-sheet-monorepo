import { test, expect, type Page } from "@playwright/test";
import { interceptGas, seedConnection } from "./gas-fixture";

test("setup link saves the connection in the isolated namespace and removes credentials", async ({
  page,
}) => {
  await interceptGas(page);
  await page.goto(
    "/?gasUrl=https%3A%2F%2Ffixture.invalid%2Fexec&apiSecret=fixture",
  );
  await expect(page).toHaveURL("/");
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem("next_ms_connection")))
    .toBe('{"gasUrl":"https://fixture.invalid/exec","apiSecret":"fixture"}');
});

test("Settings validates before replacing a saved Connection", async ({
  page,
}) => {
  await page.route("https://fixture.invalid/exec**", async (route) => {
    const body = route.request().postDataJSON();
    await route.fulfill({
      json:
        body?.secret === "bad"
          ? {
              ok: false,
              code: "auth",
              message: "Rejected",
              error: "unauthorized",
            }
          : { ok: true },
    });
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Settings" }).click();
  await page.getByLabel("GAS URL").fill("https://fixture.invalid/exec");
  await page.getByLabel("API Secret").fill("bad");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("alert")).toBeVisible();
  expect(
    await page.evaluate(() => localStorage.getItem("next_ms_connection")),
  ).toBeNull();
  await page.getByLabel("API Secret").fill("good");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem("next_ms_connection")))
    .toContain("good");
});

test("a connected lifetime no longer presents the mock banner", async ({
  page,
}) => {
  await interceptGas(page);
  await page.goto(
    "/?gasUrl=https%3A%2F%2Ffixture.invalid%2Fexec&apiSecret=fixture",
  );
  await expect(page.getByText("You're viewing mock data")).toBeHidden();
});

test("Sync status exposes a manual refresh for the active Connection", async ({
  page,
}) => {
  const requests = await interceptGas(page);
  await page.goto(
    "/?gasUrl=https%3A%2F%2Ffixture.invalid%2Fexec&apiSecret=fixture",
  );
  await page.getByRole("button", { name: "Sync status" }).click();
  await page.getByRole("button", { name: "Refresh data" }).click();
  await expect
    .poll(
      () =>
        requests.filter((request) => request.action === "getEntries").length,
    )
    .toBeGreaterThan(1);
});

test("Command Menu opens Settings and refreshes the active Connection", async ({ page }) => {
  const requests = await interceptGas(page);
  await page.goto("/?gasUrl=https%3A%2F%2Ffixture.invalid%2Fexec&apiSecret=fixture");
  await expect.poll(() => requests.filter((request) => request.action === "getEntries").length).toBe(1);
  await page.getByRole("button", { name: "Sync status" }).click();
  await expect(page.getByRole("dialog", { name: "Sync status" }).getByRole("button", { name: "Refresh data" })).toBeVisible();
  await page.getByRole("button", { name: "Close sync status" }).click();
  const initial = requests.length;

  await page.getByRole("button", { name: "Commands" }).click();
  await page.getByRole("dialog", { name: "Command menu" }).getByRole("option", { name: "Settings" }).click();
  const settings = page.getByRole("dialog", { name: "Settings" });
  await expect(settings).toBeVisible();
  await expect(settings.getByLabel("GAS URL")).toHaveValue("https://fixture.invalid/exec");
  expect(requests.length).toBe(initial);
  await settings.getByRole("button", { name: "Close settings" }).click();

  await page.getByRole("button", { name: "Commands" }).click();
  await page.getByRole("dialog", { name: "Command menu" }).getByRole("option", { name: "Refresh data" }).click();
  await expect.poll(() => requests.filter((request) => request.action === "getEntries").length).toBe(2);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(requests.slice(initial).every((request) => request.body === null)).toBe(true);
});

test("setup import preserves unrelated URL and history state", async ({
  page,
}) => {
  await interceptGas(page);
  await page.addInitScript(() =>
    history.replaceState(
      { ...history.state, fixtureMarker: "kept" },
      "",
      location.href,
    ),
  );
  await page.goto(
    "/?keep=value&gasUrl=https%3A%2F%2Ffixture.invalid%2Fexec&apiSecret=fixture#anchor",
  );
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem("next_ms_connection")))
    .not.toBeNull();
  await expect(page).toHaveURL("/?keep=value#anchor");
  expect(await page.evaluate(() => history.state?.fixtureMarker)).toBe("kept");
});

test("isolated mode leaves Svelte financial records untouched", async ({
  page,
}) => {
  await interceptGas(page);
  const records = {
    ms_connection: JSON.stringify({
      gasUrl: "https://fixture.invalid/exec",
      apiSecret: "svelte",
    }),
    ms_mock_dismissed: "1",
    ms_queue: '[{"op":"delete","id":9}]',
    ms_cache: '{"fixture":true}',
    ms_queue_legacy_owner: "fixture",
  };
  await page.addInitScript((values) => {
    for (const [key, value] of Object.entries(values))
      localStorage.setItem(key, value);
  }, records);
  await page.goto(
    "/?gasUrl=https%3A%2F%2Ffixture.invalid%2Fexec&apiSecret=next",
  );
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem("next_ms_connection")))
    .toContain("next");
  expect(
    await page.evaluate(
      (keys) =>
        Object.fromEntries(keys.map((key) => [key, localStorage.getItem(key)])),
      Object.keys(records),
    ),
  ).toEqual(records);
});

test("fixture compatibility restores Svelte Connection", async ({ page }) => {
  test.skip(
    process.env.NEXT_PUBLIC_STORAGE_MODE !== "fixture-svelte",
    "fixture compatibility build only",
  );
  await interceptGas(page);
  await page.addInitScript(() =>
    localStorage.setItem(
      "ms_connection",
      JSON.stringify({
        gasUrl: "https://fixture.invalid/exec",
        apiSecret: "svelte",
      }),
    ),
  );
  await page.goto("/");
  await expect(page.getByText("You're viewing mock data")).toBeHidden();
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem("ms_mock_dismissed")))
    .toBe("1");
});

test("failed validation keeps the existing Connection and its values usable", async ({
  page,
}) => {
  await interceptGas(page, async ({ action, body, route }) => {
    if (action === "validate" && body?.secret === "bad") {
      await route.fulfill({
        json: {
          ok: false,
          code: "auth",
          message: "Rejected",
          error: "unauthorized",
        },
      });
      return true;
    }
  });
  await page.addInitScript(() =>
    localStorage.setItem(
      "next_ms_connection",
      JSON.stringify({
        gasUrl: "https://fixture.invalid/exec",
        apiSecret: "old",
      }),
    ),
  );
  await page.goto("/");
  await page.getByRole("button", { name: "Settings" }).click();
  await expect(page.getByLabel("GAS URL")).toHaveValue(
    "https://fixture.invalid/exec",
  );
  await expect(page.getByLabel("API Secret")).toHaveValue("old");
  await page.getByLabel("API Secret").fill("bad");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("alert")).toBeVisible();
  expect(
    await page.evaluate(
      () => JSON.parse(localStorage.getItem("next_ms_connection")!).apiSecret,
    ),
  ).toBe("old");
});

test("exiting Mock Mode opens the Connection gate and persists the choice", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Exit Mock Mode" }).click();
  await expect(
    page.getByRole("dialog", { name: "Connect your spreadsheet" }),
  ).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(() => localStorage.getItem("next_ms_mock_dismissed")),
    )
    .toBe("1");
  await page.reload();
  await expect(
    page.getByRole("dialog", { name: "Connect your spreadsheet" }),
  ).toBeVisible();
});

async function recoverPendingSaves(page: Page) {
  await page.getByRole("button", { name: "Confirm original destination and recover" }).click();
  const confirmation = page.getByRole("alertdialog", { name: "Recover older pending saves?" });
  await expect(confirmation).toContainText("https://fixture.invalid/exec");
  await expect(confirmation.getByRole("button", { name: "Cancel" })).toBeFocused();
  await confirmation.getByRole("button", { name: "Recover saves" }).click();
  await expect(confirmation).toBeHidden();
}

test("older pending work requires explicit destination confirmation", async ({
  page,
}) => {
  await interceptGas(page);
  const legacy = JSON.stringify([{ op: "delete", id: 42 }]);
  await page.addInitScript((raw) => {
    Object.defineProperty(navigator, "onLine", {
      configurable: true,
      get: () => false,
    });
    localStorage.setItem(
      "next_ms_connection",
      JSON.stringify({
        gasUrl: "https://fixture.invalid/exec",
        apiSecret: "fixture",
      }),
    );
    localStorage.setItem("next_ms_queue", raw);
  }, legacy);
  await page.goto("/");
  await page.getByRole("button", { name: "Settings" }).click();
  await expect(page.getByText(/Older pending saves/)).toBeVisible();
  const trigger = page.getByRole("button", { name: "Confirm original destination and recover" });
  const confirmation = page.getByRole("alertdialog");
  await trigger.click();
  await expect(confirmation).toHaveCSS("border-width", "0px");
  await confirmation.getByRole("button", { name: "Cancel" }).click();
  await expect(trigger).toBeFocused();
  await trigger.click();
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
  expect(await page.evaluate(() => localStorage.getItem("next_ms_queue_legacy_owner"))).toBeNull();

  // A different tab changes the saved destination while the confirmation is open.
  await trigger.click();
  await page.evaluate(() => localStorage.setItem("next_ms_connection", JSON.stringify({
    gasUrl: "https://changed.invalid/exec", apiSecret: "fixture",
  })));
  await confirmation.getByRole("button", { name: "Recover saves" }).click();
  await expect(page.getByRole("alert")).toContainText("Connection changed");
  expect(await page.evaluate(() => localStorage.getItem("next_ms_queue_legacy_owner"))).toBeNull();
  await page.reload();
  await page.getByRole("button", { name: "Settings" }).click();
  await recoverPendingSaves(page);
  await expect
    .poll(() =>
      page.evaluate(() => localStorage.getItem("next_ms_queue_legacy_owner")),
    )
    .toContain("fixture.invalid");
  expect(await page.evaluate(() => localStorage.getItem("next_ms_queue"))).toBe(
    legacy,
  );
  expect(
    await page.evaluate(() =>
      localStorage.getItem('next_ms_queue:v2:"https://fixture.invalid/exec"'),
    ),
  ).toBe(legacy);
});

test("fixture compatibility recovers and replays the original Mutation ID", async ({
  page,
}) => {
  test.skip(
    process.env.NEXT_PUBLIC_STORAGE_MODE !== "fixture-svelte",
    "fixture compatibility build only",
  );
  const payload = {
    date: "2026-10-14",
    tag: "FOOD",
    description: "Recovered fixture",
    direction: "I",
    amount: 10,
  };
  const legacy = JSON.stringify([
    { op: "add", tempId: -7, payload, mutationId: "legacy-fixture-key" },
  ]);
  const requests = await interceptGas(page, async ({ action, body, route }) => {
    if (action === "addEntry") {
      await route.fulfill({
        json: { ok: true, entry: { ...payload, id: 77, mainCategory: "FOOD" } },
      });
      return true;
    }
  });
  await page.addInitScript((raw) => {
    Object.defineProperty(navigator, "onLine", {
      configurable: true,
      get: () => false,
    });
    localStorage.setItem(
      "ms_connection",
      JSON.stringify({
        gasUrl: "https://fixture.invalid/exec",
        apiSecret: "fixture",
      }),
    );
    if (!localStorage.getItem("ms_queue"))
      localStorage.setItem("ms_queue", raw);
  }, legacy);
  await page.goto("/");
  await page.getByRole("button", { name: "Settings" }).click();
  await recoverPendingSaves(page);
  await expect
    .poll(() =>
      page.evaluate(() => localStorage.getItem("ms_queue_legacy_owner")),
    )
    .toContain("legacy-fixture-key");
  expect(requests.filter((r) => r.action === "addEntry")).toHaveLength(0);
  await page.reload();
  await page.evaluate(() => {
    Object.defineProperty(navigator, "onLine", {
      configurable: true,
      get: () => true,
    });
    window.dispatchEvent(new Event("online"));
  });
  await expect
    .poll(() => requests.filter((r) => r.action === "addEntry").length)
    .toBe(1);
  expect(requests.find((r) => r.action === "addEntry")?.body?.mutationId).toBe(
    "legacy-fixture-key",
  );
  expect(await page.evaluate(() => localStorage.getItem("ms_queue"))).toBe(
    legacy,
  );
});

test("isolated scoped cache, queue, and recovery belong to Next storage", async ({
  page,
}) => {
  await interceptGas(page, async ({ route }) => {
    await route.abort();
    return true;
  });
  const scope = ':v2:"https://fixture.invalid/exec"';
  const payload = {
    date: "2026-10-14",
    tag: "FOOD",
    description: "Next pending fixture",
    direction: "I",
    amount: 10,
  };
  const cache = JSON.stringify({
    entries: [],
    master: { onHand: 321, budgets: { FOOD: 321 } },
    categories: { FOOD: [] },
    lastUpdated: 1,
  });
  const queue = JSON.stringify([
    { op: "add", tempId: -7, payload, mutationId: "next-fixture-key" },
  ]);
  const svelte = {
    ["ms_cache" + scope]: '{"sentinel":"svelte cache"}',
    ["ms_queue" + scope]: '[{"op":"delete","id":99}]',
    ms_queue: '[{"op":"delete","id":98}]',
    ms_queue_legacy_owner: "svelte owner",
  };
  await page.addInitScript(
    ({ scope, cache, queue, svelte }) => {
      Object.defineProperty(navigator, "onLine", {
        configurable: true,
        get: () => false,
      });
      for (const [key, value] of Object.entries(svelte))
        localStorage.setItem(key, value);
      localStorage.setItem(
        "next_ms_connection",
        JSON.stringify({
          gasUrl: "https://fixture.invalid/exec",
          apiSecret: "fixture",
        }),
      );
      localStorage.setItem("next_ms_cache" + scope, cache);
      localStorage.setItem("next_ms_queue" + scope, queue);
      localStorage.setItem("next_ms_queue", '[{"op":"delete","id":97}]');
    },
    { scope, cache, queue, svelte },
  );
  await page.goto("/");
  await expect(page.getByText("Next pending fixture")).toBeVisible();
  await expect(page.getByText(/321\.00/).first()).toBeVisible();
  await page.getByRole("button", { name: "Settings" }).click();
  await expect(page.getByText(/Older pending saves/)).toBeVisible();
  expect(
    await page.evaluate(
      (keys) =>
        Object.fromEntries(keys.map((key) => [key, localStorage.getItem(key)])),
      Object.keys(svelte),
    ),
  ).toEqual(svelte);
  expect(
    await page.evaluate(
      (key) => localStorage.getItem(key),
      "next_ms_queue" + scope,
    ),
  ).toBe(queue);
});

test("a late old Connection read cannot overwrite the new destination", async ({
  page,
}) => {
  let release!: () => void;
  const blocked = new Promise<void>((resolve) => {
    release = resolve;
  });
  const row = (description: string, id: number) => ({
    date: "2026-10-14",
    tag: "FOOD",
    mainCategory: "FOOD",
    description,
    direction: "I",
    amount: 10,
    id,
  });
  await page.route("https://*.invalid/exec**", async (route) => {
    const request = route.request();
    const body = request.method() === "POST" ? request.postDataJSON() : null;
    const action =
      body?.action ?? new URL(request.url()).searchParams.get("action");
    const old = request.url().includes("old.invalid");
    if (old && action === "getEntries") await blocked;
    const data: Record<string, unknown> = {
      validate: { ok: true },
      getEntries: {
        entries: [
          row(old ? "Old destination" : "New destination", old ? 1 : 2),
        ],
      },
      getMaster: { master: { onHand: old ? 10 : 20, budgets: { FOOD: 20 } } },
      getCategories: { categories: { FOOD: [] } },
      getConfig: { config: {} },
      getStats: {
        stats: {
          categoryMonthChange: [],
          spendingPace: [],
          windowTotals: [],
          windowCategorySpend: [],
        },
      },
    };
    await route.fulfill({ json: data[action] ?? { ok: true } });
  });
  await page.addInitScript(() =>
    localStorage.setItem(
      "next_ms_connection",
      JSON.stringify({ gasUrl: "https://old.invalid/exec", apiSecret: "old" }),
    ),
  );
  await page.goto("/");
  await page.getByRole("button", { name: "Settings" }).click();
  await page.getByLabel("GAS URL").fill("https://new.invalid/exec");
  await page.getByLabel("API Secret").fill("new");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem("next_ms_connection")))
    .toContain("new.invalid");
  await expect(page.getByRole("dialog", { name: "Settings" })).toBeHidden();
  await expect(page.getByText("New destination")).toBeVisible();
  const oldResponse = page.waitForResponse((response) =>
    response.url().includes("old.invalid/exec?action=getEntries"),
  );
  release();
  await oldResponse;
  await expect(page.getByText("New destination")).toBeVisible();
  await expect(page.getByText("Old destination")).toBeHidden();
});

test("recovery refuses to replace an existing scoped queue and reports why", async ({
  page,
}) => {
  await interceptGas(page);
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "onLine", {
      configurable: true,
      get: () => false,
    });
    localStorage.setItem(
      "next_ms_connection",
      JSON.stringify({
        gasUrl: "https://fixture.invalid/exec",
        apiSecret: "fixture",
      }),
    );
    localStorage.setItem("next_ms_queue", '[{"op":"delete","id":42}]');
    localStorage.setItem(
      'next_ms_queue:v2:"https://fixture.invalid/exec"',
      '[{"op":"delete","id":43}]',
    );
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Settings" }).click();
  await recoverPendingSaves(page);
  await expect(page.getByRole("alert")).toContainText("Sync this Connection");
  expect(
    await page.evaluate(() =>
      localStorage.getItem("next_ms_queue_legacy_owner"),
    ),
  ).toBeNull();
});

test("cold read failure offers an in-page retry that loads data", async ({
  page,
}) => {
  let fail = true;
  await interceptGas(page, async ({ action, route }) => {
    if (action === "getMaster" && fail) {
      await route.fulfill({ status: 503, body: "unavailable" });
      return true;
    }
  });
  await page.goto(
    "/?gasUrl=https%3A%2F%2Ffixture.invalid%2Fexec&apiSecret=fixture",
  );
  await expect(page.getByText("Could not load data")).toBeVisible();
  await expect(page.getByRole("button", { name: "Retry" })).toBeVisible();
  fail = false;
  await page.getByRole("button", { name: "Retry" }).click();
  await expect(page.getByText("On hand")).toBeVisible();
});

test("successful Connection save closes Settings", async ({ page }) => {
  await interceptGas(page);
  await page.goto("/");
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByLabel("GAS URL").fill("https://fixture.invalid/exec");
  await page.getByLabel("API Secret").fill("fixture");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
});

test("Copy setup link uses the saved Connection", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await interceptGas(page);
  await page.goto(
    "/?gasUrl=https%3A%2F%2Ffixture.invalid%2Fexec&apiSecret=fixture",
  );
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByRole("button", { name: "Copy setup link" }).click();
  const copied = new URL(
    await page.evaluate(() => navigator.clipboard.readText()),
  );
  expect(copied.origin).toBe(new URL(page.url()).origin);
  expect(copied.searchParams.get("gasUrl")).toBe(
    "https://fixture.invalid/exec",
  );
  expect(copied.searchParams.get("apiSecret")).toBe("fixture");
});

for (const [name, path, selector] of [
  ["Home", "/", ".home-screen .hero"],
  ["Summary", "/summary/", ".summary-list"],
]) {
  test(`${name} keeps confirmed balances in place through a failed refresh and recovery`, async ({ page }) => {
    let fail = false;
    await seedConnection(page);
    await interceptGas(page, async ({ action, route }) => {
      if (action !== "getMaster") return;
      if (fail) {
        await route.fulfill({ status: 503, body: "unavailable" });
      } else {
        await route.fulfill({
          json: { master: { onHand: 1234, budgets: { FOOD: 1234 } } },
        });
      }
      return true;
    });
    await page.goto(path);
    const ready = page.getByRole("button", { name: "Sync status: Up to date" });
    await expect(ready).toBeVisible();
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    const card = page.locator(selector);
    const balance = card.getByText("₱1,234.00", { exact: true });
    await expect(balance).toBeVisible();
    const cardTop = () => card.evaluate((element) => element.getBoundingClientRect().top);
    const initialTop = await cardTop();

    async function refresh() {
      await page.getByRole("button", { name: "Sync status" }).click();
      await page.getByRole("button", { name: "Refresh data" }).click();
      await page.keyboard.press("Escape");
      await expect(page.getByRole("dialog", { name: "Sync status" })).toBeHidden();
    }

    fail = true;
    await refresh();
    await expect(page.getByRole("button", { name: "Sync status: Waiting to sync" })).toBeVisible();
    await expect(balance).toBeVisible();
    expect(await cardTop()).toBe(initialTop);

    fail = false;
    await refresh();
    await expect(ready).toBeVisible();
    await expect(balance).toBeVisible();
    expect(await cardTop()).toBe(initialTop);
  });
}

test("secret rotation retains destination work and rejects the old read lifetime", async ({
  page,
}) => {
  let release!: () => void;
  let oldStarted!: () => void;
  const blocked = new Promise<void>((resolve) => {
    release = resolve;
  });
  const started = new Promise<void>((resolve) => {
    oldStarted = resolve;
  });
  let reads = 0;
  await interceptGas(page, async ({ action, route }) => {
    if (action === "getMaster") {
      reads++;
      const old = reads === 1;
      if (old) {
        oldStarted();
        await blocked;
      }
      await route.fulfill({
        json: { master: { onHand: old ? 111 : 222, budgets: {} } },
      });
      return true;
    }
  });
  const queue = JSON.stringify([{ op: "delete", id: 42 }]);
  await page.addInitScript((pending) => {
    Object.defineProperty(navigator, "onLine", {
      configurable: true,
      get: () => false,
    });
    localStorage.setItem(
      "next_ms_connection",
      JSON.stringify({
        gasUrl: "https://fixture.invalid/exec",
        apiSecret: "old",
      }),
    );
    localStorage.setItem(
      'next_ms_queue:v2:"https://fixture.invalid/exec"',
      pending,
    );
  }, queue);
  await page.goto("/");
  await started;
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByLabel("API Secret").fill("rotated");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Settings" })).toBeHidden();
  await expect(page.getByText("222.00")).toBeVisible();
  const oldResponse = page.waitForResponse((response) =>
    response.url().includes("action=getMaster"),
  );
  release();
  await oldResponse;
  await expect.poll(() => reads).toBeGreaterThan(1);
  await expect(page.getByText("222.00")).toBeVisible();
  await expect(page.getByText("111.00")).toBeHidden();
  expect(
    await page.evaluate(() =>
      localStorage.getItem('next_ms_queue:v2:"https://fixture.invalid/exec"'),
    ),
  ).toBe(queue);
});

test("legacy setup link enters Entries and navigation retains one financial lifetime", async ({
  page,
}) => {
  const requests = await interceptGas(page);
  await page.goto(
    "/?keep=value&gasUrl=https%3A%2F%2Ffixture.invalid%2Fexec&apiSecret=fixture#/entries/2026-10-11",
  );
  await expect(page.getByRole("heading", { name: "Entries" })).toBeVisible();
  await expect(page).not.toHaveURL(/apiSecret|gasUrl/);
  await expect(page).toHaveURL(/keep=value.*week=2026-10-11/);
  await expect
    .poll(() => requests.filter((r) => r.action === "getEntries").length)
    .toBeGreaterThan(0);
  const initialReads = requests.filter((r) => r.action === "getEntries").length;
  await page.getByRole("link", { name: "Home" }).click();
  await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible();
  await page.getByRole("link", { name: "Entries", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Entries" })).toBeVisible();
  expect(requests.filter((r) => r.action === "getEntries")).toHaveLength(
    initialReads,
  );
  await expect(page).toHaveURL(/\/entries\//);
  await page.goBack();
  await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible();
  expect(requests.filter((r) => r.action === "getEntries")).toHaveLength(
    initialReads,
  );
});
