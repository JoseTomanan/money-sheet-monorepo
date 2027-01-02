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
  await expect(dialog).toHaveAttribute("data-sheet-opening", "true");
  await expect(dialog).toHaveCSS("transition-duration", /0\.25s/);
  await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(dialog).toBeHidden();
  await add.focus();
  await page.keyboard.press("Enter");
  await expect(dialog).toBeVisible();
  await expect(dialog).not.toHaveAttribute("data-sheet-opening", "true");
});

test("Escape closes pointer-opened Add Entry without a slide", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  const add = page.getByRole("button", { name: "Add entry", exact: true });
  await add.click();
  const dialog = page.getByRole("dialog", { name: "Add entry" });
  const sheet = await dialog.elementHandle();
  await page.keyboard.press("Escape");
  expect(await sheet.evaluate((node) => node.style.pointerEvents)).not.toBe("none");
  await expect(dialog).toBeHidden();
  await expect(add).toBeFocused();
});

test("Add Entry retains modal focus while its backdrop is still exiting", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  const add = page.getByRole("button", { name: "Add entry", exact: true });
  await add.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Add entry" });
  await expect(dialog).toBeVisible();

  await dialog.evaluate(async (sheet) => {
    const overlay = document.querySelector('.overlay--sheet[data-state="open"]')!;
    const cancel = [...sheet.querySelectorAll("button")].find((button) => button.textContent === "Cancel")!;
    cancel.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 }));
    const [backdropExit] = overlay.getAnimations();
    const [sheetExit] = sheet.getAnimations();
    backdropExit.pause();
    await sheetExit.finished;
  });
  await expect(dialog).toBeAttached();
  expect(await dialog.evaluate((sheet) => sheet.contains(document.activeElement))).toBe(true);

  await page.keyboard.press("Tab");
  await expect(dialog).not.toBeAttached();
  await expect(add).toBeFocused();
});

test("pointer Cancel takes over when a short Add Entry pull is settling", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  const add = page.getByRole("button", { name: "Add entry", exact: true });
  await add.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Add entry" });
  const handle = dialog.locator(".entry-drag-handle");
  await expect(handle).toBeVisible();
  const recovery = await dialog.evaluateHandle((sheet) => ({
    exitsBelowViewport: new Promise<boolean>((resolve) => {
      document.addEventListener("pointerup", () => {
        // Cancel right after release, before Playwright waits for the moving sheet to settle.
        const cancel = sheet.querySelector<HTMLButtonElement>(".form-sheet-header button")!;
        cancel.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 }));
        requestAnimationFrame(() => {
          const slide = sheet.getAnimations().find(animation =>
            animation instanceof CSSTransition && animation.transitionProperty === "transform",
          );
          slide?.finish();
          resolve(!!slide && Math.round(sheet.getBoundingClientRect().top) === innerHeight);
        });
      }, { once: true });
    }),
  }));

  const box = (await handle.boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + 24);
  expect(await dialog.evaluate((sheet) => (sheet as HTMLElement).style.transform)).toBe("translateY(24px)");
  await page.mouse.up();

  expect(await recovery.evaluate(({ exitsBelowViewport }) => exitsBelowViewport)).toBe(true);
  await expect(dialog).toBeHidden();
  await expect(add).toBeFocused();
});

test("re-grabbing a swipe takes over at the painted position and can reverse dismissal", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  const add = page.getByRole("button", { name: "Add entry", exact: true });
  await add.tap();
  const dialog = page.getByRole("dialog", { name: "Add entry" });
  const handle = dialog.locator(".entry-drag-handle");
  const offset = () => dialog.evaluate((sheet) => new DOMMatrix(getComputedStyle(sheet).transform).m42);
  await expect(dialog).toHaveCSS("transform", "none");
  const start = (await handle.boundingBox())!;
  await dialog.evaluate((sheet) => {
    document.addEventListener("pointerup", () => {
      for (const node of [sheet, document.querySelector('.overlay--sheet[data-state="open"]')!]) {
        for (const animation of node.getAnimations()) {
          animation.pause();
          animation.currentTime = 60;
        }
      }
    }, { once: true });
  });
  const x = start.x + start.width / 2;
  const y = start.y + start.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + 150);
  await page.mouse.up();

  const pausedOffset = await offset();
  expect(pausedOffset).toBeGreaterThan(150);
  const paused = (await handle.boundingBox())!;
  const grabY = paused.y + paused.height / 2;
  await page.mouse.move(x, grabY);
  await page.mouse.down();
  expect(await offset()).toBeCloseTo(pausedOffset, 0);
  await page.mouse.move(x, grabY - 100);
  expect(await offset()).toBeCloseTo(pausedOffset - 100, 0);
  await page.mouse.up();
  await expect(dialog).toHaveCSS("transform", "none");

  const settled = (await handle.boundingBox())!;
  const settledY = settled.y + settled.height / 2;
  await page.mouse.move(x, settledY);
  await page.mouse.down();
  await page.mouse.move(x, settledY + 150);
  await page.mouse.up();
  await expect(dialog).toBeHidden();
  await expect(add).toBeFocused();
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

test("reduced motion keeps Add Entry stationary after releasing an upward pull", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const add = page.getByRole("button", { name: "Add entry", exact: true });
  const { x, y, width, height } = (await add.boundingBox())!;
  await page.mouse.move(x + width / 2, y + height / 2);
  await page.mouse.down();
  await page.mouse.move(x + width / 2, y + height / 2 - 100);
  const preview = page.locator("[data-entry-preview]");
  await expect(preview).toBeVisible();
  await page.mouse.up();
  const dialog = page.getByRole("dialog", { name: "Add entry" });
  await expect(preview).toBeHidden();
  await expect(dialog).toHaveCSS("transition-property", "opacity");
  await expect(dialog).toHaveCSS("transition-duration", "0.08s");
  await expect(dialog).toHaveCSS("transform", "none");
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
    await expect(dialog).toHaveCSS("transition-duration", "0s");
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(add).toBeFocused();
  });

test.describe("desktop Add Entry", () => {
  test.use({ viewport: { width: 1280, height: 720 }, hasTouch: false, isMobile: false });

  test("pointer opens a centered dialog without a sheet handle", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.goto("/");
    const add = page.getByRole("button", { name: "Add entry", exact: true });
    await add.click();
    const dialog = page.getByRole("dialog", { name: "Add entry" });
    await expect(dialog).toHaveCSS("transition-property", "opacity, transform");
    await expect(dialog).toHaveCSS("transform", "none");
    await expect(dialog.getByLabel("Drag to dismiss")).toHaveCount(0);
    const { x, y, width, height } = (await dialog.boundingBox())!;
    expect(x + width / 2).toBeCloseTo(640, 0);
    expect(y + height / 2).toBeCloseTo(360, 0);
    expect(y + height).toBeLessThan(720);
    await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(dialog).toBeHidden();
    await expect(add).toBeFocused();
  });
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

test("closing Sync mid-entrance reverses the fade and restores focus", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  await page.evaluate(() => {
    const pauseEntrance = (event: TransitionEvent) => {
      const panel = event.target;
      if (
        !(panel instanceof HTMLElement) ||
        !panel.matches(".sync-panel") ||
        event.propertyName !== "opacity"
      ) return;
      document.removeEventListener("transitionrun", pauseEntrance);
      for (const animation of panel.getAnimations()) {
        animation.pause();
        animation.currentTime = 40;
      }
      panel.dataset.entrancePaused = "";
    };
    document.addEventListener("transitionrun", pauseEntrance);
  });
  const trigger = page.getByRole("button", { name: /Sync status/ });
  await trigger.click();
  const dialog = page.getByRole("dialog", { name: "Sync status" });
  await expect(dialog).toHaveAttribute("data-entrance-paused", "");
  const { opacity, centerX, centerY } = await dialog.evaluate((panel) => {
    const bounds = panel.getBoundingClientRect();
    return {
      opacity: Number(getComputedStyle(panel).opacity),
      centerX: bounds.x + bounds.width / 2 - innerWidth / 2,
      centerY: bounds.y + bounds.height / 2 - innerHeight / 2,
    };
  });
  expect(opacity).toBeGreaterThan(0);
  expect(opacity).toBeLessThan(1);
  expect(centerX).toBeCloseTo(0, 0);
  expect(centerY).toBeCloseTo(0, 0);

  const exitOpacities = await dialog.evaluate((panel) => {
    const close = panel.querySelector<HTMLButtonElement>('[aria-label="Close sync status"]')!;
    close.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
    close.click();
    const fade = panel.getAnimations().find(
      (animation) => animation instanceof CSSTransition && animation.transitionProperty === "opacity",
    );
    if (!fade) throw new Error("Expected a reversed opacity transition");
    const keyframes = (fade.effect as KeyframeEffect).getKeyframes();
    return keyframes.map((keyframe) => Number(keyframe.opacity));
  });
  expect(exitOpacities[0]).toBeCloseTo(opacity);
  expect(exitOpacities[1]).toBe(0);
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
});
