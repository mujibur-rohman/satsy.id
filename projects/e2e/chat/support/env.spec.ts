import { test, expect } from "@playwright/test"
import { spawnSync } from "node:child_process"
import { E2E_ROOT } from "../../support/env.ts"

function check(overrides: Record<string, string>) {
  const result = spawnSync(
    process.execPath,
    [
      "--input-type=module",
      "-e",
      'import { assertChatEnvironment } from "./chat/support/env.ts"; assertChatEnvironment()'
    ],
    {
      cwd: E2E_ROOT,
      env: {
        ...process.env,
        E2E_CHAT_REAL_AI: "1",
        E2E_DATABASE_URL: "postgresql://localhost/satsy_e2e",
        E2E_REDIS_URL: "redis://localhost/9",
        AGENT_AI_PROVIDER: "openai",
        OPENAI_API_KEY: "test-key",
        OPENAI_BASE_URL: "https://api.openai.com/v1",
        ...overrides
      },
      encoding: "utf8"
    }
  )
  return { code: result.status, error: result.stderr }
}

test("paid AI requires the literal opt-in before starting processes", () => {
  for (const flag of ["", "true", "0"])
    expect(check({ E2E_CHAT_REAL_AI: flag })).toMatchObject({
      code: 1,
      error: expect.stringContaining("E2E_CHAT_REAL_AI=1")
    })
})

test("chat refuses all databases other than satsy_e2e", () => {
  for (const name of ["satsy", "another_e2e", "satsy_e2e_backup"])
    expect(check({ E2E_DATABASE_URL: `postgresql://localhost/${name}` })).toMatchObject({
      code: 1,
      error: expect.stringContaining("other than satsy_e2e")
    })
})

test("chat refuses shared Redis and fake OpenAI endpoints", () => {
  expect(check({ E2E_REDIS_URL: "redis://localhost/0" })).toMatchObject({
    code: 1,
    error: expect.stringContaining("Redis index 9")
  })
  expect(check({ OPENAI_BASE_URL: "http://localhost:3999/openai/v1" })).toMatchObject({
    code: 1,
    error: expect.stringContaining("real OPENAI_BASE_URL")
  })
})

test("provider credentials fail fast without exposing secrets", () => {
  expect(check({ OPENAI_API_KEY: "" })).toMatchObject({
    code: 1,
    error: expect.stringContaining("requires OPENAI_API_KEY")
  })
  expect(check({ AGENT_AI_PROVIDER: "kie", KIE_API_KEY: "" })).toMatchObject({
    code: 1,
    error: expect.stringContaining("requires KIE_API_KEY")
  })
  expect(check({ AGENT_AI_PROVIDER: "unknown" })).toMatchObject({
    code: 1,
    error: expect.stringContaining("Unsupported AI provider")
  })
  expect(
    check({ AGENT_AI_PROVIDER: "kie", KIE_API_KEY: "test-kie", OPENAI_API_KEY: "" })
  ).toMatchObject({ code: 1, error: expect.stringContaining("also requires OPENAI_API_KEY") })
})

test("valid isolated environment passes without connecting to anything", () => {
  expect(check({})).toEqual({ code: 0, error: "" })
  expect(check({ AGENT_AI_PROVIDER: "kie", KIE_API_KEY: "test-kie" })).toEqual({
    code: 0,
    error: ""
  })
})
