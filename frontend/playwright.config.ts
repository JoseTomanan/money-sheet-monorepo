import { defineConfig } from "@playwright/test";
const port = Number(process.env.NEXT_TEST_PORT || 3112);
const basePath = process.env.NEXT_PUBLIC_PAGES_BASE_PATH || "";
const origin = `http://127.0.0.1:${port}`;
export default defineConfig({
  testDir: "./e2e",
  use: { baseURL: origin, browserName: "chromium", trace: "retain-on-failure" },
  webServer: {
    command: "node tests/static-server.mjs",
    url: `${origin}${basePath}/`,
    reuseExistingServer: false,
  },
  reporter: "list",
});
