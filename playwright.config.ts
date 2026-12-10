import { defineConfig } from "@playwright/test";

const baseURL = process.env.EXITBOX_BASE_URL ?? "http://127.0.0.1:3000";
export default defineConfig({
  testDir: "e2e",
  workers: 1,
  use: {
    baseURL,
    browserName: "chromium",
    actionTimeout: 10000,
    channel: process.env.EXITBOX_BROWSER_CHANNEL,
    screenshot: "only-on-failure",
    trace: "retain-on-failure"
  },
  webServer: process.env.EXITBOX_BASE_URL ? undefined : {
    command: "npm run dev -- --hostname 127.0.0.1",
    url: baseURL,
    timeout: 120000,
    reuseExistingServer: true,
    env: { AI_ENABLED: "false", EXITBOX_DEMO: "true" }
  }
});
