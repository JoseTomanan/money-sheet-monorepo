import { test, expect, type Page, type Locator } from "./fixtures";

// Relative layout must be sampled in one browser task. Separate boundingBox()
// calls can observe different frames of the sheet's shared slide-in transform.
async function layoutBoxes(root: Locator, selectors: string[]) {
  return root.evaluate((element, selectors) => selectors.map(selector => {
    const box = element.querySelector(selector)?.getBoundingClientRect();
    return box ? { x: box.x, y: box.y, width: box.width, height: box.height } : null;
  }), selectors);
}

async function expectTouchTarget(locator: { boundingBox(): Promise<{ width: number; height: number } | null> }) {
  const box = await locator.boundingBox();
  expect(box).not.toBeNull();
  expect(box!.width).toBeGreaterThanOrEqual(44);
  expect(box!.height).toBeGreaterThanOrEqual(43.99);
}

async function waitForAppReady(page: Page) {
  await page.locator(".app-shell").waitFor({ state: "visible" });
  await page.locator(".loading-spinner").waitFor({ state: "detached" });
}

async function switchTab(page: Page, label: "Home" | "Entries" | "Summary") {
  await page.locator(".tab-bar-pill").getByRole("button", { name: label }).click();
}

async function expectClearOfTabBar(page: Page, contentSelector: string) {
  const scrollArea = page.locator(".scroll-area");
  await scrollArea.evaluate((el) => el.scrollTo({ top: el.scrollHeight }));

  const content = await page.locator(contentSelector).boundingBox();
  const tabBar = await page.locator(".tab-bar-pill").boundingBox();
  expect(content).not.toBeNull();
  expect(tabBar).not.toBeNull();
  expect(content!.y + content!.height).toBeLessThanOrEqual(tabBar!.y);
}

for (const [width, height, theme] of [[390, 844, 'light'], [1440, 900, 'dark']] as const) {
  test(`Settings remains usable at ${width}px in ${theme} mode`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height });
    await page.addInitScript(theme => localStorage.setItem('theme-preference', theme), theme);
    await page.goto('/');
    await waitForAppReady(page);
    await page.getByRole('button', { name: 'Open settings' }).click();
    const sheet = page.locator('.sheet[data-state="open"]');
    const url = sheet.getByLabel('GAS URL');
    const secret = sheet.getByLabel('API Secret');
    await url.fill(`https://example.test/${'long'.repeat(100)}`);
    await secret.fill('secret'.repeat(100));
    expect(await sheet.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    await expect(secret).toHaveAttribute('type', 'password');
    const preference = sheet.getByRole('switch', { name: 'Enable character shortcuts' });
    await preference.locator('..').click();
    await expect(preference).not.toBeChecked();
    await page.screenshot({ path: testInfo.outputPath(`settings-${width}-${theme}.png`) });
    await sheet.getByRole('button', { name: 'Done' }).click();
    await page.reload();
    await waitForAppReady(page);
    const header = page.locator('.page-header');
    if (width === 390) {
      await header.getByRole('button', { name: 'Open settings' }).click();
      await sheet.getByRole('button', { name: 'Keyboard shortcuts', exact: true }).click();
    } else {
      await header.getByRole('button', { name: 'Keyboard shortcuts', exact: true }).click();
    }
    await expect(page.getByRole('dialog', { name: 'Keyboard shortcuts' }).getByRole('switch', { name: 'Enable character shortcuts' })).not.toBeChecked();
  });
}

// ─── Desktop 1024×800 ────────────────────────────────────────────────────────

test.describe("desktop 1024px — responsive reflow", () => {
  test.use({ viewport: { width: 1024, height: 800 } });

  test.beforeEach(async ({ page }) => {
    await page.goto("/");
    await waitForAppReady(page);
  });

  test("page headers keep the labeled Settings action in flow", async ({ page }) => {
    const expectInFlowSettings = async () => {
      const header = page.locator(".page-header");
      const settings = header.getByRole("button", { name: "Open settings" });
      await expect(settings).toContainText("Settings");
      expect(await settings.evaluate((element) => getComputedStyle(element).position)).not.toBe("fixed");

      const [headerBox, settingsBox] = await Promise.all([
        header.boundingBox(),
        settings.boundingBox(),
      ]);
      expect(headerBox).not.toBeNull();
      expect(settingsBox).not.toBeNull();
      expect(settingsBox!.x).toBeGreaterThanOrEqual(headerBox!.x);
      expect(settingsBox!.x + settingsBox!.width).toBeLessThanOrEqual(headerBox!.x + headerBox!.width);
    };

    await expectInFlowSettings();
    await switchTab(page, "Entries");
    await expectInFlowSettings();
    await switchTab(page, "Summary");
    await expectInFlowSettings();
    await page.getByRole("button", { name: "Deeper statistics" }).click();
    await expectInFlowSettings();
  });

  // AC: HomeScreen two-column — hero and category section are side by side
  test("HomeScreen: hero card and category section are side by side", async ({ page }) => {
    const hero = await page.locator(".hero-card").boundingBox();
    const cats = await page.locator(".category-scroll-wrap").boundingBox();
    expect(hero).not.toBeNull();
    expect(cats).not.toBeNull();

    // Category section starts to the right of the hero card
    expect(cats!.x).toBeGreaterThan(hero!.x + hero!.width * 0.5);

    // Their vertical ranges overlap (both visible roughly at the same height)
    const heroBottom = hero!.y + hero!.height;
    const catsBottom = cats!.y + cats!.height;
    expect(cats!.y).toBeLessThan(heroBottom);
    expect(hero!.y).toBeLessThan(catsBottom);
  });

  // AC: HomeScreen — category chips reflow into a multi-row grid (not horizontal scroll)
  test("HomeScreen: category chips wrap into a grid (4th chip is below 1st)", async ({ page }) => {
    const chips = page.locator(".cat-chip");
    await expect(chips.first()).toBeVisible();

    const first = await chips.nth(0).boundingBox();
    const fourth = await chips.nth(3).boundingBox();
    expect(first).not.toBeNull();
    expect(fourth).not.toBeNull();

    // 4th chip is on a lower row than the 1st
    expect(fourth!.y).toBeGreaterThan(first!.y + first!.height * 0.5);
  });

  // AC: EntriesView — filter sidebar to the left of the entry list
  test("EntriesView: filter sidebar is to the left of the entry list", async ({ page }) => {
    await switchTab(page, "Entries");

    const sidebar = await page.locator(".filter-bar").boundingBox();
    const list = await page.locator(".entry-list").boundingBox();
    expect(sidebar).not.toBeNull();
    expect(list).not.toBeNull();

    // Sidebar's right edge is to the left of (or at) the list's left edge
    expect(list!.x).toBeGreaterThanOrEqual(sidebar!.x + sidebar!.width - 2);

    // They overlap vertically
    const sidebarBottom = sidebar!.y + sidebar!.height;
    const listBottom = list!.y + list!.height;
    expect(sidebar!.y).toBeLessThan(listBottom);
    expect(list!.y).toBeLessThan(sidebarBottom);
  });

  // AC: EntriesView — filter bar is NOT sticky (position is not fixed/sticky)
  test("EntriesView: filter bar is not sticky at desktop", async ({ page }) => {
    await switchTab(page, "Entries");

    const position = await page.locator(".filter-bar").evaluate(
      (el) => getComputedStyle(el).position
    );
    expect(position).not.toBe("sticky");
    expect(position).not.toBe("fixed");
  });

  test("EntriesView: mobile touch targets collapse to desktop density", async ({ page }) => {
    await switchTab(page, "Entries");

    const controls = [
      page.locator("[data-week-trigger]"),
      page.getByRole("button", { name: "Redistribute" }),
      page.getByRole("button", { name: "Enter bulk-select mode" }),
      page.locator(".cat-chip-btn").first(),
    ];

    for (const control of controls) {
      const box = await control.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.height).toBeLessThan(44);
    }
    const direction = page.getByRole("radio", { name: "All", exact: true });
    await expect.poll(async () => (await direction.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(43.99);
    await expectTouchTarget(direction);
  });

  test("App and sheet chrome use desktop pointer density", async ({ page }) => {
    const appControls = [
      page.getByRole("button", { name: "Exit" }),
      page.getByRole("button", { name: "Open settings" }),
    ];
    for (const control of appControls) {
      const box = await control.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.height).toBeLessThan(44);
    }

    await page.getByRole("button", { name: "Open settings" }).click();
    const settings = page.locator('.sheet[data-state="open"]');
    for (const control of [
      settings.getByRole("button", { name: "Done" }),
      settings.getByRole("button", { name: "Show" }),
    ]) {
      const box = await control.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.height).toBeLessThan(44);
    }
    await settings.getByRole("button", { name: "Done" }).click();

    await switchTab(page, "Summary");
    const deeperStatsBox = await page.getByRole("button", { name: "Deeper statistics" }).boundingBox();
    expect(deeperStatsBox).not.toBeNull();
    expect(deeperStatsBox!.height).toBeLessThan(44);

    await page.getByRole("button", { name: "Add entry", exact: true }).click();
    const entrySheet = page.locator('.sheet[data-state="open"]');
    for (const control of [
      entrySheet.getByRole("button", { name: "Cancel" }),
      entrySheet.getByRole("button", { name: "Save", exact: true }),
    ]) {
      const box = await control.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.height).toBeLessThan(44);
    }
  });

  // AC: SummaryView — Category balances and spending pace form two columns
  test("SummaryView: Category balances and Spending pace are side by side", async ({ page }) => {
    await switchTab(page, "Summary");

    const housing = await page.getByText("Housing", { exact: true }).boundingBox();
    const spendingPace = await page.getByText("Spending pace", { exact: true }).boundingBox();
    expect(housing).not.toBeNull();
    expect(spendingPace).not.toBeNull();

    expect(spendingPace!.x).toBeGreaterThan(housing!.x + housing!.width);
    expect(Math.abs(spendingPace!.y - housing!.y)).toBeLessThan(40);
  });

  // AC: SummaryView — Category balances use the wider side of the 3:2 desktop grid
  test("SummaryView: Category balances use the wider desktop column", async ({ page }) => {
    await switchTab(page, "Summary");

    const categoryColumn = await page.locator(".summary-left").boundingBox();
    const paceColumn = await page.locator(".summary-aside").boundingBox();
    expect(categoryColumn).not.toBeNull();
    expect(paceColumn).not.toBeNull();

    expect(categoryColumn!.width).toBeGreaterThan(paceColumn!.width);
    expect(paceColumn!.x).toBeGreaterThanOrEqual(categoryColumn!.x + categoryColumn!.width - 2);
  });
});

// ─── Mobile 390×800 ──────────────────────────────────────────────────────────

test.describe("tablet 900px — touch composition", () => {
  test.use({ viewport: { width: 900, height: 800 } });

  test("routes stay stacked and controls keep touch density below 1024px", async ({ page }) => {
    await page.goto("/");
    await waitForAppReady(page);

    const hero = await page.locator(".hero-card").boundingBox();
    const categories = await page.locator(".category-scroll-wrap").boundingBox();
    expect(hero).not.toBeNull();
    expect(categories).not.toBeNull();
    expect(categories!.y).toBeGreaterThan(hero!.y + hero!.height);
    await expectTouchTarget(page.getByRole("button", { name: "Open settings" }));

    await switchTab(page, "Entries");
    const filters = await page.locator(".filter-bar").boundingBox();
    const entries = await page.locator(".entry-list").boundingBox();
    expect(filters).not.toBeNull();
    expect(entries).not.toBeNull();
    expect(entries!.y).toBeGreaterThan(filters!.y);
    await expectTouchTarget(page.getByRole("radio", { name: "All", exact: true }));

    await switchTab(page, "Summary");
    const funds = await page.locator(".summary-left").boundingBox();
    const pace = await page.locator(".summary-aside").boundingBox();
    expect(funds).not.toBeNull();
    expect(pace).not.toBeNull();
    expect(pace!.y).toBeGreaterThanOrEqual(funds!.y + funds!.height);
  });
});

test.describe("mobile 390px — layout unchanged", () => {
  test.use({ viewport: { width: 390, height: 800 } });

  test('App and Entries chrome provide 44px touch targets', async ({ page }) => {
    await expectTouchTarget(page.getByRole('button', { name: 'Exit' }));
    await expectTouchTarget(page.getByRole('button', { name: 'Open settings' }));

    await switchTab(page, 'Entries');

    await expectTouchTarget(page.locator('[data-week-trigger]'));
    await expectTouchTarget(page.getByRole('button', { name: 'Redistribute' }));
    await expectTouchTarget(page.getByRole('button', { name: 'Enter bulk-select mode' }));
  });

  test('Entry filters and Summary actions provide 44px touch targets', async ({ page }) => {
    await switchTab(page, 'Entries');

    const filters = page.locator('[role="radiogroup"] button, .cat-chip-btn');
    for (let index = 0; index < await filters.count(); index += 1) {
      await expectTouchTarget(filters.nth(index));
    }

    await switchTab(page, 'Summary');
    await expectTouchTarget(page.getByRole('button', { name: 'Deeper statistics' }));
  });

  test('Entry sheet actions and tag pills provide 44px touch targets', async ({ page }) => {
    await page.getByRole('button', { name: 'Add entry', exact: true }).click();
    const sheet = page.locator('.sheet[data-state="open"]');
    await sheet.waitFor({ state: 'visible' });

    await expectTouchTarget(sheet.getByRole('button', { name: 'Cancel' }));
    await expectTouchTarget(sheet.getByRole('button', { name: 'Save', exact: true }));

    const tagPills = sheet.locator('.tag-pill');
    for (let index = 0; index < await tagPills.count(); index += 1) {
      await expectTouchTarget(tagPills.nth(index));
    }
  });

  test('Entry sheet keeps the full Add leg action visible inside the sheet', async ({ page }) => {
    await page.getByRole('button', { name: 'Add entry', exact: true }).click();

    const sheetSelector = '.sheet[data-state="open"]';
    const sheet = page.locator(sheetSelector);
    const addLeg = sheet.getByRole('button', { name: /Split entry/ });
    await expect(addLeg).toBeVisible();
    await expectTouchTarget(addLeg);

    const [sheetBox, addLegBox] = await layoutBoxes(sheet.locator('..'), [
      sheetSelector,
      `${sheetSelector} .add-card`,
    ]);
    expect(sheetBox).not.toBeNull();
    expect(addLegBox).not.toBeNull();
    expect(addLegBox!.x).toBeGreaterThanOrEqual(sheetBox!.x);
    expect(addLegBox!.x + addLegBox!.width).toBeLessThanOrEqual(sheetBox!.x + sheetBox!.width);
  });

  test('Split Entry keeps multiple legs snapping and reveals keyboard focus', async ({ page }) => {
    await page.getByRole('button', { name: 'Add entry', exact: true }).click();

    const sheet = page.locator('.sheet[data-state="open"]');
    const addLeg = sheet.getByRole('button', { name: 'Split entry', exact: true });
    await addLeg.click();
    await sheet.getByRole('button', { name: 'Add leg', exact: true }).click();

    const carousel = sheet.locator('.carousel');
    const legCards = carousel.locator('.leg-card');
    await expect(legCards).toHaveCount(3);
    expect(await carousel.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
    expect(await carousel.evaluate((el) => getComputedStyle(el).scrollSnapType)).toContain('x');

    const categoryGroups = legCards.getByRole('group', { name: 'Category', exact: true });
    await expect(categoryGroups).toHaveCount(3);
    expect(await categoryGroups.evaluateAll(groups => groups.every(group => group.querySelectorAll('button[tabindex="0"]').length === 1))).toBe(true);

    const lastLegTag = legCards.last().locator('.tag-pill').last();
    await lastLegTag.evaluate((element) => (element as HTMLElement).focus({ preventScroll: true }));
    await expect(lastLegTag).toBeFocused();

    await expect.poll(async () => {
      const carouselBox = await carousel.boundingBox();
      const tagBox = await lastLegTag.boundingBox();
      if (!carouselBox || !tagBox) return false;
      return tagBox.x >= carouselBox.x && tagBox.x + tagBox.width <= carouselBox.x + carouselBox.width;
    }).toBe(true);
  });

  test('Settings actions provide 44px touch targets', async ({ page }) => {
    await page.getByRole('button', { name: 'Open settings' }).click();
    const sheet = page.locator('.sheet[data-state="open"]');
    await sheet.waitFor({ state: 'visible' });

    await expectTouchTarget(sheet.getByRole('button', { name: 'Done' }));
    await expectTouchTarget(sheet.getByRole('button', { name: 'Show' }));
  });

  test.beforeEach(async ({ page }) => {
    await page.goto("/");
    await waitForAppReady(page);
  });

  // AC: mobile HomeScreen — sections are stacked (category below hero)
  test("HomeScreen: hero card and category section are stacked vertically", async ({ page }) => {
    const hero = await page.locator(".hero-card").boundingBox();
    const cats = await page.locator(".category-scroll-wrap").boundingBox();
    expect(hero).not.toBeNull();
    expect(cats).not.toBeNull();

    // Category section starts below the hero card
    expect(cats!.y).toBeGreaterThan(hero!.y + hero!.height * 0.5);
  });

  // AC: mobile HomeScreen — chips stay in a single horizontal row
  test("HomeScreen: category chips are in a single horizontal scroll row", async ({ page }) => {
    const chips = page.locator(".cat-chip");
    await expect(chips.first()).toBeVisible();

    const first = await chips.nth(0).boundingBox();
    const fourth = await chips.nth(3).boundingBox();
    expect(first).not.toBeNull();
    expect(fourth).not.toBeNull();

    // All chips are at the same vertical position (within a few pixels)
    expect(Math.abs(fourth!.y - first!.y)).toBeLessThan(10);
  });

  // AC: mobile EntriesView — filter bar is above the entry list
  test("EntriesView: filter bar is above the entry list", async ({ page }) => {
    await switchTab(page, "Entries");

    const bar = await page.locator(".filter-bar").boundingBox();
    const list = await page.locator(".entry-list").boundingBox();
    expect(bar).not.toBeNull();
    expect(list).not.toBeNull();

    // Filter bar's bottom edge is above the list's top edge
    expect(list!.y).toBeGreaterThan(bar!.y + bar!.height * 0.5);
  });

  // AC: split carousel open — sheet clips horizontal overflow (overflow-x-clip) so that
  // the carousel's leg cards cannot push the sheet beyond the viewport width.
  // Primary assertion uses a computed-style check rather than a bounding-box check because
  // Playwright desktop Chrome at 390 px does not reproduce the scroll symptom as reliably as
  // real mobile browsers do; the CSS property directly verifies the fix.
  // Red before fix (overflow-x resolves to "auto" when only overflow-y-auto is set, per CSS spec);
  // green after adding overflow-x-clip.
  test("EntrySheet split mode: sheet has overflow-x clipped to prevent horizontal page scroll", async ({ page }) => {
    // Open the entry sheet
    await page.getByRole("button", { name: "Add entry", exact: true }).click();
    await page.locator('.sheet[data-state="open"]').waitFor({ state: "visible" });

    await page.locator(".carousel").waitFor({ state: "visible" });

    // Primary: sheet's overflow-x must be non-scrollable (clipped or hidden), not "auto".
    // Without the fix, CSS spec coerces overflow-x from visible→auto because overflow-y is "auto",
    // leaving the sheet able to scroll/grow horizontally.
    // With the fix (overflow-x-clip), Chrome normalises the computed value to "hidden" (an
    // alias for clip when combined with overflow-y:auto). Either "hidden" or "clip" are valid
    // non-scrollable outcomes; "auto" or "visible" are not acceptable.
    const sheetOverflowX = await page.locator(".sheet").evaluate(
      (el) => getComputedStyle(el).overflowX
    );
    expect(["hidden", "clip"]).toContain(sheetOverflowX);

    // Secondary: the sheet's right edge must not extend past the viewport.
    const sheetBox = await page.locator(".sheet").boundingBox();
    const viewportWidth = await page.evaluate(() => window.innerWidth);
    expect(sheetBox).not.toBeNull();
    expect(sheetBox!.x + sheetBox!.width).toBeLessThanOrEqual(viewportWidth + 1);

    // Sanity: carousel's own internal overflow-x is still auto (snap-scroll preserved).
    const carouselOverflowX = await page.locator(".carousel").evaluate(
      (el) => getComputedStyle(el).overflowX
    );
    expect(carouselOverflowX).toBe("auto");
  });

  // AC: mobile SummaryView — Spending pace follows the stacked Category balances
  test("SummaryView: Funds health content is stacked and usable", async ({ page }) => {
    await switchTab(page, "Summary");

    const rows = page.locator(".envelope-row");
    await expect(rows).toHaveCount(7);
    for (let index = 0; index < await rows.count(); index += 1) {
      const row = rows.nth(index);
      const category = row.locator(".cat-label");
      const valueBlock = row.locator(".text-right");

      await expect(row.locator(".direction-chip")).toContainText("This month");
      expect(await category.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);

      const rowBox = await row.boundingBox();
      const valueBox = await valueBlock.boundingBox();
      expect(rowBox).not.toBeNull();
      expect(valueBox).not.toBeNull();
      expect(valueBox!.x + valueBox!.width).toBeLessThanOrEqual(rowBox!.x + rowBox!.width);
    }

    const lastCategory = await page.getByText("Misc", { exact: true }).boundingBox();
    const spendingPace = await page.getByText("Spending pace", { exact: true }).boundingBox();
    const chart = await page
      .getByRole("img", { name: "Cumulative spending, This month versus Usual" })
      .boundingBox();
    expect(lastCategory).not.toBeNull();
    expect(spendingPace).not.toBeNull();
    expect(chart).not.toBeNull();

    expect(spendingPace!.y).toBeGreaterThan(lastCategory!.y + lastCategory!.height);
    expect(chart!.x).toBeGreaterThanOrEqual(0);
    expect(chart!.x + chart!.width).toBeLessThanOrEqual(390);
  });
});

test.describe("mobile 390×844 — fixed tab bar clearance", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("Summary: spending pace legend scrolls fully above the tab bar", async ({ page }) => {
    await page.goto("/");
    await waitForAppReady(page);
    await switchTab(page, "Summary");

    await expectClearOfTabBar(page, ".pace-chart > div:last-child");
  });

  test("Deeper stats: final category row scrolls fully above the tab bar", async ({ page }) => {
    await page.goto("/");
    await waitForAppReady(page);
    await switchTab(page, "Summary");
    await page.getByRole("button", { name: "Deeper statistics" }).click();

    await expectClearOfTabBar(page, ".cat-list .cat-row:last-child");
  });
});

test("narrow mobile navigation floats above the viewport edge", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto("/");
  await waitForAppReady(page);
  const dock = await page.locator('.tab-bar-pill').boundingBox();
  expect(dock).not.toBeNull();
  expect(dock!.x).toBeGreaterThan(0);
  expect(dock!.x + dock!.width).toBeLessThan(320);
  expect(dock!.y + dock!.height).toBeLessThan(700);
  for (const name of ['Home', 'Entries', 'Summary']) {
    await expectTouchTarget(page.locator('.tab-bar-pill').getByRole('button', { name }));
  }
});

test("mobile Entries keeps its final content and bulk controls clear of the dock", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  // Use a populated week even when the suite runs on Sunday, when the current
  // mock week contains too few entries to reach the scroll-to-top threshold.
  await page.clock.setFixedTime(new Date('2026-11-21T12:00:00+08:00'));
  await page.goto('/');
  await waitForAppReady(page);
  await switchTab(page, 'Entries');
  await expect(page.locator('.entry-list .add-entry-card')).toBeHidden();
  await expectClearOfTabBar(page, '[data-entry-row] >> nth=-1');
  const dockBefore = (await page.locator('.tab-bar-pill').boundingBox())!;
  const add = page.getByRole('button', { name: 'Add entry', exact: true });
  await expect(add).toBeVisible();
  const top = page.getByRole('button', { name: 'Scroll to top' });
  await expect(top).toBeVisible();
  const topBox = (await top.boundingBox())!;
  const addBox = (await add.boundingBox())!;
  const lastRow = (await page.locator('[data-entry-row]').last().boundingBox())!;
  expect(topBox.y + topBox.height).toBeLessThanOrEqual(dockBefore.y);
  expect(topBox.x + topBox.width).toBeLessThan(addBox.x);
  expect(lastRow.y + lastRow.height).toBeLessThanOrEqual(addBox.y);
  await page.getByRole('button', { name: 'Enter bulk-select mode' }).click();
  const dock = (await page.locator('.tab-bar-pill').boundingBox())!;
  const bar = (await page.locator('.select-bar').boundingBox())!;
  expect(bar.y + bar.height).toBeLessThanOrEqual(dock.y);
  const scroll = page.locator('.scroll-area');
  await scroll.evaluate(el => el.scrollTo({ top: el.scrollHeight }));
  const row = (await page.locator('[data-entry-row]').last().boundingBox())!;
  expect(row.y + row.height).toBeLessThanOrEqual(bar.y);
  const bulkTop = (await top.boundingBox())!;
  expect(bulkTop.y + bulkTop.height).toBeLessThanOrEqual(bar.y);
  expect(row.y + row.height).toBeLessThanOrEqual(bulkTop.y);
});

test('populated Entries switches its inline Add at the desktop breakpoint in both themes', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-11-21T12:00:00+08:00'));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await waitForAppReady(page);
  await switchTab(page, 'Entries');
  const inlineAdd = page.locator('.entry-list .add-entry-card');
  const settings = page.getByRole('dialog', { name: 'Settings', exact: true });
  const themeOptions = settings.getByRole('radiogroup', { name: 'Theme' });
  await expect(page.locator('[data-entry-row]').first()).toBeVisible();
  for (const theme of ['Light', 'Dark']) {
    await page.getByRole('button', { name: 'Open settings' }).click();
    const option = themeOptions.getByRole('radio', { name: theme, exact: true });
    await option.click();
    await expect(option).toBeChecked();
    await settings.getByRole('button', { name: 'Done' }).click();
    await expect(page.locator('html')).toHaveCSS('color-scheme', theme.toLowerCase());
    for (const width of [390, 1023, 1024, 1280]) {
      await page.setViewportSize({ width, height: 844 });
      if (width < 1024) await expect(inlineAdd).toBeHidden();
      else await expect(inlineAdd).toBeVisible();
    }
  }
});

test("mobile dock keeps keyboard focus and the current destination across routes", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto('/');
  await waitForAppReady(page);
  const dock = page.locator('.tab-bar-pill');
  const home = dock.getByRole('button', { name: 'Home' });
  const entries = dock.getByRole('button', { name: 'Entries' });
  const summary = dock.getByRole('button', { name: 'Summary' });
  await expect(home).toHaveAttribute('aria-current', 'page');
  await entries.focus();
  await expect(entries).toBeFocused();
  expect(await entries.evaluate(el => getComputedStyle(el).outlineStyle)).not.toBe('none');
  await page.keyboard.press('Enter');
  await expect(entries).toHaveAttribute('aria-current', 'page');
  await summary.click();
  await page.getByRole('button', { name: 'Deeper statistics' }).click();
  await expect(summary).toHaveAttribute('aria-current', 'page');
});

test.describe("desktop 1280×752 — fixed tab bar clearance", () => {
  test.use({ viewport: { width: 1280, height: 752 } });

  test("Entry sheet uses a 3:2 grid and lets one leg fill the primary column", async ({ page }) => {
    await page.goto("/");
    await waitForAppReady(page);
    await page.getByRole("button", { name: "Add entry", exact: true }).click();

    const sheet = page.locator('.sheet[data-state="open"]');
    const [primaryBox, detailsBox, legBox] = await layoutBoxes(sheet, [
      '.entry-sheet-primary', '.entry-sheet-details', '.leg-card',
    ]);

    expect(primaryBox).not.toBeNull();
    expect(detailsBox).not.toBeNull();
    expect(legBox).not.toBeNull();
    expect(primaryBox!.width).toBeGreaterThan(detailsBox!.width);
    expect(detailsBox!.x).toBeGreaterThan(primaryBox!.x + primaryBox!.width);
    expect(Math.abs(primaryBox!.y - detailsBox!.y)).toBeLessThan(8);
    expect(legBox!.width).toBeGreaterThan(primaryBox!.width * 0.9);
  });

  test("Deeper statistics keeps Flow beside the wider spending breakdown", async ({ page }) => {
    await page.goto("/");
    await waitForAppReady(page);
    await switchTab(page, "Summary");
    await page.getByRole("button", { name: "Deeper statistics" }).click();

    const flow = await page.locator(".deeper-stats-aside").boundingBox();
    const spending = await page.locator(".deeper-stats-main").boundingBox();
    expect(flow).not.toBeNull();
    expect(spending).not.toBeNull();
    expect(spending!.x).toBeGreaterThan(flow!.x + flow!.width);
    expect(spending!.width).toBeGreaterThan(flow!.width);
    expect(Math.abs(flow!.y - spending!.y)).toBeLessThan(8);
  });

  test("Settings keeps Connection beside the narrower preferences column", async ({ page }) => {
    await page.goto("/");
    await waitForAppReady(page);
    await page.getByRole("button", { name: "Open settings" }).click();

    const sheet = page.locator('.sheet[data-state="open"]');
    const connection = await sheet.locator(".settings-connection").boundingBox();
    const preferences = await sheet.locator(".settings-preferences").boundingBox();
    expect(connection).not.toBeNull();
    expect(preferences).not.toBeNull();
    expect(connection!.width).toBeGreaterThan(preferences!.width);
    expect(preferences!.x).toBeGreaterThan(connection!.x + connection!.width);
    const [connectionTop, preferencesTop] = await Promise.all([
      sheet.locator(".settings-connection").evaluate((element) => (element as HTMLElement).offsetTop),
      sheet.locator(".settings-preferences").evaluate((element) => (element as HTMLElement).offsetTop),
    ]);
    expect(Math.abs(connectionTop - preferencesTop)).toBeLessThan(8);
  });

  test("Redistribution bounds Amount above equal From and To panels", async ({ page }) => {
    await page.goto("/");
    await waitForAppReady(page);
    await switchTab(page, "Entries");
    await page.getByRole("button", { name: "Redistribute" }).click();

    const sheet = page.getByRole("dialog", { name: "Redistribute Funds" });
    const [amount, source, target] = await layoutBoxes(sheet, [
      '.redistribution-amount', '.redistribution-source', '.redistribution-target',
    ]);
    expect(amount).not.toBeNull();
    expect(source).not.toBeNull();
    expect(target).not.toBeNull();
    expect(amount!.y + amount!.height).toBeLessThanOrEqual(source!.y);
    expect(target!.x).toBeGreaterThan(source!.x + source!.width);
    expect(Math.abs(source!.width - target!.width)).toBeLessThan(4);
    expect(amount!.width).toBeLessThan(source!.width + target!.width);
  });

  test("dark theme distinguishes the canvas, cards, and elevated chrome", async ({ page }) => {
    await page.goto("/");
    await waitForAppReady(page);
    await page.getByRole("button", { name: "Open settings" }).click();
    await page.getByRole("radio", { name: "Dark", exact: true }).click();

    const tokens = await page.evaluate(() => {
      const styles = getComputedStyle(document.documentElement);
      return {
        canvas: styles.getPropertyValue("--app-bg").trim().toLowerCase(),
        surface: styles.getPropertyValue("--background").trim().toLowerCase(),
        card: styles.getPropertyValue("--card").trim().toLowerCase(),
        sheet: styles.getPropertyValue("--sheet-surface").trim().toLowerCase(),
        dock: styles.getPropertyValue("--dock-surface").trim().toLowerCase(),
        border: styles.getPropertyValue("--border").trim().toLowerCase(),
        text: styles.getPropertyValue("--foreground").trim().toLowerCase(),
        mutedText: styles.getPropertyValue("--muted-foreground").trim().toLowerCase(),
      };
    });

    expect(tokens).toEqual({
      canvas: "#080808",
      surface: "#080808",
      card: "#1c1c1e",
      sheet: "#202020",
      dock: "#171717",
      border: "#38383a",
      text: "#e6e6e8",
      mutedText: "#aeaeb2",
    });
  });

  test('Entry sheet keeps the Add leg action and sheet inside the viewport', async ({ page }) => {
    await page.goto('/');
    await waitForAppReady(page);
    await page.getByRole('button', { name: 'Add entry', exact: true }).click();

    const sheet = page.locator('.sheet[data-state="open"]');
    const addLeg = sheet.getByRole('button', { name: 'Split entry', exact: true });
    await expect(addLeg).toBeVisible();

    const sheetBox = await sheet.boundingBox();
    const addLegBox = await addLeg.boundingBox();
    expect(sheetBox).not.toBeNull();
    expect(addLegBox).not.toBeNull();
    expect(sheetBox!.x).toBeGreaterThanOrEqual(0);
    expect(sheetBox!.x + sheetBox!.width).toBeLessThanOrEqual(1280);
    expect(addLegBox!.x).toBeGreaterThanOrEqual(sheetBox!.x);
    expect(addLegBox!.x + addLegBox!.width).toBeLessThanOrEqual(sheetBox!.x + sheetBox!.width);
    expect(addLegBox!.height).toBeLessThan(44);

    const firstLegBox = await sheet.locator('.leg-card').first().boundingBox();
    expect(firstLegBox).not.toBeNull();
    expect(firstLegBox!.width).toBeLessThan(sheetBox!.width * 0.75);

    const firstTagBox = await sheet.locator('.tag-pill').first().boundingBox();
    expect(firstTagBox).not.toBeNull();
    expect(firstTagBox!.height).toBeLessThan(44);
  });

  test("Entries: final add-entry control scrolls fully above the tab bar", async ({ page }) => {
    await page.goto("/");
    await waitForAppReady(page);
    await switchTab(page, "Entries");

    await expectClearOfTabBar(page, ".entry-list .add-entry-card:last-child");
  });
});
