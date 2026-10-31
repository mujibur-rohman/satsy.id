import { defineConfig } from "@playwright/test"
import { fileURLToPath } from "node:url"

const root = fileURLToPath(new URL(".", import.meta.url))
const app = fileURLToPath(new URL("../app", import.meta.url))
const apiPort = Number(process.env.MOBILE_UI_API_PORT || 3190)
const port = Number(process.env.MOBILE_UI_WEB_PORT || 3002)
const api = `http://127.0.0.1:${apiPort}/api/v1`

export default defineConfig({
  testDir: "./mobile-ui",
  outputDir: "./reports/mobile-ui/artifacts",
  workers: 1,
  timeout: 60000,
  expect: { timeout: 10000 },
  reporter: "list",
  use: {
    baseURL: `http://localhost:${port}`,
    channel: process.env.E2E_BROWSER_CHANNEL || "chrome",
    locale: "id-ID",
    timezoneId: "Asia/Jakarta",
    screenshot: "only-on-failure",
    trace: "off"
  },
  webServer: [
    {
      command: "node support/mobile-ui-api.mjs",
      cwd: root,
      url: `${api}/health/live`,
      env: { MOBILE_UI_API_PORT: String(apiPort) },
      reuseExistingServer: process.env.MOBILE_UI_REUSE === "1"
    },
    {
      command: `npm run build && npm run start -- --port ${port}`,
      cwd: app,
      url: `http://localhost:${port}/dashboard`,
      env: { NEXT_PUBLIC_API_URL: api, NEXT_DIST_DIR: ".next/mobile-qa" },
      reuseExistingServer: process.env.MOBILE_UI_REUSE === "1",
      timeout: 180000
    }
  ]
})
