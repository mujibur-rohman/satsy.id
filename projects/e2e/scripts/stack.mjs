/**
 * Starts the test stack and leaves it running: fakes, API, scheduler, web.
 * `playwright test` reuses whatever is already up, so with this open in one
 * terminal, test runs in another skip the startup wait. Handy for poking at
 * the test app by hand too: http://localhost:3010, inbox at :3999.
 *
 *   npm run stack
 */
import { spawn } from "node:child_process"
import {
  API_DIR,
  APP_DIR,
  E2E_ROOT,
  PORTS,
  URLS,
  apiProcessEnv,
  fakeServicesEnv,
  webProcessEnv,
} from "../support/env.ts"

const nodeApi = (entry) => ["node", ["--env-file-if-exists=.env", `dist/${entry}.js`]]
const PROCS = [
  ["fakes", 90, ["node", ["support/fake-services.mjs"]], E2E_ROOT, fakeServicesEnv],
  ["api", 36, nodeApi("main"), API_DIR, apiProcessEnv],
  [
    "scheduler",
    34,
    ["node", [`${E2E_ROOT}/support/logged.mjs`, "scheduler", "--ready=scheduler started", `--health=${PORTS.scheduler}`, "--", ...nodeApi("scheduler").flat()]],
    API_DIR,
    apiProcessEnv,
  ],
  ["web", 32, ["npx", ["next", "dev", "-p", String(PORTS.web)]], APP_DIR, webProcessEnv],
]

const children = []
for (const [name, color, [cmd, args], cwd, env] of PROCS) {
  const child = spawn(cmd, args, { cwd, env: { ...process.env, ...env }, detached: true })
  const tag = `\x1b[${color}m${name.padEnd(9)}\x1b[0m`
  for (const stream of [child.stdout, child.stderr]) {
    let rest = ""
    stream.on("data", (chunk) => {
      const lines = (rest + chunk).split("\n")
      rest = lines.pop() ?? ""
      for (const line of lines) process.stdout.write(`${tag} ${line}\n`)
    })
  }
  child.on("exit", (code) => console.log(`${tag} exited (${code})`))
  children.push(child)
}

console.log(`web ${URLS.web} · api ${URLS.api} · inbox ${URLS.mail}`)

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    for (const child of children) {
      try {
        process.kill(-child.pid, "SIGTERM")
      } catch {}
    }
    setTimeout(() => process.exit(0), 1500).unref()
  })
}
