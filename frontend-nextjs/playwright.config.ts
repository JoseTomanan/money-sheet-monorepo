import { defineConfig } from "@playwright/test";
const port = Number(process.env.NEXT_TEST_PORT || 3112);
export default defineConfig({
  testDir: "./e2e",
  use: { baseURL: `http://127.0.0.1:${port}`, browserName: "chromium" },
  webServer: {
    command: "node tests/static-server.mjs",
    url: `http://127.0.0.1:${port}`,
    reuseExistingServer: false,
  },
  reporter: "list",
});
