import { test, expect, manual, obsolete } from "../support/fixtures.ts"
import { redeemLinkCode } from "../support/backend.ts"
import { sql, userRow } from "../support/db.ts"
import { URLS } from "../support/env.ts"
import { settleLatestPayment } from "../support/payments.ts"

/** Sheet "02 Onboarding". */

const progress = (page: import("@playwright/test").Page) =>
  page.getByRole("navigation", { name: "Progres onboarding" })

/** The link code inside the Telegram deep link on the handoff screen. */
async function telegramCode(page: import("@playwright/test").Page) {
  const href = await page.getByRole("link", { name: "Buka satsy di Telegram" }).getAttribute("href")
  const code = new URL(href!).searchParams.get("start")
  expect(code, "deep link carries the code").toBeTruthy()
  return code!
}

test.describe("02 Onboarding", () => {
  test("ONB-001 Step survei multi-kebutuhan @P1", async ({ page, makeUser, signIn, apiAs }) => {
    const user = await makeUser({ onboarded: false })
    await signIn(user)
    await page.goto("/onboarding")
    await expect(progress(page)).toContainText("Langkah 1 dari 3")

    const needs = page.getByRole("group", { name: "Kebutuhan kamu" })
    for (const need of ["Lupa jadwal atau janji", "Tugas banyak, gak ada yang ingetin duedate", "Lupa catatan penting", "Susah nemuin foto atau dokumen"]) {
      await needs.getByRole("button", { name: need }).click()
      await expect(needs.getByRole("button", { name: need })).toHaveAttribute("aria-pressed", "true")
    }
    await page.getByRole("button", { name: "Selanjutnya" }).click()
    await expect(page.getByRole("heading", { name: "Mau mulai dari mana?" })).toBeVisible()

    const state = await (await (await apiAs(user)).get("onboarding")).json()
    expect(state.completedStep).toBe("survey")
    expect(state.nextStep).toBe("plan")
    const [prefs] = await sql<{ needs: string[] }>("select needs from user_preferences where user_id = $1", [user.id])
    expect(prefs.needs).toHaveLength(4)
  })

  test("ONB-002 Survei dapat dilewati @P1", async ({ page, makeUser, signIn }) => {
    const user = await makeUser({ onboarded: false })
    await signIn(user)
    await page.goto("/onboarding")
    await page.getByRole("button", { name: "Lewati" }).click()
    await expect(page.getByRole("heading", { name: "Mau mulai dari mana?" })).toBeVisible()
    expect((await userRow(user.id)).onboarding_step).toBe("survey")
  })

  obsolete("ONB-003", "Persona hanya satu", "Pilihan persona sudah tidak ada di langkah survei; onboarding menyimpan persona 'ramah' otomatis (OnboardingService.saveSurvey).")

  test("ONB-004 Resume onboarding @P0", async ({ page, makeUser, signIn }) => {
    const user = await makeUser({ onboarded: false })
    await signIn(user)
    await page.goto("/onboarding")
    await page.getByRole("group", { name: "Kebutuhan kamu" }).getByRole("button", { name: "Lupa catatan penting" }).click()
    await page.getByRole("button", { name: "Selanjutnya" }).click()
    await expect(page.getByRole("heading", { name: "Mau mulai dari mana?" })).toBeVisible()

    // Close and come back, in a new tab.
    const again = await page.context().newPage()
    await again.goto("/onboarding")
    await expect(again.getByRole("heading", { name: "Mau mulai dari mana?" })).toBeVisible()
    const rows = await sql("select * from user_preferences where user_id = $1", [user.id])
    expect(rows).toHaveLength(1)
  })

  test("ONB-005 Pilih paket Gratis @P0", async ({ page, makeUser, signIn }) => {
    const user = await makeUser({ onboarded: false, onboardingStep: "survey" })
    await signIn(user)
    await page.goto("/onboarding")
    await page.getByRole("button", { name: "Mulai gratis" }).click()
    await expect(page.getByRole("heading", { name: "Chat sehari-hari, sekarang lebih rapi." })).toBeVisible()
    await expect(page).toHaveURL(/\/onboarding$/)
    const row = await userRow(user.id)
    expect(row.plan).toBe("free")
    expect(row.onboarding_step).toBe("plan")
    expect(await sql("select 1 from payments where user_id = $1", [user.id])).toHaveLength(0)
  })

  for (const [id, tier, label, price] of [
    ["ONB-006", "pro", "Pro", "Rp 29.000"],
    ["ONB-007", "max", "Max", "Rp 49.000"],
  ] as const) {
    test(`${id} Pilih ${label} dari onboarding @P0`, async ({ page, makeUser, signIn, inbox }) => {
      const user = await makeUser({ onboarded: false, onboardingStep: "survey" })
      await signIn(user)
      await page.goto("/onboarding")
      await page.getByRole("link", { name: `Pilih ${label}` }).click()
      await expect(page).toHaveURL(new RegExp(`/checkout\\?plan=${tier}`))
      await expect(page.getByRole("radio", { name: new RegExp(`^${label} `) })).toBeChecked()
      await page.getByRole("button", { name: `Bayar ${price}` }).click()
      await expect(page).toHaveURL(/\/checkout\/[0-9a-f-]{36}$/)
      await expect(page.getByText("Menunggu bayar")).toBeVisible()

      await settleLatestPayment(user.id, "PAID")
      // The payment page notices by itself; no reload.
      await expect(page.getByText("Menunggu bayar")).toBeHidden({ timeout: 20_000 })
      await expect.poll(async () => (await userRow(user.id)).plan).toBe(tier)

      // Onboarding goes on to the channel step, with WhatsApp unlocked.
      await page.goto("/onboarding")
      await expect(page.getByRole("heading", { name: "Chat sehari-hari, sekarang lebih rapi." })).toBeVisible()
      await expect(page.getByRole("group", { name: "Kanal aktif" }).getByRole("button", { name: "WhatsApp" })).toBeVisible()

      const receipt = await inbox.waitFor(user.email, "payment-received")
      expect(receipt.subject).toMatch(new RegExp(label, "i"))
    })
  }

  test("ONB-008 WhatsApp terkunci di Free @P0", async ({ page, makeUser, signIn }) => {
    const user = await makeUser({ onboarded: false, onboardingStep: "plan" })
    await signIn(user)
    await page.goto("/onboarding")
    const channels = page.getByRole("group", { name: "Kanal aktif" })
    await expect(channels.getByRole("button", { name: "Telegram" })).toBeVisible()
    await expect(channels.getByRole("button", { name: "WhatsApp" })).toHaveCount(0)
    await expect(page.getByText("Tersedia mulai Small, dengan 100 energy sebulan.")).toBeVisible()
    await page.getByRole("link", { name: "Lihat Pro" }).click()
    await expect(page).toHaveURL(/\/checkout\?plan=small/)
  })

  test("ONB-009 Pilih Telegram @P0", async ({ page, makeUser, signIn }) => {
    const user = await makeUser({ onboarded: false, onboardingStep: "plan" })
    await signIn(user)
    await page.goto("/onboarding")
    await page.getByRole("button", { name: "Hubungkan chat" }).click()
    await expect(page.getByRole("heading", { name: "Satsy siap nemenin harimu." })).toBeVisible()
    const code = await telegramCode(page)
    expect(await page.getByRole("link", { name: "Buka satsy di Telegram" }).getAttribute("href")).toMatch(/^https:\/\/t\.me\/\w+\?start=/)
    await expect(page.getByText("Nunggu kamu menyambungkan…")).toBeVisible()

    // The user taps the link and the bot redeems the code.
    expect(redeemLinkCode(code, "telegram", `tg-${user.id.slice(0, 8)}`).ok).toBe(true)

    await expect(page.getByText("Chat kamu udah tersambung")).toBeVisible({ timeout: 15_000 })
    await expect(page).toHaveURL(/\/dashboard$/)
    expect((await userRow(user.id)).primary_channel).toBe("telegram")
  })

  test("ONB-010 Pilih WhatsApp @P0", async ({ page, makeUser, signIn }) => {
    const user = await makeUser({ onboarded: false, onboardingStep: "plan", plan: "pro" })
    await signIn(user)
    await page.goto("/onboarding")
    await page.getByRole("group", { name: "Kanal aktif" }).getByRole("button", { name: "WhatsApp" }).click()
    await page.getByRole("button", { name: "Hubungkan chat" }).click()
    await expect(page.getByText("Kodenya berlaku 15 menit.")).toBeVisible()

    const [code] = await sql<{ code: string; expires_at: Date }>(
      "select code, expires_at from channel_link_codes where user_id = $1 and target_channel = 'whatsapp' order by created_at desc limit 1",
      [user.id]
    )
    expect(code, "a WhatsApp link code was issued").toBeTruthy()
    const minutes = (new Date(code.expires_at).getTime() - Date.now()) / 60_000
    expect(minutes).toBeGreaterThan(13)
    expect(minutes).toBeLessThanOrEqual(15)
    await expect(page.getByText(code.code)).toBeVisible()
    await expect(page.getByText("+6281100000000")).toBeVisible()
    const wa = await page.getByRole("link", { name: "Buka satsy di WhatsApp" }).getAttribute("href")
    expect(wa).toBe(`https://wa.me/6281100000000?text=${encodeURIComponent(code.code)}`)

    expect(redeemLinkCode(code.code, "whatsapp", "6281299990000@c.us").ok).toBe(true)
    await expect(page).toHaveURL(/\/dashboard$/, { timeout: 15_000 })
    expect((await userRow(user.id)).primary_channel).toBe("whatsapp")
  })

  test("ONB-011 Kode kanal kedaluwarsa @P1", async ({ page, makeUser, signIn }) => {
    const user = await makeUser({ onboarded: false, onboardingStep: "plan" })
    await signIn(user)
    await page.goto("/onboarding")
    await page.getByRole("button", { name: "Hubungkan chat" }).click()
    const code = await telegramCode(page)
    // Sixteen minutes later.
    await sql("update channel_link_codes set expires_at = now() - interval '1 minute' where user_id = $1", [user.id])

    const result = redeemLinkCode(code, "telegram", `tg-late-${user.id.slice(0, 6)}`)
    expect(result.ok).toBe(false)
    expect(result.error).toMatch(/nggak berlaku|Minta yang baru/)
    expect(await sql("select 1 from channel_links where user_id = $1", [user.id])).toHaveLength(0)
  })

  test("ONB-012 Kode kanal digunakan ulang @P0", async ({ page, makeUser, signIn }) => {
    const user = await makeUser({ onboarded: false, onboardingStep: "plan" })
    await signIn(user)
    await page.goto("/onboarding")
    await page.getByRole("button", { name: "Hubungkan chat" }).click()
    const code = await telegramCode(page)
    const first = `tg-first-${user.id.slice(0, 6)}`
    expect(redeemLinkCode(code, "telegram", first).ok).toBe(true)

    const second = redeemLinkCode(code, "telegram", `tg-other-${user.id.slice(0, 6)}`)
    expect(second.ok).toBe(false)
    const links = await sql<{ channel_user_id: string }>("select channel_user_id from channel_links where user_id = $1 and is_active", [user.id])
    expect(links.map((l) => l.channel_user_id)).toEqual([first])
  })

  test("ONB-013 Lewati handoff @P1", async ({ page, makeUser, signIn }) => {
    const user = await makeUser({ onboarded: false, onboardingStep: "plan" })
    await signIn(user)
    await page.goto("/onboarding")
    await page.getByRole("button", { name: "Hubungkan chat" }).click()
    await expect(page.getByRole("heading", { name: "Satsy siap nemenin harimu." })).toBeVisible()
    await page.getByRole("link", { name: "Nanti aja, buka dashboard" }).click()
    await expect(page).toHaveURL(/\/dashboard$/)
    await page.reload()
    await expect(page).toHaveURL(/\/dashboard$/)
    await expect(page.getByText("Belum ada kanal tertaut.")).toBeVisible()
  })

  manual("ONB-014", "Error state onboarding", "Langkah onboarding diambil di server (prefetch), jadi kegagalan API tidak bisa disuntik dari browser. Cek manual dengan mematikan API setelah halaman terbuka lalu refresh.")

  test("ONB-015 Onboarding selesai tidak dapat diulang @P1", async ({ page, user }) => {
    await page.goto("/onboarding")
    await expect(page).toHaveURL(`${URLS.web}/dashboard`)
  })
})
