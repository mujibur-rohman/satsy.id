import { defineConfig } from "@playwright/test"
import { API_DIR, E2E_ROOT, URLS, fakeServicesEnv } from "./support/env.ts"
import { assertChatEnvironment, CHAT_PORTS, chatEnv, GROUP_MODE } from "./chat/support/env.ts"

assertChatEnvironment()
// Group runs keep their own report so they never overwrite the private one.
const reports = GROUP_MODE ? "reports/chat-group" : "reports/chat"
const workers = Number(process.env.E2E_CHAT_WORKERS ?? 2)
if (!Number.isInteger(workers) || workers < 1)
  throw new Error("E2E_CHAT_WORKERS must be a positive integer")
const logged = (name: string, entry: string, ready?: string, port?: number) => ({
  name,
  command: `node "${E2E_ROOT}/support/logged.mjs" chat-${name} ${ready ? `--ready="${ready}" --health=${port}` : ""} -- node --env-file-if-exists=.env dist/${entry}.js`,
  cwd: API_DIR,
  url: ready ? `http://localhost:${port}` : `${URLS.api}/health/live`,
  // A running web stack has fake AI and an unconfigured Telegram client.
  reuseExistingServer: false,
  timeout: 90_000,
  env: chatEnv
})

export default defineConfig({
  testDir: "./chat",
  testMatch: "chat.spec.ts",
  outputDir: `./${reports}/artifacts`,
  fullyParallel: true,
  workers,
  retries: 0,
  timeout: 180_000,
  reporter: [["list"], ["json", { outputFile: `${reports}/results.json` }]],
  webServer: [
    {
      name: "chat-fakes",
      command: `node support/logged.mjs chat-fakes -- node support/fake-services.mjs`,
      cwd: E2E_ROOT,
      url: `${URLS.mail}/health`,
      reuseExistingServer: false,
      env: fakeServicesEnv
    },
    logged("api", "main"),
    logged("gateway", "gateway", "Channel gateway started", CHAT_PORTS.gateway + 10),
    logged("agent", "agent-worker", "Conversation worker started", CHAT_PORTS.agent),
    logged("ingest", "ingest-worker", "Ingest worker started", CHAT_PORTS.ingest)
  ]
})
