import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests", timeout: 120_000, expect: { timeout: 15_000 },
  use: { baseURL: process.env.BAATCHEET_WEB_URL || "http://127.0.0.1:3000", trace: "retain-on-failure" },
  reporter: [["list"], ["html", { open: "never" }]],
  projects: [{ name: "chromium", use: { browserName: "chromium" } }],
  webServer: process.env.BAATCHEET_WEB_URL ? undefined : {
    command: "npm run dev", url: "http://127.0.0.1:3000", reuseExistingServer: !process.env.CI, timeout: 120_000
  }
});
