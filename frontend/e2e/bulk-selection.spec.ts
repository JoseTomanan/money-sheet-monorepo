import { expect, test, type Page } from "@playwright/test";
import type { Entry } from "../../legacy/frontend/src/lib/types";
import { FIXTURE_GAS_URL, FIXTURE_SECRET, interceptGas, seedConnection } from "./gas-fixture";

const secondUrl = "https://second-fixture.invalid/exec";
const entriesUrl = "/entries/?week=2026-11-29";
const firstEntry: Entry = {
  id: 11,
  row: 2,
  date: "2026-12-01",
  tag: "FOOD",
  mainCategory: "FOOD",
  description: "First destination",
  direction: "O",
  amount: 10,
};
const secondEntry = { ...firstEntry, description: "Second destination" };
const selectMode = (page: Page) => page.getByRole("button", { name: "Enter bulk-select mode" });
const deleteAction = (page: Page) => page.getByRole("button", { name: "Delete", exact: true });

async function saveConnection(
  page: Page,
  url: string,
  secret = FIXTURE_SECRET,
  whileConfirming = false,
) {
  const trigger = page.getByRole("button", {
    name: "Settings",
    exact: true,
    includeHidden: true,
  });
  // Drive a concurrent Settings save while Radix keeps the Entries UI modal.
  if (whileConfirming) await trigger.evaluate((button) => (button as HTMLButtonElement).click());
  else await trigger.click();
  const settings = page.getByRole("dialog", { name: "Settings" });
  await settings.getByLabel("GAS URL").fill(url);
  await settings.getByLabel("API Secret").fill(secret);
  await settings.getByRole("button", { name: "Save", exact: true }).click();
  await expect(settings).toBeHidden();
}

async function serveEntries(page: Page, entries: Entry[], url = FIXTURE_GAS_URL) {
  return interceptGas(
    page,
    async ({ action, route }) => {
      if (action !== "getEntries") return;
      await route.fulfill({ json: { entries } });
      return true;
    },
    url,
  );
}

test("bulk selection expires when Settings switches destinations with overlapping Entry IDs", async ({
  page,
}) => {
  const first = await serveEntries(page, [firstEntry]);
  const second = await serveEntries(page, [secondEntry], secondUrl);
  const deletes = () => [...first, ...second].filter(({ action }) => action === "deleteEntry");
  await seedConnection(page);
  await page.goto(entriesUrl);
  await selectMode(page).click();
  await page.getByRole("checkbox", { name: /First destination/ }).click();
  await expect(page.getByText("1 selected", { exact: true })).toBeVisible();

  await saveConnection(page, secondUrl);
  await expect(page.getByText("Second destination", { exact: true })).toBeVisible();
  await expect(selectMode(page)).toBeVisible();
  await page.keyboard.press("Delete");
  await expect(page.getByRole("alertdialog", { name: "Delete entries" })).toHaveCount(0);
  expect(deletes()).toHaveLength(0);
  await selectMode(page).click();
  const newEntry = page.getByRole("checkbox", { name: /Second destination/ });
  await expect(newEntry).not.toBeChecked();
  await expect(deleteAction(page)).toBeDisabled();
  await newEntry.click();

  await saveConnection(page, FIXTURE_GAS_URL);
  await selectMode(page).click();
  await expect(page.getByRole("checkbox", { name: /First destination/ })).not.toBeChecked();
  await page.getByRole("checkbox", { name: /First destination/ }).click();

  await saveConnection(page, secondUrl);
  await selectMode(page).click();
  await newEntry.click();
  await deleteAction(page).click();
  await page
    .getByRole("alertdialog", { name: "Delete entries" })
    .getByRole("button", { name: "Delete", exact: true })
    .click();
  await expect.poll(deletes).toHaveLength(1);
  expect(deletes()[0].body).toMatchObject({ id: 11, secret: FIXTURE_SECRET });
  expect(second).toContain(deletes()[0]);
});
for (const transition of ["different URL", "changed secret", "Mock Mode"] as const) {
  test(`bulk confirmation expires after a Connection change (${transition})`, async ({ page }) => {
    const fromMock = transition === "Mock Mode";
    const nextUrl = transition === "different URL" ? secondUrl : FIXTURE_GAS_URL;
    const nextSecret = transition === "changed secret" ? "rotated-fixture-secret" : FIXTURE_SECRET;
    const fixtureEntries = [firstEntry];
    const first = await serveEntries(page, fixtureEntries);
    const next = nextUrl === secondUrl ? await serveEntries(page, [secondEntry], nextUrl) : first;
    if (!fromMock) await seedConnection(page);
    await page.clock.setFixedTime(new Date("2026-12-03T12:00:00+08:00"));
    await page.goto(entriesUrl);
    await selectMode(page).click();
    const selectedRow = page.getByRole("checkbox").first();
    if (fromMock) {
      const mockId = Number(await selectedRow.getAttribute("data-entry-row"));
      fixtureEntries[0] = { ...firstEntry, id: mockId };
    }
    await selectedRow.click();
    await deleteAction(page).click();

    const dialog = page.getByRole("alertdialog", { name: "Delete entries" });
    const confirm = dialog.getByRole("button", { name: "Delete", exact: true });
    const staleButton = await confirm.elementHandle();
    if (!fromMock) {
      await saveConnection(page, FIXTURE_GAS_URL, FIXTURE_SECRET, true);
      await expect(confirm).toBeVisible();
      await expect(dialog).toContainText("Delete 1 entry?");
      await expect(page.getByRole("checkbox", { checked: true, includeHidden: true })).toHaveCount(1);
    }
    await saveConnection(page, nextUrl, nextSecret, true);
    await expect(
      page.getByText(nextUrl === secondUrl ? secondEntry.description : firstEntry.description, {
        exact: true,
      }),
    ).toBeVisible();
    await expect(dialog).toBeHidden();
    await staleButton.evaluate((button) => (button as HTMLButtonElement).click());
    await expect(selectMode(page)).toBeVisible();
    expect([...first, ...next].filter(({ action }) => action === "deleteEntry")).toHaveLength(0);
    expect(
      await page.evaluate(
        (key) => JSON.parse(localStorage.getItem(key) ?? "[]"),
        `next_ms_queue:v2:${JSON.stringify(nextUrl)}`,
      ),
    ).toEqual([]);
  });
}

test("bulk confirmation requires a fresh proposal after a selected Entry disappears", async ({
  page,
}) => {
  const survivor = {
    ...firstEntry,
    id: 12,
    row: 3,
    description: "Still eligible",
  };
  const entries = [firstEntry, survivor];
  let releaseRefresh!: () => void;
  const pendingRefresh = new Promise<void>((resolve) => {
    releaseRefresh = resolve;
  });
  let reads = 0;
  await seedConnection(page);
  const requests = await interceptGas(page, async ({ action, route }) => {
    if (action !== "getEntries") return;
    if (++reads === 2) await pendingRefresh;
    await route.fulfill({ json: { entries } });
    return true;
  });
  await page.goto(entriesUrl);
  await selectMode(page).click();
  await page.getByRole("button", { name: "Select all" }).click();

  await page.getByRole("button", { name: "Sync status" }).click();
  await page.getByRole("button", { name: "Refresh data" }).click();
  await page.getByRole("button", { name: "Close sync status" }).click();
  await deleteAction(page).click();
  const dialog = page.getByRole("alertdialog", { name: "Delete entries" });
  await expect(dialog).toContainText("Delete 2 entries?");
  entries.shift();
  releaseRefresh();
  await expect(page.getByText(firstEntry.description, { exact: true })).toBeHidden();
  await expect(dialog.getByRole("alert")).toHaveText(
    "The selected entries changed. Review your selection and confirm again.",
  );
  const deletes = () => requests.filter(({ action }) => action === "deleteEntry");
  await dialog
    .getByRole("button", { name: "Delete", exact: true })
    .evaluate((button) => (button as HTMLButtonElement).click());
  expect(deletes()).toHaveLength(0);

  await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(deleteAction(page)).toBeFocused();
  await expect(page.getByText("1 selected", { exact: true })).toBeVisible();
  await deleteAction(page).click();
  await expect(dialog).toContainText("Delete 1 entry?");
  await dialog.getByRole("button", { name: "Delete", exact: true }).click();
  await expect.poll(deletes).toHaveLength(1);
  expect(deletes()[0].body).toMatchObject({ id: survivor.id });
});

test("select all replaces hidden selections across week, Direction, and Category filters", async ({
  page,
}) => {
  const incoming: Entry = {
    ...firstEntry,
    id: 12,
    row: 3,
    description: "Incoming Transit",
    direction: "I",
    tag: "TRANSIT",
    mainCategory: "TRANSIT",
  };
  const priorWeek: Entry = {
    ...firstEntry,
    id: 13,
    date: "2026-11-23",
    description: "Previous week",
  };
  await seedConnection(page);
  await page.clock.setFixedTime(new Date("2026-12-03T12:00:00+08:00"));
  await interceptGas(page, async ({ action, route }) => {
    if (action === "getEntries")
      await route.fulfill({
        json: { entries: [firstEntry, incoming, priorWeek] },
      });
    else if (action === "getCategories")
      await route.fulfill({ json: { categories: { FOOD: [], TRANSIT: [] } } });
    else return;
    return true;
  });
  await page.goto(entriesUrl);
  await selectMode(page).click();
  const checkbox = (name: string) => page.getByRole("checkbox", { name: new RegExp(name) });
  const count = page.getByText("1 selected", { exact: true });
  const direction = page.getByRole("group", { name: "Direction" });
  const category = page.getByRole("group", { name: "Category" });
  await checkbox(firstEntry.description).click();

  await direction.getByRole("button", { name: "Incoming" }).click();
  await expect(checkbox(firstEntry.description)).toHaveCount(0);
  await expect(count).toBeVisible();
  await direction.getByRole("button", { name: "All", exact: true }).click();
  await category.getByRole("button", { name: /Transit/ }).click();
  await expect(checkbox(firstEntry.description)).toHaveCount(0);
  await expect(count).toBeVisible();
  await page.getByRole("button", { name: "Select all" }).click();
  await expect(checkbox(incoming.description)).toBeChecked();
  await expect(count).toBeVisible();
  await category.getByRole("button", { name: /^All/ }).click();
  await expect(checkbox(firstEntry.description)).not.toBeChecked();

  await page.getByRole("button", { name: /Choose week/ }).click();
  await page.getByRole("button", { name: /Nov 22/ }).click();
  await expect(count).toBeVisible();
  await expect(checkbox(priorWeek.description)).not.toBeChecked();
  await page.keyboard.press("ControlOrMeta+a");
  await expect(checkbox(priorWeek.description)).toBeChecked();
  await expect(count).toBeVisible();
  await page.getByRole("button", { name: /Choose week/ }).click();
  await page.getByRole("button", { name: /Nov 29/ }).click();
  await expect(checkbox(incoming.description)).not.toBeChecked();
  await expect(count).toBeVisible();
});

test("a replaying Entry loses its checked state and local or deleting Entries stay excluded", async ({
  page,
}) => {
  const survivor = {
    ...firstEntry,
    id: 12,
    row: 3,
    description: "Eligible survivor",
  };
  const deleting = {
    ...firstEntry,
    id: 13,
    row: 4,
    description: "Pending removal",
  };
  const queueKey = `next_ms_queue:v2:${JSON.stringify(FIXTURE_GAS_URL)}`;
  await seedConnection(page);
  await page.addInitScript(
    ({ key, date }) => {
      let online = false;
      window.addEventListener("online", () => {
        online = true;
      });
      Object.defineProperty(navigator, "onLine", { get: () => online });
      localStorage.setItem(
        key,
        JSON.stringify([
          { op: "edit", id: 11, patch: { description: "Queued edit" } },
          { op: "delete", id: 13 },
          {
            op: "add",
            tempId: -1,
            mutationId: "local-fixture",
            payload: {
              date,
              tag: "FOOD",
              direction: "O",
              description: "Local Entry",
              amount: 1,
            },
          },
        ]),
      );
    },
    { key: queueKey, date: firstEntry.date },
  );
  let releaseEdit!: () => void;
  const pendingEdit = new Promise<void>((resolve) => {
    releaseEdit = resolve;
  });
  const requests = await interceptGas(page, async ({ action, route }) => {
    if (action === "getEntries") {
      await route.fulfill({
        json: { entries: [firstEntry, survivor, deleting] },
      });
    } else if (action === "updateEntry") {
      await pendingEdit;
      await route.fulfill({ status: 503, body: "Fixture stopped replay" });
    } else return;
    return true;
  });

  try {
    await page.goto(entriesUrl);
    await selectMode(page).click();
    const busy = page.getByRole("checkbox", { name: /Queued edit/ });
    const local = page.getByRole("checkbox", { name: /Local Entry/ });
    await page.getByRole("button", { name: "Select all" }).click();
    await expect(busy).toBeChecked();
    await expect(local).not.toBeChecked();
    await expect(local).toBeDisabled();
    await expect(page.getByText(deleting.description, { exact: true })).toBeHidden();
    await expect(page.getByText("2 selected", { exact: true })).toBeVisible();

    await deleteAction(page).click();
    const dialog = page.getByRole("alertdialog", { name: "Delete entries" });
    await expect(dialog).toContainText("Delete 2 entries?");
    await page.evaluate(() => window.dispatchEvent(new Event("online")));
    await expect.poll(() => requests.filter(({ action }) => action === "updateEntry")).toHaveLength(1);
    await expect(dialog.getByRole("button", { name: "Delete", exact: true })).toBeDisabled();
    expect(requests.filter(({ action }) => action === "deleteEntry")).toHaveLength(0);
    await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(busy).toBeDisabled();
    await expect(busy).not.toBeChecked();
    await expect(page.getByText("1 selected", { exact: true })).toBeVisible();
    await page.keyboard.press("ControlOrMeta+a");
    await expect(page.getByRole("checkbox", { checked: true })).toHaveCount(1);
    await deleteAction(page).click();
    await expect(page.getByRole("alertdialog", { name: "Delete entries" })).toContainText("Delete 1 entry?");
  } finally {
    releaseEdit();
  }
});

test("bulk Delete retries a refused admission and closes after one durable write", async ({ page }) => {
  const sibling = {
    ...firstEntry,
    id: 12,
    row: 3,
    description: "Second selected Entry",
  };
  let entries = [firstEntry, sibling];
  let releaseDeletes!: () => void;
  const pendingDeletes = new Promise<void>((resolve) => {
    releaseDeletes = resolve;
  });
  const queueKey = `next_ms_queue:v2:${JSON.stringify(FIXTURE_GAS_URL)}`;
  await seedConnection(page);
  const requests = await interceptGas(page, async ({ action, body, route }) => {
    if (action === "getEntries") {
      await route.fulfill({ json: { entries } });
    } else if (action === "deleteEntry") {
      await pendingDeletes;
      entries = entries.filter(({ id }) => id !== body?.id);
      await route.fulfill({ json: { ok: true } });
    } else return;
    return true;
  });

  try {
    await page.goto(entriesUrl);
    await selectMode(page).click();
    await page.getByRole("button", { name: "Select all" }).click();
    await deleteAction(page).click();
    const dialog = page.getByRole("alertdialog", { name: "Delete entries" });
    await expect(dialog).toContainText("Delete 2 entries?");
    await page.evaluate((key) => {
      const writes: unknown[] = [];
      Reflect.set(window, "bulkQueueWrites", writes);
      Reflect.set(window, "refuseBulkWrite", true);
      const setItem = Storage.prototype.setItem;
      Storage.prototype.setItem = function (storageKey, value) {
        if (storageKey === key && Reflect.get(window, "refuseBulkWrite")) {
          throw new DOMException("Storage full", "QuotaExceededError");
        }
        setItem.call(this, storageKey, value);
        if (storageKey === key) writes.push(JSON.parse(value));
      };
    }, queueKey);
    const confirm = dialog.getByRole("button", { name: "Delete", exact: true });
    await confirm.click();
    await expect(dialog.getByRole("alert")).toContainText(
      "Couldn't write pending saves on this device",
    );
    await expect(dialog).toContainText("Delete 2 entries?");
    expect(requests.filter(({ action }) => action === "deleteEntry")).toHaveLength(0);

    await page.evaluate(() => Reflect.set(window, "refuseBulkWrite", false));
    await confirm.evaluate((button) => {
      (button as HTMLButtonElement).click();
      (button as HTMLButtonElement).click();
    });
    await expect(dialog).toBeHidden();
    await expect(selectMode(page)).toBeVisible();
    expect(await page.evaluate(() => Reflect.get(window, "bulkQueueWrites"))).toEqual([
      [
        { op: "delete", id: firstEntry.id },
        { op: "delete", id: sibling.id },
      ],
    ]);
    await expect
      .poll(() =>
        requests
          .filter(({ action }) => action === "deleteEntry")
          .map(({ body }) => body?.id)
          .sort(),
      )
      .toEqual([firstEntry.id, sibling.id]);
  } finally {
    releaseDeletes();
  }
  await expect
    .poll(() => page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? "[]"), queueKey))
    .toEqual([]);
  await expect(page.getByRole("alertdialog", { name: "Delete entries" })).toHaveCount(0);
});
