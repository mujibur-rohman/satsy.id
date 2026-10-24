import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { parse } from "yaml"
import { z } from "zod"
import { E2E_ROOT } from "../../support/env.ts"

const groupSchema = z.object({
  name: z.string().min(1),
  rep: z.string().regex(/^RSP-[A-Z]+-\d{3}$/),
  telegram: z.boolean().optional(),
  covers: z.array(z.string().regex(/^RSP-[A-Z]+-\d{3}$/))
})
export type CoreGroup = z.infer<typeof groupSchema>

export function loadCoreGroups(
  file = resolve(E2E_ROOT, "chat/core.yaml")
): CoreGroup[] {
  return z
    .object({ groups: z.array(groupSchema).min(1) })
    .parse(parse(readFileSync(file, "utf8"))).groups
}

const deferredTags = ["target", "later", "manual"]

/**
 * Every runnable catalog case must belong to exactly one group, and every rep
 * must itself be runnable; otherwise a fix could silently go untested.
 */
export function validateCoreGroups(
  groups: CoreGroup[],
  scenarios: { id: string; tags: string[] }[]
): void {
  const byId = new Map(scenarios.map((s) => [s.id, s]))
  const seen = new Map<string, string>()
  const problems: string[] = []
  for (const group of groups) {
    for (const id of [group.rep, ...group.covers]) {
      if (!byId.has(id)) problems.push(`${group.name}: ${id} tidak ada di katalog`)
      const other = seen.get(id)
      if (other) problems.push(`${id} ada di dua grup: ${other} dan ${group.name}`)
      seen.set(id, group.name)
    }
    const rep = byId.get(group.rep)
    if (rep?.tags.some((t) => deferredTags.includes(t)))
      problems.push(`${group.name}: rep ${group.rep} ditunda (${rep.tags.join(",")})`)
  }
  for (const s of scenarios) {
    if (s.tags.some((t) => deferredTags.includes(t))) continue
    if (!seen.has(s.id)) problems.push(`${s.id} belum masuk grup core`)
  }
  if (problems.length)
    throw new Error(`core.yaml tidak valid:\n- ${problems.join("\n- ")}`)
}
