import { test, expect } from "../support/fixtures.ts"
import { URLS } from "../support/env.ts"
import { SESSION_COOKIE } from "../support/session.ts"

/** Sheet "01 Auth & Landing". */

const PRIVATE_ROUTES = ["/dashboard", "/tugas", "/file", "/keuangan", "/pengaturan/akun", "/langganan", "/data-privasi"]

async function sessionCookie(page: import("@playwright/test").Page) {
  return (await page.context().cookies()).find((c) => c.name === SESSION_COOKIE)
}

test.describe("01 Auth & Landing", () => {
  test("AUTH-001 Landing publik tampil lengkap @P1", async ({ page }) => {
    const errors: string[] = []
    page.on("pageerror", (e) => errors.push(e.message))
    page.on("response", (r) => {
      if (r.status() >= 400 && r.url().startsWith(URLS.web)) errors.push(`${r.status()} ${r.url()}`)
    })
    await page.goto("/")

    await expect(page.getByRole("banner")).toBeVisible()
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible()
    for (const name of [
      "Dari satu pesan jadi tindakan",
      "Satu chat untuk banyak hal.",
      "Paket",
      "Kamu titip data. Kami jaga kepercayaannya.",
      "Masih ada yang bikin penasaran?",
      "Yuk, mulai bareng Satsy",
    ]) {
      await expect(page.getByRole("region", { name })).toBeVisible()
    }
    await expect(page.getByRole("contentinfo")).toBeVisible()
    for (const plan of ["Gratis", "Small", "Pro", "Max"]) {
      await expect(page.getByRole("region", { name: "Paket" }).getByRole("heading", { name: plan, exact: true })).toBeVisible()
    }

    // Anchors in the header land on their section.
    const nav = page.getByRole("navigation", { name: "Bagian halaman" })
    for (const [link, hash] of [["Cara kerja", "#cara-kerja"], ["Fitur", "#fitur"], ["Paket", "#paket"]] as const) {
      await nav.getByRole("link", { name: link }).click()
      await expect(page).toHaveURL(new RegExp(`${hash}$`))
      await expect(page.locator(hash)).toBeInViewport()
    }

    // Every feature tab in the showcase switches its panel.
    const features = page.getByRole("navigation", { name: "Pilih fitur" })
    for (const name of ["Keuangan", "Acara", "Tugas", "File & foto", "Catatan", "Pengingat"]) {
      await features.getByRole("button", { name }).click()
      await expect(features.getByRole("button", { name })).toHaveAttribute("aria-pressed", "true")
    }

    // Broken images show up as naturalWidth 0 once loaded.
    const broken = await page.locator("img").evaluateAll((imgs) =>
      (imgs as HTMLImageElement[]).filter((i) => i.complete && i.naturalWidth === 0 && i.src).map((i) => i.src)
    )
    expect(broken).toEqual([])
    expect(errors).toEqual([])
  })

  test("AUTH-002 Ganti bahasa publik @P1", async ({ page }) => {
    await page.goto("/")
    await page.getByRole("group", { name: "Pilih bahasa" }).getByRole("button", { name: /English/ }).click()
    await expect(page.getByRole("group", { name: "Choose language" })).toBeVisible()
    await expect(page.getByRole("banner").getByRole("button", { name: "Get started" })).toBeVisible()
    await expect(page.locator("html")).toHaveAttribute("lang", /en/)

    // Survives a reload and a different public page.
    await page.reload()
    await expect(page.getByRole("button", { name: "Get started" }).first()).toBeVisible()
    await page.goto("/tentang-kami")
    await expect(page.locator("html")).toHaveAttribute("lang", /en/)

    // And back.
    await page.goto("/")
    await page.getByRole("group", { name: "Choose language" }).getByRole("button", { name: /Bahasa Indonesia/ }).click()
    await expect(page.getByRole("banner").getByRole("button", { name: "Mulai sekarang" })).toBeVisible()
  })

  test("AUTH-003 Login Google pengguna baru (sisi web) @P0", async ({ page, makeUser, signIn }) => {
    test.info().annotations.push({
      type: "partial",
      description: "Layar consent Google tidak bisa diotomasi; yang diuji: tombol memulai OAuth dengan state, dan pengalihan setelah callback.",
    })
    // 1. The button starts OAuth at Google with a signed state.
    await page.goto("/")
    await page.route(/accounts\.google\.com/, (route) => route.abort())
    await page.getByRole("banner").getByRole("button", { name: "Mulai sekarang" }).click()
    await expect(page.getByRole("dialog", { name: "Mulai bareng Satsy" })).toBeVisible()
    const [start] = await Promise.all([
      page.waitForResponse((r) => r.url().startsWith(`${URLS.api}/auth/google?`)),
      page.getByRole("link", { name: "Lanjutkan dengan Google" }).click(),
    ])
    expect(start.status()).toBe(302)
    expect(new URL(start.url()).searchParams.get("timezone")).toBe("Asia/Jakarta")
    const consent = new URL(start.headers()["location"])
    expect(consent.host).toBe("accounts.google.com")
    expect(consent.searchParams.get("state")).toBeTruthy()
    expect(consent.searchParams.get("scope")).toContain("email")

    // 2. Back from Google as a brand-new account: lands on onboarding, and
    //    the signed_in markers are gone from the address bar.
    const fresh = await makeUser({ onboarded: false })
    await signIn(fresh)
    await page.goto("/?signed_in=1&onboarded=0")
    await expect(page).toHaveURL(/\/onboarding$/)
  })

  test("AUTH-004 Login Google pengguna lama (sisi web) @P0", async ({ page, makeUser, signIn }) => {
    const existing = await makeUser({ displayName: "Rina Lama" })
    await signIn(existing)
    await page.goto("/?signed_in=1&onboarded=1")
    await expect(page).toHaveURL(/\/dashboard$/)
    await expect(page.getByText(existing.email)).toBeVisible()
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Rina")
  })

  test("AUTH-005 OAuth dibatalkan/ditolak @P1", async ({ page }) => {
    await page.goto(`${URLS.api}/auth/google/callback?error=access_denied`)
    await expect(page).toHaveURL(/auth_error=access_denied/)
    await expect(page.getByText("Masuk nggak jadi")).toBeVisible()
    await expect(page.getByText("Kamu membatalkan izin di Google")).toBeVisible()
    expect(await sessionCookie(page)).toBeUndefined()
  })

  test("AUTH-006 Callback/state OAuth invalid @P0", async ({ page }) => {
    await page.goto(`${URLS.api}/auth/google/callback?code=fake-code&state=not-a-real-state`)
    await expect(page).toHaveURL(/auth_error=sign_in_failed/)
    await expect(page.getByText("Masuk lewat Google gagal")).toBeVisible()
    expect(await sessionCookie(page)).toBeUndefined()
    // No stack trace or raw error envelope reaches the page.
    await expect(page.locator("body")).not.toContainText(/Unauthorized|statusCode|at .*\.js/)
  })

  test("AUTH-007 Proteksi rute aplikasi @P0", async ({ page }) => {
    for (const path of PRIVATE_ROUTES) {
      await page.goto(path)
      await expect(page, `${path} must redirect`).toHaveURL(`${URLS.web}/`)
      await expect(page.getByRole("button", { name: "Keluar" })).toHaveCount(0)
    }
    const api = await page.request.get(`${URLS.api}/auth/me`)
    expect(api.status()).toBe(401)
  })

  test("AUTH-008 Pengguna login belum onboarding membuka dashboard @P0", async ({ page, makeUser, signIn }) => {
    const pending = await makeUser({ onboarded: false, onboardingStep: "survey" })
    await signIn(pending)
    for (const path of ["/dashboard", "/tugas", "/pengaturan/akun"]) {
      await page.goto(path)
      await expect(page).toHaveURL(/\/onboarding$/)
    }
  })

  test("AUTH-009 CTA adaptif sesuai sesi @P2", async ({ page, makeUser, signIn }) => {
    const cta = () => page.getByRole("region", { name: "Yuk, mulai bareng Satsy" })

    await page.goto("/")
    await expect(cta().getByRole("button", { name: "Yuk, mulai bareng Satsy" })).toBeVisible()

    const pending = await makeUser({ onboarded: false })
    await signIn(pending)
    await page.goto("/")
    await expect(cta().getByRole("link", { name: "Lanjutkan onboarding" })).toHaveAttribute("href", "/onboarding")

    const done = await makeUser()
    await signIn(done)
    await page.goto("/")
    await expect(cta().getByRole("link", { name: "Buka dashboard" })).toHaveAttribute("href", "/dashboard")
  })

  test("AUTH-010 Halaman legal dan publik @P2", async ({ page }) => {
    const pages = [
      ["Tentang kami", "/tentang-kami"],
      ["Kebijakan privasi", "/kebijakan-privasi"],
      ["Syarat & ketentuan", "/syarat-ketentuan"],
    ] as const
    for (const [link, path] of pages) {
      await page.goto("/")
      await page.getByRole("contentinfo").getByRole("link", { name: link }).click()
      await expect(page).toHaveURL(new RegExp(`${path}$`))
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible()
      await expect(page).toHaveTitle(/Satsy/)
      // A way back home.
      await page.getByRole("link", { name: "Satsy" }).first().click()
      await expect(page).toHaveURL(`${URLS.web}/`)
    }
  })

  test("AUTH-011 Logout @P0", async ({ page, user }) => {
    await page.goto("/dashboard")
    await expect(page.getByText(user.email)).toBeVisible()
    await page.getByRole("button", { name: "Keluar" }).click()
    await expect(page).toHaveURL(`${URLS.web}/`)
    expect(await sessionCookie(page)).toBeUndefined()
    await page.goto("/dashboard")
    await expect(page).toHaveURL(`${URLS.web}/`)
  })

  test("AUTH-012 Sesi kedaluwarsa saat aktif @P1", async ({ page, user }) => {
    await page.goto("/dashboard")
    await expect(page.getByText(user.email)).toBeVisible()
    // The cookie goes bad (expired, or SESSION_SECRET rotated).
    await page.context().addCookies([
      { name: SESSION_COOKIE, value: "expired.token.value", domain: "localhost", path: "/", httpOnly: true, sameSite: "Lax" },
    ])
    await page.goto("/tugas")
    await expect(page).toHaveURL(`${URLS.web}/`)
    await expect(page.getByText(user.email)).toHaveCount(0)
    await expect(page.getByRole("banner").getByRole("button", { name: "Mulai sekarang" })).toBeVisible()
  })
})
