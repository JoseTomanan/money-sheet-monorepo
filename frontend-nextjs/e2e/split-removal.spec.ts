import { expect, test } from "@playwright/test";

test.use({ timezoneId: "Asia/Manila" });

for (const width of [390, 1440]) {
  for (const direction of ["Outgoing", "Incoming"] as const) {
    test(`${direction} draft survives adding and removing split legs at ${width}px`, async ({ page }) => {
      await page.clock.setFixedTime(new Date("2026-12-03T12:00:00+08:00"));
      await page.setViewportSize({ width, height: 844 });
      await page.goto("/");
      await page.getByRole("button", { name: "Add entry", exact: true }).click();
      const draft = page.getByRole("dialog", { name: "Add entry" });
      await draft.getByRole("button", { name: direction, exact: true }).click();
      const first = draft.getByLabel("Amount", { exact: true });
      await first.fill("42");
      await draft.getByRole("button", { name: "FOOD", exact: true }).click();
      if (direction === "Outgoing") await draft.getByRole("button", { name: "Dining", exact: true }).click();
      const description = draft.getByLabel("Description");
      await description.fill("Draft preserved");
      const date = draft.getByLabel("Date");
      const initialDate = await date.inputValue();
      const addSplit = draft.getByRole("button", { name: "Add split", exact: true });
      const legs = draft.getByRole("navigation", { name: "Split legs" });
      const firstLeg = legs.getByRole("button", { name: "Leg 1", exact: true });
      await expect(legs).toHaveCount(0);
      await expect(draft.getByRole("button", { name: "Remove split 1" })).toHaveCount(0);

      await addSplit.click();
      await expect(draft.getByLabel("Split amount 2")).toBeFocused();
      await expect(firstLeg).toBeVisible();
      await addSplit.click();
      await expect(draft.getByLabel("Split amount 3")).toBeFocused();
      await draft.getByRole("button", { name: "Remove split 3" }).click();
      await expect(draft.getByLabel("Split amount 2")).toBeFocused();
      await draft.getByRole("button", { name: "Remove split 2" }).click();
      await expect(first).toBeFocused();
      await expect(first).toHaveValue("42");
      await expect(description).toHaveValue("Draft preserved");
      await expect(date).toHaveValue(initialDate);
      await expect(legs).toHaveCount(0);
      await expect(draft.getByRole("button", { name: /Remove split/ })).toHaveCount(0);
      await expect(addSplit).toBeVisible();
      await expect(draft.getByRole("button", { name: "Save", exact: true })).toBeEnabled();
    });
  }
}

test("removing the first leg preserves the surviving Outgoing Tag controls", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Add entry", exact: true }).click();
  const draft = page.getByRole("dialog", { name: "Add entry" });
  await draft.getByRole("button", { name: "FOOD", exact: true }).click();
  await draft.getByRole("button", { name: "Add split", exact: true }).click();
  const survivor = draft.getByRole("region", { name: "Leg 2" });
  await survivor.getByRole("button", { name: "TRANSIT", exact: true }).click();
  await survivor.getByLabel("Split amount 2").fill("15");
  await draft.getByRole("button", { name: "Remove split 1", exact: true }).click();

  const survivingAmount = draft.getByLabel("Amount", { exact: true });
  await expect(survivingAmount).toBeFocused();
  await expect(survivingAmount).toHaveValue("15");
  await expect(draft.getByRole("button", { name: "TRANSIT", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(draft.getByRole("button", { name: "FOOD", exact: true })).toHaveCount(0);
  await expect(draft.getByRole("button", { name: "Save", exact: true })).toBeEnabled();
});
