import { test, expect } from "@playwright/test";

test.use({
  viewport: { width: 390, height: 844 },
  hasTouch: true,
  isMobile: true,
});

test("upward pull tracks an inert preview and opens exactly once", async ({
  page,
}) => {
  await page.goto("/");
  const add = page.getByRole("button", { name: "Add entry", exact: true });
  const box = (await add.boundingBox())!;
  const x = box.x + box.width / 2,
    y = box.y + box.height / 2;
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ x, y }],
  });
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchMove",
    touchPoints: [{ x, y: y - 60 }],
  });
  const preview = page.locator("[data-entry-preview]");
  await expect(preview).toBeVisible();
  await expect(preview).toHaveAttribute("inert", "");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const top = (await preview.boundingBox())!.y;
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchMove",
    touchPoints: [{ x, y: y - 100 }],
  });
  await expect
    .poll(async () => (await preview.boundingBox())!.y)
    .toBeCloseTo(top - 40, 0);
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });
  await expect(page.getByRole("dialog", { name: "Add entry" })).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(1);
  await expect(page.locator("input:focus")).toHaveCount(0);
});

test("pointer opening starts from the bottom while keyboard opens immediately", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  const add = page.getByRole("button", { name: "Add entry", exact: true });
  await add.click();
  const dialog = page.getByRole("dialog", { name: "Add entry" });
  await expect(dialog).toHaveAttribute("data-entry-motion", "pointer");
  await expect(dialog).toHaveCSS("transition-duration", /0\.25s/);
  await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(dialog).toBeHidden();
  await add.focus();
  await page.keyboard.press("Enter");
  await expect(dialog).toBeVisible();
  await expect(dialog).not.toHaveAttribute("data-entry-motion", "pointer");
});

test("Sync pointer activation uses a scale and fade, keyboard activation remains immediate", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  const trigger = page.getByRole("button", { name: /Sync status/ });
  await trigger.click();
  const dialog = page.getByRole("dialog", { name: "Sync status" });
  await expect(dialog).toHaveAttribute("data-sync-motion", "pointer");
  await expect(dialog).toHaveCSS("transition-duration", /0\.2s/);
  await dialog.getByRole("button", { name: "Close sync status" }).click();
  await expect(dialog).toBeHidden();
  await trigger.focus();
  await page.keyboard.press("Enter");
  await expect(dialog).toBeVisible();
  await expect(dialog).not.toHaveAttribute("data-sync-motion", "pointer");
});

test("a reversed pull and cancelled pull settle without opening; the next tap works", async ({
  page,
}) => {
  await page.goto("/");
  const add = page.getByRole("button", { name: "Add entry", exact: true });
  const box = (await add.boundingBox())!;
  const x = box.x + box.width / 2,
    y = box.y + box.height / 2;
  const cdp = await page.context().newCDPSession(page);
  const start = () =>
    cdp.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ x, y }],
    });
  const move = (dy: number) =>
    cdp.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [{ x, y: y - dy }],
    });
  await start();
  await move(100);
  await move(15);
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });
  await expect(page.locator("[data-entry-preview]")).toBeHidden();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await start();
  await move(50);
  await expect(page.locator("[data-entry-preview]")).toBeVisible();
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchCancel",
    touchPoints: [],
  });
  await expect(page.locator("[data-entry-preview]")).toBeHidden();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await add.tap();
  await expect(page.getByRole("dialog", { name: "Add entry" })).toBeVisible();
});

test("reduced motion uses opacity for button-driven Add and Sync", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.getByRole("button", { name: "Add entry", exact: true }).click();
  const addDialog = page.getByRole("dialog", { name: "Add entry" });
  await expect(addDialog).toHaveCSS("transition-property", "opacity");
  await expect(addDialog).toHaveCSS("transition-duration", "0.08s");
  await addDialog.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(addDialog).toBeHidden();
  await page.getByRole("button", { name: /Sync status/ }).click();
  const sync = page.getByRole("dialog", { name: "Sync status" });
  await expect(sync).toHaveCSS("transition-property", "opacity");
  await expect(sync).toHaveCSS("transition-duration", "0.08s");
});

test("lost pointer capture cancels the preview and does not open", async ({
  page,
}) => {
  await page.goto("/");
  const add = page.getByRole("button", { name: "Add entry", exact: true });
  await add.evaluate((el) =>
    el.addEventListener(
      "pointerdown",
      (event) => {
        (el as HTMLElement).dataset.pointer = String(
          (event as PointerEvent).pointerId,
        );
      },
      { once: true },
    ),
  );
  const box = (await add.boundingBox())!,
    x = box.x + box.width / 2,
    y = box.y + box.height / 2;
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ x, y }],
  });
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchMove",
    touchPoints: [{ x, y: y - 100 }],
  });
  await expect(page.locator("[data-entry-preview]")).toBeVisible();
  await add.evaluate((el) =>
    el.releasePointerCapture(Number((el as HTMLElement).dataset.pointer)),
  );
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchMove",
    touchPoints: [{ x, y: y - 101 }],
  });
  await expect(page.locator("[data-entry-preview]")).toBeHidden();
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("a quick flick commits after 32 pixels", async ({ page }) => {
  await page.goto("/");
  const add = page.getByRole("button", { name: "Add entry", exact: true });
  const box = (await add.boundingBox())!,
    x = box.x + box.width / 2,
    y = box.y + box.height / 2;
  const cdp = await page.context().newCDPSession(page),
    t = Date.now() / 1000;
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ x, y }],
    timestamp: t,
  });
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchMove",
    touchPoints: [{ x, y: y - 45 }],
    timestamp: t + 0.02,
  });
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
    timestamp: t + 0.04,
  });
  await expect(page.getByRole("dialog", { name: "Add entry" })).toBeVisible();
});

for (const width of [390, 1280])
  test(`keyboard Add returns focus at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/");
    const add = page.getByRole("button", { name: "Add entry", exact: true });
    await add.focus();
    await page.keyboard.press("Space");
    const dialog = page.getByRole("dialog", { name: "Add entry" });
    await expect(dialog.getByLabel("Amount", { exact: true })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(add).toBeFocused();
  });

test("tablet pull hands the preview position to the real sheet", async ({
  page,
}) => {
  await page.setViewportSize({ width: 800, height: 850 });
  await page.goto("/");
  const add = page.getByRole("button", { name: "Add entry", exact: true });
  const box = (await add.boundingBox())!;
  const x = box.x + box.width / 2,
    y = box.y + box.height / 2;
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ x, y }],
  });
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchMove",
    touchPoints: [{ x, y: y - 100 }],
  });
  const preview = page.locator("[data-entry-preview]");
  await expect(preview).toBeVisible();
  const top = (await preview.boundingBox())!.y;
  await page.evaluate(() => {
    window.requestAnimationFrame = () => 1;
  });
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });
  const dialog = page.getByRole("dialog", { name: "Add entry" });
  await expect(dialog).toBeVisible();
  expect((await dialog.boundingBox())!.y).toBeCloseTo(top, 0);
});

test("closing Sync before its entrance frames cannot restart the entrance", async ({
  page,
}) => {
  await page.goto("/");
  await page.evaluate(() => {
    const callbacks = new Map<number, FrameRequestCallback>();
    let id = 0;
    window.requestAnimationFrame = (callback) => {
      callbacks.set(++id, callback);
      return id;
    };
    window.cancelAnimationFrame = (frame) => {
      callbacks.delete(frame);
    };
    (window as typeof window & { pendingFrames: () => number }).pendingFrames =
      () => callbacks.size;
  });
  await page.getByRole("button", { name: /Sync status/ }).click();
  const dialog = page.getByRole("dialog", { name: "Sync status" });
  await expect(dialog).toBeVisible();
  expect(
    await page.evaluate(() =>
      (
        window as typeof window & { pendingFrames: () => number }
      ).pendingFrames(),
    ),
  ).toBe(1);
  await dialog
    .getByRole("button", { name: "Close sync status" })
    .click({ force: true });
  expect(
    await page.evaluate(() =>
      (
        window as typeof window & { pendingFrames: () => number }
      ).pendingFrames(),
    ),
  ).toBe(0);
  await expect(dialog).toHaveCSS("opacity", "0");
  await expect(dialog).toBeHidden();
});
