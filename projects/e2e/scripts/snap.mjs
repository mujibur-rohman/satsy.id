/**
 * Prints what a page looks like to Playwright — roles, names, labels — so a
 * new test can be written against what is really on screen. Needs the stack
 * running (`npm run stack`).
 *
 *   node scripts/snap.mjs /dashboard
 *   node scripts/snap.mjs /onboarding --user=new
 *   node scripts/snap.mjs /langganan --plan=pro --locale=en-US
 *   node scripts/snap.mjs / --user=anon
 *   node scripts/snap.mjs /tugas --click="Tambah tugas"     (clicks, then snaps)
 *
 * --user: onboarded (default) | new | anon      --keep: leave the user behind
 * --step: survey | plan  (last onboarding step done, with --user=new)
 * --as: <user id> to look as an existing user (e.g. one made with --keep)
 * --plan: free | small | pro | max     --width: viewport width (360 for mobile)
 */
import { chromium } from "@playwright/test"
import { createUser, deleteUser } from "../support/db.ts"
import { URLS } from "../support/env.ts"
import { SESSION_COOKIE, mintSessionToken } from "../support/session.ts"

const args = process.argv.slice(2)
const path = args.find((a) => !a.startsWith("--")) ?? "/"
const flag = (name) => args.find((a) => a.startsWith(`--${name}=`))?.split("=").slice(1).join("=")
const clicks = args.filter((a) => a.startsWith("--click=")).map((a) => a.slice(8))
const kind = flag("user") ?? "onboarded"
const width = Number(flag("width") ?? 1280)

const existingId = flag("as")
const user = existingId
  ? { id: existingId, email: "(existing)" }
  : kind === "anon"
    ? null
    : await createUser({
        onboarded: kind !== "new",
        ...(flag("step") ? { onboardingStep: flag("step") } : {}),
        plan: flag("plan") ?? "free",
        locale: flag("locale") ?? "id-ID",
      })

const browser = await chromium.launch({ channel: process.env.E2E_BROWSER_CHANNEL ?? "chrome" })
try {
  const context = await browser.newContext({ locale: flag("locale") ?? "id-ID", viewport: { width, height: 900 } })
  if (user) {
    await context.addCookies([
      { name: SESSION_COOKIE, value: mintSessionToken(user.id), domain: "localhost", path: "/", httpOnly: true, sameSite: "Lax" },
    ])
  }
  const page = await context.newPage()
  await page.goto(URLS.web + path, { waitUntil: "networkidle", timeout: 90_000 })
  for (const name of clicks) {
    await page.getByRole("button", { name }).or(page.getByRole("link", { name })).or(page.getByText(name, { exact: true })).first().click()
    await page.waitForTimeout(500)
    await page.waitForLoadState("networkidle").catch(() => {})
    await page.waitForTimeout(1500)
  }
  console.log(`# ${page.url()}${user ? `  (user ${user.email})` : ""}\n`)
  console.log(await page.locator("body").ariaSnapshot())
} finally {
  await browser.close()
  if (user && !existingId && !args.includes("--keep")) await deleteUser(user.id)
  process.exit(0)
}
