import { loadScenarios, validateCatalog } from "../chat/support/scenario.ts"
const scenarios = loadScenarios()
console.log(
  JSON.stringify(
    {
      ...validateCatalog(scenarios),
      runnable: scenarios.filter((s) => !s.reason).length,
      skipped: scenarios.filter((s) => s.reason).map(({ id, reason }) => ({ id, reason }))
    },
    null,
    2
  )
)
