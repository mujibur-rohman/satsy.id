import { readFileSync, readdirSync } from "node:fs"
import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..")
export const ID_PATTERN = /\b([A-Z]{1,5}-\d{3})\b/g

/**
 * The web sheets of the spreadsheet, plus cases that live only here
 * (catalog/extra-cases.json: one per transactional email).
 */
export const catalog = () => [
  ...JSON.parse(readFileSync(resolve(ROOT, "catalog/web-cases.json"), "utf8")),
  ...JSON.parse(readFileSync(resolve(ROOT, "catalog/extra-cases.json"), "utf8")),
]

/** Catalogue ids mentioned in each spec file's source. */
export function idsInSpecs() {
  const found = new Map()
  for (const file of readdirSync(resolve(ROOT, "tests"))) {
    if (!file.endsWith(".spec.ts")) continue
    const source = readFileSync(resolve(ROOT, "tests", file), "utf8")
    for (const [, id] of source.matchAll(ID_PATTERN)) {
      if (!found.has(id)) found.set(id, file)
    }
  }
  return found
}
