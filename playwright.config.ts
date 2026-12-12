import { defineConfig, devices } from "@playwright/test";

const PORT = 4329;
// CI installs Playwright's Chromium; locally the installed Chrome is enough.
const channel = process.env.CI ? undefined : "chrome";

export default defineConfig({
  testDir: "tests/e2e",
  forbidOnly: Boolean(process.env.CI),
  use: { baseURL: `http://localhost:${PORT}`, channel },
  webServer: { command: `pnpm preview --port ${PORT}`, url: `http://localhost:${PORT}`, reuseExistingServer: !process.env.CI },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], channel } },
    { name: "mobile", use: { ...devices["Pixel 7"], channel } },
  ],
});
