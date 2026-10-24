import { test, expect } from "@playwright/test"
import { loadCoreGroups, validateCoreGroups } from "./core.ts"
import { loadScenarios } from "./scenario.ts"

test("core.yaml covers every runnable catalog case exactly once", () => {
  expect(() => validateCoreGroups(loadCoreGroups(), loadScenarios())).not.toThrow()
})

test("validation catches a missing case and a duplicate", () => {
  const scenarios = [
    { id: "RSP-REM-001", tags: [] },
    { id: "RSP-REM-002", tags: [] },
    { id: "RSP-REM-003", tags: ["target"] }
  ]
  expect(() =>
    validateCoreGroups([{ name: "a", rep: "RSP-REM-001", covers: [] }], scenarios)
  ).toThrow(/RSP-REM-002 belum masuk/)
  expect(() =>
    validateCoreGroups(
      [
        { name: "a", rep: "RSP-REM-001", covers: ["RSP-REM-002"] },
        { name: "b", rep: "RSP-REM-002", covers: [] }
      ],
      scenarios
    )
  ).toThrow(/dua grup/)
})
