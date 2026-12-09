import type { Page, Route } from "@playwright/test";

export const FIXTURE_GAS_URL = "https://fixture.invalid/exec";
export const FIXTURE_SECRET = "fixture-secret";
export type GasRequest = {
  action: string;
  body: Record<string, unknown> | null;
  route: Route;
};

/** Intercept every request at the synthetic GAS origin. Override selected actions per test. */
export async function interceptGas(
  page: Page,
  override?: (request: GasRequest) => Promise<boolean | void>,
  url = FIXTURE_GAS_URL,
) {
  const requests: GasRequest[] = [];
  await page.route(`${url}**`, async (route) => {
    const req = route.request();
    const body =
      req.method() === "POST"
        ? (req.postDataJSON() as Record<string, unknown>)
        : null;
    const action = String(
      body?.action ?? new URL(req.url()).searchParams.get("action") ?? "",
    );
    const call = { action, body, route };
    requests.push(call);
    if (await override?.(call)) return;
    const data: Record<string, unknown> = {
      validate: { ok: true },
      getEntries: { entries: [] },
      getMaster: { master: { onHand: 0, budgets: {} } },
      getCategories: { categories: {} },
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
  return requests;
}

/** Seed before navigation, using either the isolated default or the Svelte fixture keys. */
export async function seedConnection(page: Page, compatible = false) {
  await page.addInitScript(
    ({ url, secret, compatible }) => {
      localStorage.setItem(
        `${compatible ? "" : "next_"}ms_connection`,
        JSON.stringify({ gasUrl: url, apiSecret: secret }),
      );
    },
    { url: FIXTURE_GAS_URL, secret: FIXTURE_SECRET, compatible },
  );
}
