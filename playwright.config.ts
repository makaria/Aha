import { defineConfig, devices } from "@playwright/test";

const rawBase = process.env.BASE_PATH ?? "/";
const normalizedBase = rawBase.endsWith("/") ? rawBase : `${rawBase}/`;
const port = 4173;
const origin = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL: `${origin}${normalizedBase}`,
    trace: "on-first-retry",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: {
    command: `./node_modules/.bin/vp preview --host 127.0.0.1 --port ${port} --strictPort`,
    url: `${origin}${normalizedBase}`,
    reuseExistingServer: !process.env.CI,
  },
});
