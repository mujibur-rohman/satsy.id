import { defineConfig, devices } from "@playwright/test"
import {
  API_DIR,
  APP_DIR,
  E2E_ROOT,
  PORTS,
  URLS,
  apiProcessEnv,
  fakeServicesEnv,
  webProcessEnv,
} from "./support/env.ts"

/**
 * `npm test` runs scripts/prepare.mjs first, then this. Playwright starts the
 * fakes (email, Tripay, S3, OpenAI), the API, the scheduler (it sends the
 * mail) and the web app,
 * and reuses any that are already up — so a second run in the same terminal
 * session starts in seconds.
 */
/**
 * The Chrome already installed on the machine, so no browser download is
 * needed. E2E_BROWSER_CHANNEL=chromium uses Playwright's own build instead
 * (after `npx playwright install chromium`).
 */
const channel = process.env.E2E_BROWSER_CHANNEL ?? "chrome"
const browser = channel === "chromium" ? {} : { channel }

const nodeApi = (entry: string) =>
  `node --env-file-if-exists=.env dist/${entry}.js`

/** Output goes to reports/logs/<name>.log, not the test reporter. */
const logged = (name: string, command: string, opts = "") =>
  `node ${E2E_ROOT}/support/logged.mjs ${name} ${opts} -- ${command}`

export default defineConfig({
  testDir: "./tests",
  globalSetup: "./support/global-setup.ts",
  outputDir: "./reports/artifacts",
  // Tests share one database, but every test makes its own user, so they can
  // run side by side. Two workers keep `next dev` from choking on compiles.
  fullyParallel: true,
  workers: Number(process.env.E2E_WORKERS ?? 2),
  // One retry: a test that passes on the second go is reported as "flaky"
  // (load, timing), while a real bug fails both times and stays "failed".
  retries: Number(process.env.E2E_RETRIES ?? 1),
  timeout: 90_000,
  expect: { timeout: 10_000 },
  reporter: [
    ["list"],
    ["html", { outputFolder: "reports/html", open: "never" }],
    ["json", { outputFile: "reports/results.json" }],
  ],
  use: {
    baseURL: URLS.web,
    locale: "id-ID",
    timezoneId: "Asia/Jakarta",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    // Video needs ffmpeg (`npx playwright install ffmpeg`), so it is opt-in.
    video: process.env.E2E_VIDEO ? "retain-on-failure" : "off",
    // The first visit to a page compiles it under `next dev`.
    navigationTimeout: 45_000,
    actionTimeout: 15_000,
  },
  // Viewport sizes (phone, tablet, desktop) are exercised inside X-002.
  projects: [{ name: "desktop", use: { ...devices["Desktop Chrome"], ...browser } }],
  webServer: [
    {
      name: "fakes",
      command: "node support/fake-services.mjs",
      cwd: E2E_ROOT,
      url: `${URLS.mail}/health`,
      reuseExistingServer: true,
      env: fakeServicesEnv,
    },
    {
      name: "api",
      command: logged("api", nodeApi("main")),
      cwd: API_DIR,
      url: `${URLS.api}/health/live`,
      reuseExistingServer: true,
      timeout: 90_000,
      env: apiProcessEnv,
    },
    {
      // It sends the mail and runs the sweeps. No HTTP port of its own, so
      // the wrapper answers on one once the startup line is logged.
      name: "scheduler",
      command: logged("scheduler", nodeApi("scheduler"), `--ready="scheduler started" --health=${PORTS.scheduler}`),
      cwd: API_DIR,
      url: `http://localhost:${PORTS.scheduler}`,
      reuseExistingServer: true,
      timeout: 90_000,
      env: apiProcessEnv,
    },
    {
      name: "web",
      command: logged("web", `npx next dev -p ${PORTS.web}`),
      cwd: APP_DIR,
      url: URLS.web,
      reuseExistingServer: true,
      timeout: 180_000,
      env: webProcessEnv,
    },
  ],
})
