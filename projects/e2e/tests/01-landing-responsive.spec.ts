import { test, expect } from "@playwright/test"
import AxeBuilder from "@axe-core/playwright"

// Public-page checks are independent of the database and external OAuth.
test.beforeEach(async ({ page }) => {
  await page.context().addCookies([
    {
      name: "satsy_locale",
      value: "id-ID",
      url: test.info().project.use.baseURL!
    }
  ])
  await page.route("**/api/visits", (route) => route.fulfill({ status: 204 }))
  await page.route("**/api/v1/auth/me", (route) =>
    route.fulfill({ json: null })
  )
})

for (const colorScheme of ["light", "dark"] as const) {
  test(`Landing responsive and accessible in ${colorScheme} mode`, async ({
    page
  }) => {
    const errors: string[] = []
    page.on("pageerror", (error) => errors.push(error.message))
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" })
    await page.goto("/")
    await expect(page.locator("html")).toHaveClass(new RegExp(colorScheme))
    for (const width of [320, 390, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 900 })
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible()
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth
        ),
        `overflow at ${width}px`
      ).toBe(true)
      const heroCta = page.locator(".landing-hero-actions").getByRole("button")
      await expect(heroCta).toBeInViewport()
      const nav = page.getByRole("banner")
      if (width < 768) {
        await expect(
          nav.getByRole("button", { name: "Buka menu" })
        ).toBeVisible()
        await expect(
          nav.getByRole("navigation", { name: "Bagian halaman" })
        ).toBeHidden()
      } else {
        await expect(
          nav.getByRole("navigation", { name: "Bagian halaman" })
        ).toBeVisible()
        await expect(
          nav.getByRole("button", { name: /Aktifkan mode/ })
        ).toBeVisible()
      }
    }
    await page.setViewportSize({ width: 390, height: 844 })
    const image = page.locator(`.landing-chat-${colorScheme}`)
    await expect(image).toBeVisible()
    await expect
      .poll(() =>
        image.evaluate((element) => (element as HTMLImageElement).naturalWidth)
      )
      .toBeGreaterThan(0)
    expect(errors).toEqual([])
    const audit = await new AxeBuilder({ page })
      .include(".landing-page")
      .analyze()
    expect(
      audit.violations.map(({ id, nodes }) => ({
        id,
        targets: nodes.map((node) => node.target)
      }))
    ).toEqual([])
  })
}

test("Feature choices, fixed friendly voice, FAQ, and sign-in work on a phone", async ({
  page
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto("/")
  const nav = page.getByRole("navigation", { name: "Pilih fitur" })
  for (const name of [
    "Keuangan",
    "Acara",
    "Tugas",
    "File & foto",
    "Catatan",
    "Pengingat"
  ]) {
    const choice = nav.getByRole("button", { name, exact: true })
    await choice.click()
    await expect(choice).toHaveAttribute("aria-pressed", "true")
    await expect(page.locator(".landing-whatsapp")).toBeVisible()
    await expect(page.locator(".landing-whatsapp-contact")).toContainText(
      "Satsy"
    )
    await expect(page.locator("#landing-feature-panel")).toHaveAttribute(
      "aria-label",
      name
    )
  }
  await expect(page.getByRole("group", { name: "Pilih persona" })).toHaveCount(0)
  await expect(page.locator(".landing-demo-messages")).toContainText(
    "Kalau mau, aku bisa ingetin lebih awal."
  )
  await page.locator("#faq summary").nth(2).click()
  await expect(page.locator("#faq details").nth(2)).toHaveAttribute("open", "")
  await expect(page.locator("#faq details").nth(2)).toContainText(
    "WhatsApp tersedia mulai paket Small"
  )
  await page
    .getByRole("banner")
    .getByRole("button", { name: "Mulai", exact: true })
    .click()
  const dialog = page.getByRole("dialog", { name: "Mulai bareng Satsy" })
  await expect(dialog).toBeVisible()
  await expect(
    dialog.getByRole("link", { name: "Lanjutkan dengan Google" })
  ).toHaveAttribute("href", /auth\/google\?/)
  await page.keyboard.press("Escape")
  await expect(dialog).not.toBeVisible()
})

test("Theme and language choices persist on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ colorScheme: "light" })
  await page.goto("/")
  await page.getByRole("button", { name: "Buka menu" }).click()
  await page.getByRole("button", { name: "Aktifkan mode gelap" }).click()
  await expect(page.locator("html")).toHaveClass(/dark/)
  await page
    .getByRole("group", { name: "Pilih bahasa" })
    .getByRole("button", { name: /English/ })
    .click()
  await expect(page.locator("html")).toHaveAttribute("lang", "en")
  await expect(page.locator("html")).toHaveClass(/dark/)
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    "Just chat it."
  )
  await page.reload()
  await expect(page.locator("html")).toHaveAttribute("lang", "en")
  await expect(page.locator("html")).toHaveClass(/dark/)
})

test("Focused feature buttons stay below the sticky mobile header", async ({
  page
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto("/")
  const choice = page
    .getByRole("navigation", { name: "Pilih fitur" })
    .getByRole("button", { name: "Pengingat", exact: true })
  await choice.focus()
  await choice.evaluate((button) =>
    window.scrollTo(0, window.scrollY + button.getBoundingClientRect().top - 20)
  )
  const headerIsOnTop = () =>
    choice.evaluate((button) => {
      const rect = button.getBoundingClientRect()
      const top = document.elementFromPoint(rect.x + rect.width / 2, 40)
      return Boolean(top?.closest("header"))
    })
  await expect.poll(headerIsOnTop).toBe(true)
  await page.getByRole("button", { name: "Buka menu" }).click()
  await expect(page.getByRole("dialog", { name: "Menu Satsy" })).toBeVisible()
  await expect(
    page.getByRole("navigation", { name: "Navigasi seluler" })
  ).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(
    page.getByRole("dialog", { name: "Menu Satsy" })
  ).not.toBeVisible()
  await expect.poll(headerIsOnTop).toBe(true)
})

test("The mobile menu closes on navigation and keeps its controls inside the viewport", async ({
  page
}) => {
  for (const width of [320, 390, 744]) {
    await page.setViewportSize({ width, height: 844 })
    await page.goto("/")
    await page.getByRole("button", { name: "Buka menu" }).click()
    const dialog = page.getByRole("dialog", { name: "Menu Satsy" })
    await expect(dialog).toBeInViewport({ ratio: 1 })
    await expect(
      dialog.getByRole("group", { name: "Pilih bahasa" })
    ).toBeVisible()
    await expect(
      dialog.getByRole("button", { name: /Aktifkan mode/ })
    ).toBeVisible()
    await dialog.getByRole("link", { name: "Fitur", exact: true }).click()
    await expect(dialog).not.toBeVisible()
    await expect(page).toHaveURL(/#fitur$/)
    await expect(page.locator("#fitur")).toBeInViewport()
    await page.getByRole("button", { name: "Buka menu" }).click()
    await page.getByRole("button", { name: "Tutup menu" }).click()
    await expect(dialog).not.toBeVisible()
  }
})

test("Opening a desktop viewport dismisses the mobile menu", async ({
  page
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto("/")
  await page.getByRole("button", { name: "Buka menu" }).click()
  await expect(page.getByRole("dialog", { name: "Menu Satsy" })).toBeVisible()
  await page.setViewportSize({ width: 1024, height: 900 })
  await expect(
    page.getByRole("dialog", { name: "Menu Satsy" })
  ).not.toBeVisible()
  await expect(
    page.getByRole("navigation", { name: "Bagian halaman" })
  ).toBeVisible()
})
