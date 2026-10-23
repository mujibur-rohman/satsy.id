import { defineConfig } from "@playwright/test"

/** Offline checks; deliberately has neither webServer nor paid-AI guard. */
export default defineConfig({
  testDir: "./chat/support",
  testMatch: "*.spec.ts",
  outputDir: "reports/chat-unit/artifacts",
  reporter: "list",
  workers: 1,
  retries: 0
})
