import assert from "node:assert/strict"
import { readdirSync, readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"

import {
  formatDate,
  formatNumber,
  htmlLanguage,
  preferredLocale,
  supportedLocale,
  translate,
} from "../lib/i18n.ts"

assert.equal(supportedLocale("en-US"), "en-US")
assert.equal(supportedLocale("en-GB,en;q=0.9"), "en-US")
assert.equal(supportedLocale("id-ID"), "id-ID")
assert.equal(supportedLocale("fr-FR"), "id-ID")
assert.equal(supportedLocale(undefined), "id-ID")
assert.equal(preferredLocale("en-US", "id-ID,id;q=0.9"), "en-US")
assert.equal(preferredLocale("id-ID", "en-US,en;q=0.9"), "id-ID")
assert.equal(preferredLocale("invalid", "en-GB,en;q=0.9"), "en-US")
assert.equal(preferredLocale(undefined, "fr-FR,fr;q=0.9"), "id-ID")

assert.equal(htmlLanguage("en-US"), "en")
assert.equal(htmlLanguage("id-ID"), "id")
assert.equal(translate("en-US", "Simpan", "Save"), "Save")
assert.equal(translate("id-ID", "Simpan", "Save"), "Simpan")

assert.equal(
  formatDate("2026-09-07T02:00:00Z", "en-US", {
    timeZone: "Asia/Jakarta",
    month: "long",
    day: "numeric",
  }),
  "September 7"
)
assert.equal(formatNumber(1234.5, "en-US"), "1,234.5")
assert.equal(formatNumber(1234.5, "id-ID"), "1.234,5")

const appRoot = fileURLToPath(new URL("..", import.meta.url))
const source = (relativePath) =>
  readFileSync(
    new URL(relativePath, `${new URL("..", import.meta.url)}`),
    "utf8"
  )

const localizedRoutes = {
  "app/(app)/acara/page.tsx": ["Acara", "Events"],
  "app/(app)/catatan/page.tsx": ["Catatan", "Notes"],
  "app/(app)/dashboard/page.tsx": ["Hari Ini", "Today"],
  "app/(app)/data-privasi/page.tsx": ["Data & Privasi", "Data & Privacy"],
  "app/(app)/file/page.tsx": ["File", "Files"],
  "app/(app)/keuangan/page.tsx": ["Keuangan", "Finance"],
  "app/(app)/langganan/page.tsx": ["Langganan", "Subscription"],
  "app/(app)/pdf-tools/page.tsx": ["PDF Tools", "PDF Tools"],
  "app/(app)/pencarian/page.tsx": ["Pencarian", "Search"],
  "app/(app)/riwayat/page.tsx": ["Riwayat", "History"],
  "app/(app)/pengaturan/page.tsx": null,
  "app/(app)/pengingat/page.tsx": ["Pengingat", "Reminders"],
  "app/(app)/tugas/page.tsx": ["Manajemen Tugas", "Tasks"],
}

const discoveredRoutes = readdirSync(
  fileURLToPath(new URL("../app/(app)", import.meta.url)),
  { withFileTypes: true }
)
  .filter((entry) => entry.isDirectory())
  .map((entry) => `app/(app)/${entry.name}/page.tsx`)
  .sort()

assert.deepEqual(discoveredRoutes, Object.keys(localizedRoutes).sort())

for (const [relativePath, titles] of Object.entries(localizedRoutes)) {
  const page = source(relativePath)
  if (titles === null) {
    assert.match(page, /redirect\(ROUTES\.settings\)/)
    continue
  }
  assert.match(page, /localizedAccountMetadata/)
  assert.doesNotMatch(page, /export const metadata\b/)
  for (const title of titles) assert.ok(page.includes(JSON.stringify(title)))
}

const rootLayout = source("app/layout.tsx")
assert.match(rootLayout, /generateMetadata/)
assert.match(rootLayout, /requestLocale/)
assert.match(rootLayout, /lang=\{htmlLanguage\(locale\)\}/)

const signIn = source("components/landing/sign-in-cta.tsx")
assert.match(signIn, /googleSignInUrl\(undefined, locale\)/)

const localeSwitcher = source("components/public-language-switcher.tsx")
assert.match(localeSwitcher, /mutateAsync\(\{ locale: next \}\)/)
assert.match(localeSwitcher, /savePublicLocale\(next\)/)

const onboarding = source("app/onboarding/page.tsx")
assert.match(onboarding, /localizedAccountMetadata/)
assert.match(onboarding, /AccountLocaleProvider initialLocale=\{user\.locale\}/)

assert.ok(appRoot.endsWith("projects/app/"))

console.log("i18n tests passed")
