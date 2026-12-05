import { defineConfig, devices } from "@playwright/test";

const PORT = 1430;

/**
 * End-to-end specs run the real frontend in Chromium against the scripted
 * backend in e2e/app/fakeBackend.ts, so they need no native webview and run
 * in CI.
 */
export default defineConfig({
  testDir: "./e2e",
  timeout: 30_000,
  retries: process.env.CI ? 1 : 0,
  forbidOnly: Boolean(process.env.CI),
  reporter: process.env.CI ? [["github"], ["list"]] : "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "retain-on-failure",
  },
  projects: [
    {
      name: "desktop",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1200, height: 820 } },
    },
    { name: "phone", use: { ...devices["Pixel 7"] } },
  ],
  webServer: {
    command: `pnpm exec vite --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}/e2e/app/index.html`,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});
