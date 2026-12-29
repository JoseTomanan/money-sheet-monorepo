import { expect, test } from "@playwright/test";
import { FIXTURE_GAS_URL, interceptGas, seedConnection } from "./gas-fixture";

const basePath = process.env.NEXT_PUBLIC_PAGES_BASE_PATH;
test.skip(!basePath, "GitHub Pages export only");

test("serves decodable tab icons at the Pages path", async ({ page }) => {
  await page.goto(`${basePath}/summary/statistics/`);

  const faviconLinks = page.locator('head link[rel="icon"]');
  await expect(faviconLinks).not.toHaveCount(0);
  const iconUrls = await faviconLinks.evaluateAll((links) =>
    links.map((link) => (link as HTMLLinkElement).href),
  );

  for (const url of iconUrls) {
    expect(new URL(url).pathname.startsWith(`${basePath}/`), url).toBe(true);
    const size = await page.evaluate(async (src) => {
      const image = new Image();
      image.src = src;
      return image.decode().then(() => image.naturalWidth, () => 0);
    }, url);
    expect(size, `Decoding ${url}`).toBeGreaterThan(0);
  }
});

test("defaults Entries to the current week at the Pages path", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date("2026-12-03T12:00:00"));
  await page.goto(`${basePath}/entries/?keep=value`);

  const weekPicker = page.locator("[data-week-trigger]");
  await expect(weekPicker).toContainText("Nov 29");
  await expect(page).toHaveURL(
    `${basePath}/entries/?keep=value&week=2026-11-29`,
  );
  await expect(
    page.locator("[data-entry-row]").filter({ hasText: "bon app" }),
  ).toBeVisible();

  await weekPicker.click();
  await page.getByRole("button", { name: "More week options" }).click();
  await page.getByRole("button", { name: "Previous week" }).click();
  await expect(page).toHaveURL(
    `${basePath}/entries/?keep=value&week=2026-11-22`,
  );
  await page.goBack();
  await expect(weekPicker).toContainText("Nov 29");
  await page.goForward();
  await expect(weekPicker).toContainText("Nov 22");
});

test("serves both fonts, legacy bookmarks and nested routes at the Pages path", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "platform", { value: "Win32" });
  });
  const fonts = new Set<string>();
  page.on("response", (response) => {
    if (response.ok() && response.url().endsWith(".woff2")) {
      fonts.add(new URL(response.url()).pathname);
    }
  });
  await page.goto(`${basePath}/?keep=value#/entries/2026-12-03`);
  await expect(page).toHaveURL(
    new RegExp(`${basePath}/entries/\\?keep=value&week=2026-11-29$`),
  );
  await expect(page.getByRole("heading", { name: "Entries" })).toBeVisible();
  await expect(page.locator("[data-week-trigger]")).toContainText("Nov 29");
  const mono = await page.evaluate(() => {
    const style = getComputedStyle(document.documentElement);
    return {
      stack: style.getPropertyValue("--font-mono").trim(),
      roboto: style.getPropertyValue("--font-roboto-mono").trim(),
    };
  });
  expect(mono.stack.split(",")[0]).toBe(mono.roboto);
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  expect([...fonts].sort()).toEqual([
    `${basePath}/fonts/inter-core.woff2`,
    `${basePath}/fonts/roboto-mono-core.woff2`,
  ]);

  await page.evaluate(async () => {
    await document.fonts.load('400 16px "Inter Variable"', "Ł");
  });
  expect(fonts).toContain(
    `${basePath}/fonts/inter-extended.woff2`,
  );
  expect(fonts.size).toBe(3);

  await page.evaluate(async (family) => {
    await document.fonts.load(`500 16px ${family}`, "Ω");
  }, mono.roboto);
  expect(fonts).toContain(
    `${basePath}/fonts/roboto-mono-extended.woff2`,
  );

  await page.evaluate(() => {
    document.body.dataset.clientNavigation = "yes";
  });
  await page.getByRole("link", { name: "Summary", exact: true }).click();
  await page.getByRole("link", { name: "Deeper statistics" }).click();
  const backToSummary = page
    .getByRole("link", { name: "Back to Summary" })
    .first();
  await expect(backToSummary).toBeVisible();
  expect(new URL(page.url()).pathname).toBe(`${basePath}/summary/statistics/`);
  await expect(page.locator("body")).toHaveAttribute(
    "data-client-navigation",
    "yes",
  );
  await page.goBack();
  await expect(
    page.getByRole("link", { name: "Deeper statistics" }),
  ).toBeVisible();
  await page.goForward();
  await expect(backToSummary).toBeVisible();
  await page.reload();
  await expect(backToSummary).toBeVisible();
});

test("resumes the existing Pages Connection and pending Mutation ID", async ({
  page,
}) => {
  const payload = {
    date: "2026-12-03",
    tag: "FOOD",
    description: "Pending before cutover",
    direction: "I",
    amount: 10,
  };
  const queueKey = `ms_queue:v2:${JSON.stringify(FIXTURE_GAS_URL)}`;
  const mutationId = "pending-before-cutover";
  await seedConnection(page, true);
  await page.addInitScript(
    ({ queueKey, item }) => {
      localStorage.setItem(queueKey, JSON.stringify([item]));
    },
    { queueKey, item: { op: "add", tempId: -1, payload, mutationId } },
  );
  const requests = await interceptGas(page, async ({ action, route }) => {
    if (action !== "addEntry") return;
    await route.fulfill({
      json: {
        ok: true,
        entry: { ...payload, id: 1, row: 2, mainCategory: "FOOD" },
      },
    });
    return true;
  });

  await page.goto(`${basePath}/`);
  await expect
    .poll(
      () =>
        requests.find(({ action }) => action === "addEntry")?.body?.mutationId,
    )
    .toBe(mutationId);
  await expect
    .poll(() => page.evaluate((key) => localStorage.getItem(key), queueKey))
    .toBe("[]");
  await expect(page.getByText("Mock mode", { exact: true })).toHaveCount(0);
});

test("accepts a setup link on the Pages path and removes its credentials", async ({
  page,
}) => {
  await interceptGas(page);
  const query = new URLSearchParams({
    gasUrl: FIXTURE_GAS_URL,
    apiSecret: "fixture",
    keep: "value",
  });
  await page.goto(`${basePath}/?${query}#/summary/statistics`);
  await expect(
    page.getByRole("link", { name: "Back to Summary" }).first(),
  ).toBeVisible();
  expect(new URL(page.url()).pathname).toBe(`${basePath}/summary/statistics/`);
  expect(new URL(page.url()).search).toBe("?keep=value");
  expect(await page.evaluate(() => localStorage.getItem("ms_connection"))).toBe(
    JSON.stringify({ gasUrl: FIXTURE_GAS_URL, apiSecret: "fixture" }),
  );
});
