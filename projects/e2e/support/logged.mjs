/**
 * Runs a server for the test stack with its output going to
 * reports/logs/<name>.log instead of the test reporter. With --ready and
 * --health, it also answers on a port once the ready line is logged, so a
 * process with no HTTP port of its own (the scheduler) can be waited on.
 *
 *   node support/logged.mjs <name> [--ready=<regex> --health=<port>] -- <cmd> [args...]
 */
import { spawn } from "node:child_process"
import { createWriteStream, mkdirSync } from "node:fs"
import { createServer } from "node:http"
import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const argv = process.argv.slice(2)
const split = argv.indexOf("--")
const [name, ...opts] = argv.slice(0, split)
const [cmd, ...args] = argv.slice(split + 1)
const opt = (key) => opts.find((o) => o.startsWith(`--${key}=`))?.slice(key.length + 3)

const logDir = resolve(dirname(fileURLToPath(import.meta.url)), "../reports/logs")
mkdirSync(logDir, { recursive: true })
const log = createWriteStream(resolve(logDir, `${name}.log`), { flags: "w" })

const ready = opt("ready") ? new RegExp(opt("ready"), "i") : null
const healthPort = opt("health") ? Number(opt("health")) : null
let healthy = false

// Same process group as this wrapper: when Playwright tears the server down
// it kills the whole group, and the real process must go with it.
const child = spawn(cmd, args, { stdio: ["ignore", "pipe", "pipe"] })
const strip = (s) => s.replace(/\x1b\[[0-9;]*m/g, "")
for (const stream of [child.stdout, child.stderr]) {
  stream.on("data", (chunk) => {
    const text = strip(String(chunk))
    log.write(text)
    if (ready && !healthy && ready.test(text)) healthy = true
    // Crashes still reach the reporter.
    if (/\b(ERROR|Error:|FATAL)\b/.test(text) && stream === child.stderr) process.stderr.write(`[${name}] ${text}`)
  })
}
if (healthPort) {
  createServer((_, res) => {
    res.writeHead(healthy ? 200 : 503)
    res.end(healthy ? "ok" : "starting")
  }).listen(healthPort)
}
child.on("exit", (code) => {
  log.write(`\n[exited ${code}]\n`)
  process.exit(code ?? 1)
})
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) {
  process.on(signal, () => {
    try {
      child.kill("SIGTERM")
    } catch {}
    setTimeout(() => {
      try {
        child.kill("SIGKILL")
      } catch {}
      process.exit(0)
    }, 1500).unref()
  })
}
// If the wrapper goes away for any other reason, do not leave the server behind.
process.on("exit", () => {
  try {
    child.kill("SIGKILL")
  } catch {}
})
