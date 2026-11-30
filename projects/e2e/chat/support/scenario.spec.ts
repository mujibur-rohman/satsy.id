import { test, expect } from "@playwright/test"
import { loadScenarios, validateCatalog, scenarioSchema } from "./scenario.ts"

const scenarios = loadScenarios()
test("every catalogue ID occurs once across eleven YAML sections", () =>
  expect(validateCatalog(scenarios)).toEqual({ cases: 187, files: 11 }))
test("unknown fields, rules, sources and turn shapes fail clearly", () => {
  const sample = scenarios[0]
  for (const bad of [
    { ...sample, typo: true },
    { ...sample, source: "template" },
    { ...sample, turns: [{ user: "hi", burst: ["a", "b"] }] },
    { ...sample, turns: [{ user: "hi", expect: { reply: { rules: ["F-99"] } } }] },
    {
      ...sample,
      turns: [{ user: "hi", expect: { db: { items: { match: { due_att: "besok 09:00" } } } } }]
    },
    { ...sample, tags: ["later"], reason: undefined }
  ])
    expect(scenarioSchema.safeParse(bad).success).toBe(false)
})
test("catalogue validation reports missing, duplicate and unknown IDs", () => {
  expect(() => validateCatalog(scenarios.slice(1))).toThrow(/Missing: RSP-REM-001/)
  expect(() => validateCatalog([...scenarios, scenarios[0]])).toThrow(/Duplicate: RSP-REM-001/)
  expect(() => validateCatalog([...scenarios, { ...scenarios[0], id: "RSP-XXX-999" }])).toThrow(
    /Unknown: RSP-XXX-999/
  )
})
test("all skipped cases state a reason and smoke covers all features", () => {
  expect(
    scenarios
      .filter((s) => s.reason)
      .every((s) => s.tags.some((t) => ["target", "later", "manual"].includes(t)))
  ).toBe(true)
  expect(
    new Set(scenarios.filter((s) => s.tags.includes("smoke")).map((s) => s.id.split("-")[1])).size
  ).toBeGreaterThanOrEqual(9)
  expect(scenarios.find((s) => s.id === "RSP-GEN-009")?.tags).not.toContain("later")
})

test("target-only rules never leak into ordinary cards", () => {
  for (const s of scenarios.filter((s) => !s.tags.includes("target")))
    for (const variant of s.variants ?? [{ turns: s.turns }])
      for (const turn of variant.turns)
        expect(turn.expect.reply?.rules ?? [], s.id).not.toContain("F-14")
})
