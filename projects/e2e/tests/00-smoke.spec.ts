import { test, expect } from "../support/fixtures.ts"

/**
 * Every page opens without crashing. Not a test case from the catalogue, but
 * the cheapest way to catch a broken build before the detailed suites run.
 */
const PUBLIC = ["/", "/tentang-kami", "/kebijakan-privasi", "/syarat-ketentuan"]
const PRIVATE = [
  "/dashboard",
  "/pengingat",
  "/tugas",
  "/catatan",
  "/acara",
  "/keuangan",
  "/file",
  "/file/sampah",
  "/pencarian",
  "/pengaturan/akun",
  "/pengaturan/preferensi",
  "/pengaturan/koneksi",
  "/pengaturan/energy",
  "/data-privasi",
  "/langganan",
  "/riwayat",
]

function watchErrors(page: import("@playwright/test").Page) {
  const errors: string[] = []
  page.on("pageerror", (error) => errors.push(error.message))
  page.on("response", (response) => {
    if (response.status() >= 500) errors.push(`${response.status()} ${response.url()}`)
  })
  return errors
}

test.describe("smoke @smoke", () => {
  for (const path of PUBLIC) {
    test(`public ${path} opens`, async ({ page }) => {
      const errors = watchErrors(page)
      const response = await page.goto(path)
      expect(response?.status()).toBeLessThan(400)
      await expect(page.locator("body")).not.toContainText("Application error")
      expect(errors).toEqual([])
    })
  }

  test("/pdf-tools stays hidden while the page is switched off", async ({ page, user }) => {
    // app/(app)/pdf-tools/page.tsx calls notFound() since 882d62b. When the
    // page comes back, move it into PRIVATE and enable tests/09-pdf-tools.
    const response = await page.goto("/pdf-tools")
    expect(response?.status()).toBe(404)
  })

  for (const path of PRIVATE) {
    test(`private ${path} opens for a signed-in user`, async ({ page, user }) => {
      const errors = watchErrors(page)
      const response = await page.goto(path)
      expect(response?.status()).toBeLessThan(400)
      await expect(page).toHaveURL(new RegExp(path.replace(/\//g, "\\/")))
      await expect(page.locator("body")).not.toContainText("Application error")
      await expect(page.getByText(user.displayName).first()).toBeVisible()
      expect(errors).toEqual([])
    })
  }
})
