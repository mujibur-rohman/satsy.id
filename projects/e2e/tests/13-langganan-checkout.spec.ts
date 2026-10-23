import { createHmac } from "node:crypto"
import { test, expect } from "../support/fixtures.ts"
import { runSweep } from "../support/backend.ts"
import { sql, userRow } from "../support/db.ts"
import { TRIPAY_FAKE, URLS } from "../support/env.ts"
import { settleLatestPayment } from "../support/payments.ts"
import { loose } from "../support/ui.ts"
import type { APIRequestContext, Page } from "@playwright/test"

/** Sheet "13 Langganan & Checkout". */

const PRICES = { pro_monthly: 29_000, pro_yearly: 249_000, max_monthly: 49_000, max_yearly: 419_000 } as const
const rupiah = (n: number) => `Rp ${n.toLocaleString("id-ID")}`

async function payments(userId: string) {
  return sql<{ id: string; status: string; amount_idr: number; paid_at: Date | null; plan: string; method: string; gateway_order_id: string }>(
    "select id, status, amount_idr, paid_at, plan, method, gateway_order_id from payments where user_id = $1 order by created_at",
    [userId]
  )
}

// The plan/period/method cards are native radios hidden inside their label
// (choice-group.tsx), so they are checked with force: the visible card sits on top.

async function startCheckout(page: Page, tier: "pro" | "max", period: "monthly" | "yearly" = "monthly", method?: RegExp) {
  await page.goto(`/checkout?plan=${tier}&period=${period}`)
  if (method) await page.getByRole("group", { name: "Metode pembayaran" }).getByRole("radio", { name: method }).check({ force: true })
  await page.getByRole("button", { name: /^Bayar/ }).click()
  await expect(page).toHaveURL(/\/checkout\/[0-9a-f-]{36}$/)
}

async function energyLimit(api: APIRequestContext) {
  return ((await (await api.get("energy")).json()) as { limit: number }).limit
}

test.describe("13 Langganan & Checkout", () => {
  test("BILL-001 Ringkasan plan dan pemakaian @P0", async ({ page, makeUser, signIn, apiAs }) => {
    const free = await makeUser()
    await signIn(free)
    await page.goto("/langganan")
    const main = page.getByRole("main")
    await expect(main).toContainText("Gratis")
    await expect(main).toContainText(loose("0 MB dari 50 MB"))
    await expect(main.getByRole("link", { name: "Langganan Pro" })).toHaveAttribute("href", /\/checkout\?plan=pro/)

    for (const [tier, label, storage, next] of [
      ["pro", "Pro", "15 GB", "max"],
      ["max", "Max", "35 GB", null],
    ] as const) {
      const user = await makeUser({ plan: tier })
      await signIn(user)
      await page.goto("/langganan")
      await expect(main).toContainText(label)
      await expect(main).toContainText(/Berlaku sampai \d+ \w+ \d{4}/)
      await expect(main).toContainText(loose(`0 MB dari ${storage}`))
      await expect(main.getByRole("link", { name: `Perpanjang ${label}` })).toBeVisible()
      await expect(main.getByRole("button", { name: "Batalkan langganan" })).toBeVisible()
      if (next) {
        // The upsell's numbers match what the next plan really gives.
        const nextLimit = await energyLimit(await apiAs(await makeUser({ plan: next })))
        const text = await main.innerText()
        const claimed = /memberi ([\d.]+) energy sebulan/.exec(text)?.[1]?.replace(/\./g, "")
        expect(Number(claimed), `teks upgrade menyebut ${claimed} energy, padahal paket ${next} memberi ${nextLimit}`).toBe(nextLimit)
      }
    }
  })

  test("BILL-002 Checkout plan dan periode @P0", async ({ page, user }) => {
    await page.goto("/checkout?plan=pro&period=monthly")
    const summary = page.getByRole("region", { name: "Ringkasan" })
    for (const [tier, label] of [["pro", "Pro"], ["max", "Max"]] as const) {
      await page.getByRole("radio", { name: new RegExp(`^${label} `) }).check({ force: true })
      for (const [period, radio] of [["monthly", /^Bulanan/], ["yearly", /^Tahunan/]] as const) {
        await page.getByRole("radio", { name: radio }).check({ force: true })
        const price = PRICES[`${tier}_${period}`]
        await expect(summary).toContainText(`Satsy ${label}`)
        await expect(summary).toContainText(loose(`Total ${rupiah(price)}`))
        await expect(page.getByRole("button", { name: loose(`Bayar ${rupiah(price)}`) })).toBeVisible()
        await expect(page).toHaveURL(new RegExp(`plan=${tier}.*period=${period}|period=${period}.*plan=${tier}`))
      }
    }
    // Yearly says how much it saves, against twelve months.
    await page.getByRole("radio", { name: /^Pro / }).check({ force: true })
    const yearly = page.getByRole("radio", { name: /^Tahunan/ })
    const saving = Math.round((1 - PRICES.pro_yearly / (PRICES.pro_monthly * 12)) * 100)
    await expect(yearly).toHaveAccessibleName(new RegExp(`Hemat ${saving}%`))
  })

  test("BILL-003 Metode pembayaran @P0", async ({ page, user, inbox }) => {
    await page.goto("/checkout?plan=pro&period=monthly")
    const methods = page.getByRole("group", { name: "Metode pembayaran" })
    for (const name of [/^QRIS/, /^Virtual account/, /^E-wallet/, /^Gerai retail/]) await expect(methods.getByRole("radio", { name })).toBeVisible()

    // Virtual account: a pay code and the bank, plus steps.
    await methods.getByRole("radio", { name: /^Virtual account/ }).check({ force: true })
    await page.getByRole("button", { name: /^Bayar/ }).click()
    await expect(page.getByText("Menunggu bayar")).toBeVisible()
    await expect(page.getByRole("main")).toContainText(/BRI Virtual Account|BNI Virtual Account/)
    await expect(page.getByRole("main")).toContainText(/8888\d{8}/)
    await expect(page.getByRole("heading", { name: "Cara bayar" })).toBeVisible()
    // A VA code that waits gets an email; QRIS does not (docs/09-email.md).
    const mail = await inbox.waitFor(user.email, "payment-pending")
    expect(mail.html).toMatch(/8888\d{8}/)

    // E-wallet hands off to Tripay's page.
    await page.getByRole("link", { name: "Ganti metode bayar" }).click()
    await page.getByRole("group", { name: "Metode pembayaran" }).getByRole("radio", { name: /^E-wallet/ }).check({ force: true })
    const vaPage = page.url()
    await page.getByRole("button", { name: /^Bayar/ }).click()
    await expect.poll(() => page.url(), { timeout: 20_000 }).not.toBe(vaPage)
    await expect(page.getByRole("link", { name: /^Bayar di OVO/ })).toHaveAttribute("href", /^https:\/\/tripay\.invalid\/checkout\//)
  })

  test("BILL-004 Promo tidak valid @P2", async ({ page, user }) => {
    await page.goto("/checkout?plan=pro&period=monthly")
    const summary = page.getByRole("region", { name: "Ringkasan" })
    await summary.getByRole("button", { name: "Punya kode promo?" }).click()
    await summary.getByRole("textbox", { name: "Kode promo" }).fill("SATSYINVALID")
    await summary.getByRole("button", { name: "Pakai" }).click()
    await expect(page.getByText("Kode promo tidak ditemukan.")).toBeVisible()
    await expect(summary).toContainText(loose("Total Rp 29.000"))
  })

  test("BILL-005 Tagihan idempotent @P0", async ({ page, user }) => {
    await page.goto("/checkout?plan=pro&period=monthly")
    const pay = page.getByRole("button", { name: /^Bayar/ })
    await pay.dblclick()
    await pay.click({ force: true, trial: false }).catch(() => {})
    await expect(page).toHaveURL(/\/checkout\/[0-9a-f-]{36}$/)
    await page.waitForLoadState("networkidle")
    expect(await payments(user.id)).toHaveLength(1)
  })

  test("BILL-006 Pending payment @P0", async ({ page, user }) => {
    await startCheckout(page, "pro")
    const [check] = await Promise.all([
      page.waitForResponse((r) => /\/billing\/payments\/[0-9a-f-]+\/check$/.test(r.url())),
      page.getByRole("button", { name: "Aku sudah bayar, cek status" }).click(),
    ])
    expect(check.status()).toBe(200)
    await expect(page.getByText("Menunggu bayar")).toBeVisible()
    expect((await userRow(user.id)).plan).toBe("free")
    expect((await payments(user.id))[0].paid_at).toBeNull()
  })

  test("BILL-007 Webhook lunas @P0", async ({ page, user, inbox }) => {
    await startCheckout(page, "pro")
    await settleLatestPayment(user.id, "PAID")
    await expect(page.getByText("Lunas")).toBeVisible({ timeout: 20_000 })
    const row = await userRow(user.id)
    expect(row.plan).toBe("pro")
    const firstExpiry = new Date(row.plan_expires_at!).getTime()

    // Tripay retries the callback: nothing happens twice.
    await settleLatestPayment(user.id, "PAID")
    expect(new Date((await userRow(user.id)).plan_expires_at!).getTime()).toBe(firstExpiry)
    const [payment] = await payments(user.id)
    expect(payment.status.toLowerCase()).toMatch(/paid/)
    await inbox.waitFor(user.email, "payment-received")
    await inbox.expectNone(user.email, "payment-received-duplicate", 0)
    expect((await inbox.all(user.email)).filter((m) => m.kind === "payment-received")).toHaveLength(1)
  })

  test("BILL-008 Webhook tidak valid @P0", async ({ page, user, request }) => {
    await startCheckout(page, "pro")
    const [payment] = await payments(user.id)
    const body = JSON.stringify({ reference: "x", merchant_ref: payment.gateway_order_id, total_amount: 29000, fee_customer: 0, is_closed_payment: 1, status: "PAID" })
    const bad = await request.post(`${URLS.api}/billing/webhooks/tripay`, {
      headers: { "content-type": "application/json", "x-callback-signature": "0".repeat(64), "x-callback-event": "payment_status" },
      data: body,
    })
    expect(bad.status()).toBe(401)
    // Signed, but the amount is not this payment's.
    const tampered = JSON.stringify({ ...JSON.parse(body), total_amount: 1000 })
    const signed = createHmac("sha256", TRIPAY_FAKE.privateKey).update(tampered).digest("hex")
    const wrong = await request.post(`${URLS.api}/billing/webhooks/tripay`, {
      headers: { "content-type": "application/json", "x-callback-signature": signed, "x-callback-event": "payment_status" },
      data: tampered,
    })
    expect(wrong.status()).toBeGreaterThanOrEqual(400)
    expect(wrong.status()).toBeLessThan(500)
    expect((await userRow(user.id)).plan).toBe("free")
    expect((await payments(user.id))[0].paid_at).toBeNull()
  })

  test("BILL-009 Pembayaran kedaluwarsa/gagal @P0", async ({ page, user }) => {
    await startCheckout(page, "pro")
    const firstUrl = page.url()
    await settleLatestPayment(user.id, "EXPIRED")
    await page.reload()
    await expect(page.getByText("Kode bayarnya sudah kedaluwarsa")).toBeVisible()
    await page.getByRole("button", { name: "Buat kode bayar baru" }).or(page.getByRole("link", { name: "Buat kode bayar baru" })).click()
    await expect(page).toHaveURL(/\/checkout\/[0-9a-f-]{36}$/)
    await expect.poll(() => page.url()).not.toBe(firstUrl)
    const all = await payments(user.id)
    expect(all).toHaveLength(2)
    expect(all[0].paid_at).toBeNull()
    expect((await userRow(user.id)).plan).toBe("free")
  })

  test("BILL-010 Ganti metode bayar @P1", async ({ page, user }) => {
    await startCheckout(page, "max", "yearly")
    await page.getByRole("link", { name: "Ganti metode bayar" }).click()
    await expect(page).toHaveURL(/\/checkout\?/)
    await expect(page.getByRole("radio", { name: /^Max / })).toBeChecked()
    await expect(page.getByRole("radio", { name: /^Tahunan/ })).toBeChecked()
    await page.getByRole("group", { name: "Metode pembayaran" }).getByRole("radio", { name: /^Gerai retail/ }).check({ force: true })
    await page.getByRole("button", { name: /^Bayar/ }).click()
    await expect(page).toHaveURL(/\/checkout\/[0-9a-f-]{36}$/, { timeout: 20_000 })
    await expect(page.getByText("Menunggu bayar")).toBeVisible()
    await expect(page.getByRole("main")).toContainText("Alfamart")
    const all = await payments(user.id)
    expect(all).toHaveLength(2)
    expect(new Set(all.map((p) => p.id)).size).toBe(2)
  })

  test("BILL-011 Upgrade Pro ke Max prorata @P0", async ({ page, makeUser, signIn }) => {
    const user = await makeUser({ plan: "pro", planExpiresAt: new Date(Date.now() + 15 * 86_400_000) })
    await signIn(user)
    await page.goto("/langganan")
    // Half a month left on Pro: about half the price difference.
    const upgrade = page.getByRole("link", { name: /^Upgrade ke Max · Rp/ })
    const quoted = Number((await upgrade.innerText()).replace(/\D/g, ""))
    const half = (PRICES.max_monthly - PRICES.pro_monthly) / 2
    expect(quoted).toBeGreaterThan(half * 0.8)
    expect(quoted).toBeLessThan(half * 1.2)
    await upgrade.click()
    await expect(page.getByRole("region", { name: "Ringkasan" })).toContainText("Sisa periode")
    await expect(page.getByRole("region", { name: "Ringkasan" })).toContainText(loose(`Total ${rupiah(quoted)}`))
    await page.getByRole("button", { name: /^(Bayar|Pindah ke Max)/ }).click()
    await expect(page.getByText("Menunggu bayar")).toBeVisible()
    expect((await userRow(user.id)).plan).toBe("pro")

    await settleLatestPayment(user.id, "PAID")
    await expect.poll(async () => (await userRow(user.id)).plan).toBe("max")
  })

  test("BILL-012 Batalkan langganan @P0", async ({ page, makeUser, signIn, inbox }) => {
    const user = await makeUser({ plan: "pro" })
    await signIn(user)
    const until = new Date((await userRow(user.id)).plan_expires_at!)
    await page.goto("/langganan")
    await page.getByRole("button", { name: "Batalkan langganan" }).click()
    const dialog = page.getByRole("alertdialog", { name: "Batalkan Pro?" })
    await dialog.getByRole("button", { name: "Tetap berlangganan" }).click()
    await expect(dialog).toBeHidden()
    expect((await userRow(user.id)).plan_canceled_at).toBeNull()

    await page.getByRole("button", { name: "Batalkan langganan" }).click()
    await dialog.getByRole("button", { name: "Batalkan langganan" }).click()
    await expect.poll(async () => (await userRow(user.id)).plan_canceled_at).not.toBeNull()
    const row = await userRow(user.id)
    expect(row.plan).toBe("pro")
    expect(new Date(row.plan_expires_at!).getTime()).toBe(until.getTime())
    await expect(page.getByRole("main")).toContainText(/Dibatalkan|sampai/)
    await expect(page.getByRole("button", { name: "Lanjutkan langganan" })).toBeVisible()

    const mail = await inbox.waitFor(user.email, "plan-canceled")
    expect(mail.subject + mail.html).toMatch(/Pro/)
    // A second cancel sends no second email.
    await page.request.post(`${URLS.api}/billing/cancel`)
    await inbox.expectNone(user.email, "plan-canceled-2", 0)
    expect((await inbox.all(user.email)).filter((m) => m.kind === "plan-canceled")).toHaveLength(1)
  })

  test("BILL-013 Lanjutkan langganan @P0", async ({ page, makeUser, signIn }) => {
    const user = await makeUser({ plan: "pro", planCanceledAt: new Date() })
    await signIn(user)
    await page.goto("/langganan")
    await page.getByRole("button", { name: "Lanjutkan langganan" }).click()
    await expect.poll(async () => (await userRow(user.id)).plan_canceled_at).toBeNull()
    await expect(page.getByRole("button", { name: "Batalkan langganan" })).toBeVisible()
  })

  test("BILL-014 Hak akses setelah kedaluwarsa @P0", async ({ page, makeUser, signIn, apiAs, inbox }) => {
    // Expired five days ago: past the 4-day grace (F11).
    const user = await makeUser({ plan: "pro", planExpiresAt: new Date(Date.now() - 5 * 86_400_000) })
    const api = await apiAs(user)
    const note = await (await api.post("memories", { data: { title: "Data tetap ada", content: "jangan hilang" } })).json()
    runSweep("storage-retention")

    await expect.poll(async () => (await userRow(user.id)).plan).toBe("free")
    expect((await api.post("channels/whatsapp/link-code")).status()).toBe(403)
    expect(await energyLimit(api)).toBe(20)
    expect((await (await api.get("billing")).json()).storage.limitBytes).toBe(52_428_800)
    const notes = (await (await api.get("memories")).json()).notes as { id: string }[]
    expect(notes.map((n) => n.id)).toContain(note.id)
    await inbox.waitFor(user.email, "plan-ended")

    await signIn(user)
    await page.goto("/langganan")
    await expect(page.getByRole("main")).toContainText("Gratis")
  })

  test("BILL-015 Riwayat pembayaran @P1", async ({ page, user, makeUser, apiAs }) => {
    await startCheckout(page, "pro")
    await settleLatestPayment(user.id, "PAID")
    await startCheckout(page, "max", "monthly")
    await page.goto("/riwayat")
    const main = page.getByRole("main")
    await expect(main).toContainText("Lunas")
    await expect(main).toContainText("Menunggu bayar")
    await expect(main).toContainText(loose("Rp 29.000"))
    const text = await main.innerText()
    // Newest first.
    expect(text.indexOf("Menunggu bayar")).toBeLessThan(text.indexOf("Lunas"))

    const [first] = await payments(user.id)
    const stranger = await apiAs(await makeUser())
    expect((await stranger.get(`billing/payments/${first.id}`)).status()).toBe(404)
  })
})
