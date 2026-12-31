import { test, expect } from "@playwright/test";

test("Connection requires both nonblank credentials before saving", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Settings" }).click();
  const save = page.getByRole("button", { name: "Save", exact: true });
  await expect(save).toBeDisabled();
  await page.getByLabel("GAS URL").fill("   ");
  await page.getByLabel("API Secret").fill("secret");
  await expect(save).toBeDisabled();
  await page.getByLabel("GAS URL").fill("https://fixture.invalid/exec");
  await expect(save).toBeEnabled();
});

test("validation shows progress, sends trimmed credentials once, and preserves the previous Connection on rejection", async ({
  page,
}) => {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const validations: unknown[] = [];
  await page.route("https://fixture.invalid/exec**", async (route) => {
    if (route.request().method() !== "POST")
      return route.fulfill({
        json: {
          entries: [],
          master: { onHand: 0, budgets: {} },
          categories: {},
          config: {},
          stats: {},
        },
      });
    validations.push(route.request().postDataJSON());
    await gate;
    await route.fulfill({
      json: {
        ok: false,
        code: "auth",
        message: "Rejected",
        error: "unauthorized",
      },
    });
  });
  await page.addInitScript(() =>
    localStorage.setItem(
      "next_ms_connection",
      JSON.stringify({
        gasUrl: "https://fixture.invalid/exec",
        apiSecret: "previous",
      }),
    ),
  );
  await page.goto("/");
  await page.getByRole("button", { name: "Settings" }).click();
  await page
    .getByLabel("GAS URL")
    .fill("  https://fixture.invalid/exec  ");
  await page.getByLabel("API Secret").fill("  bad  ");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("button", { name: "Checking…" })).toBeDisabled();
  expect(validations).toHaveLength(1);
  expect(validations[0]).toMatchObject({ action: "validate", secret: "bad" });
  release();
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Save", exact: true }),
  ).toBeEnabled();
  expect(
    await page.evaluate(
      () => JSON.parse(localStorage.getItem("next_ms_connection")!).apiSecret,
    ),
  ).toBe("previous");
});

test("secret visibility resets when Settings reopens", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Settings" }).click();
  const secret = page.getByLabel("API Secret");
  await secret.fill("fixture-secret");
  await expect(secret).toHaveAttribute("type", "password");
  await page.getByRole("button", { name: "Show secret" }).click();
  await expect(secret).toHaveAttribute("type", "text");
  await expect(secret).toHaveValue("fixture-secret");
  await page.getByRole("button", { name: "Hide secret" }).click();
  await expect(secret).toHaveAttribute("type", "password");
  await page.getByRole("button", { name: "Show secret" }).click();
  await page.getByRole("button", { name: "Close settings" }).click();
  await page.getByRole("button", { name: "Settings" }).click();
  await expect(page.getByLabel("API Secret")).toHaveAttribute(
    "type",
    "password",
  );
});

test("Settings groups Connection beside preferences on desktop and stacks them on mobile", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/");
  await page.getByRole("button", { name: "Settings" }).press("Enter");
  const dialog = page.getByRole("dialog", { name: "Settings" });
  const connection = dialog.getByRole("group", { name: "Connection" });
  const keyboard = dialog.getByRole("group", { name: "Keyboard" });
  const appearance = dialog.getByRole("group", { name: "Appearance" });
  const spreadsheet = dialog.getByRole("group", {
    name: "Spreadsheet Settings",
  });
  await expect(spreadsheet.getByText(/Config/)).toBeVisible();
  await expect(spreadsheet.getByText(/Categories/)).toBeVisible();
  const c = (await connection.boundingBox())!;
  const k = (await keyboard.boundingBox())!;
  const a = (await appearance.boundingBox())!;
  expect(k.x).toBeGreaterThan(c.x + c.width - 1);
  expect(a.y).toBeGreaterThan(k.y);
  await page.setViewportSize({ width: 390, height: 844 });
  const mobileC = (await connection.boundingBox())!;
  const mobileK = (await keyboard.boundingBox())!;
  expect(mobileK.y).toBeGreaterThan(mobileC.y + mobileC.height - 1);
  expect((await dialog.boundingBox())!.width).toBeLessThanOrEqual(390);
});

test("Connection gate reports unreachable and rejected deployments then unlocks after a successful retry", async ({
  page,
}) => {
  let attempts = 0;
  await page.addInitScript(() =>
    localStorage.setItem("next_ms_mock_dismissed", "1"),
  );
  await page.route("https://fixture.invalid/exec**", async (route) => {
    if (route.request().method() !== "POST")
      return route.fulfill({
        json: {
          entries: [],
          master: { onHand: 0, budgets: {} },
          categories: {},
          config: {},
          stats: {},
        },
      });
    attempts++;
    if (attempts === 1) return route.abort("failed");
    if (attempts === 2)
      return route.fulfill({
        json: {
          ok: false,
          code: "auth",
          message: "Rejected",
          error: "unauthorized",
        },
      });
    return route.fulfill({ json: { ok: true } });
  });
  await page.goto("/");
  const gate = page.getByRole("dialog", { name: "Connect your spreadsheet" });
  await expect(gate).toHaveCSS("border-width", "0px");
  await expect(gate.getByRole("link", { name: "Copy the template" })).toHaveAttribute("href", /\/template\/preview$/);
  await expect(gate.getByRole("listitem")).toHaveCount(4);
  await expect(gate.getByText(/Show connection details/)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(gate).toBeVisible();
  await expect(
    gate.getByRole("button", { name: "Save", exact: true }),
  ).toBeDisabled();
  await gate
    .getByLabel("GAS URL")
    .fill(" https://fixture.invalid/exec ");
  await gate.getByLabel("API Secret").fill(" secret ");
  await gate.getByRole("button", { name: "Save", exact: true }).click();
  await expect(gate.getByRole("alert")).toContainText("reach");
  await gate.getByRole("button", { name: "Save", exact: true }).click();
  await expect(gate.getByRole("alert")).toContainText("Secret rejected");
  await gate.getByRole("button", { name: "Save", exact: true }).click();
  await expect(gate).toBeHidden();
  await expect
    .poll(() =>
      page.evaluate(() =>
        JSON.parse(localStorage.getItem("next_ms_connection")!),
      ),
    )
    .toEqual({ gasUrl: "https://fixture.invalid/exec", apiSecret: "secret" });
});

for (const width of [390, 1280])
  for (const theme of ["light", "dark"]) {
    test(`Settings remains contained at ${width}px in ${theme}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.addInitScript(
        (theme) => localStorage.setItem("theme-preference", theme),
        theme,
      );
      await page.goto("/");
      await page.getByRole("button", { name: "Settings" }).click();
      const dialog = page.getByRole("dialog", { name: "Settings" });
      await dialog
        .getByLabel("GAS URL")
        .fill("https://fixture.invalid/" + "long".repeat(100));
      await dialog.getByLabel("API Secret").fill("secret".repeat(100));
      await expect(
        dialog.getByRole("radio", {
          name: theme === "light" ? "Light" : "Dark",
        }),
      ).toBeChecked();
      expect(
        await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth),
      ).toBe(true);
      await dialog.getByRole("radio", { name: "System" }).focus();
      await expect(dialog.getByRole("radio", { name: "System" })).toBeFocused();
    });
  }
