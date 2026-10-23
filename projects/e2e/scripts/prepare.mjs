/**
 * Gets the test stack ready before Playwright starts its servers:
 *   1. the satsy_e2e database exists and is migrated
 *   2. the API is built (dist/), since the tests run the compiled processes
 *
 * E2E_SKIP_BUILD=1 skips step 2 when dist/ is known to be fresh.
 */
import { spawnSync } from "node:child_process"
import pg from "pg"
import { API_DIR, DATABASE_URL, apiProcessEnv } from "../support/env.ts"

const step = (text) => console.log(`\x1b[36m[e2e]\x1b[0m ${text}`)

function run(command, args, cwd, env = {}) {
  const result = spawnSync(command, args, {
    cwd,
    stdio: "inherit",
    env: { ...process.env, ...env },
  })
  if (result.status !== 0) {
    console.error(`[e2e] failed: ${command} ${args.join(" ")}`)
    process.exit(result.status ?? 1)
  }
}

const target = new URL(DATABASE_URL)
const dbName = target.pathname.slice(1)
if (!/^[a-z0-9_]+$/.test(dbName) || !dbName.includes("e2e")) {
  // A guard against pointing the suite at a real database: tests delete rows.
  console.error(`[e2e] refusing database "${dbName}": its name must contain "e2e"`)
  process.exit(1)
}

const admin = new URL(DATABASE_URL)
admin.pathname = "/postgres"
const client = new pg.Client({ connectionString: admin.toString() })
try {
  await client.connect()
} catch (error) {
  console.error(`[e2e] cannot reach PostgreSQL at ${admin.host}. Run: docker compose up -d (repo root)`)
  console.error(String(error))
  process.exit(1)
}
const exists = await client.query("select 1 from pg_database where datname = $1", [dbName])
if (exists.rowCount === 0) {
  step(`creating database ${dbName}`)
  await client.query(`create database ${dbName}`)
}
await client.end()

step("running migrations")
run("npm", ["run", "--silent", "db:migrate"], API_DIR, { DATABASE_URL })

if (process.env.E2E_SKIP_BUILD !== "1") {
  step("building the API")
  run("npx", ["nest", "build"], API_DIR, apiProcessEnv)
}

step("stack ready")
