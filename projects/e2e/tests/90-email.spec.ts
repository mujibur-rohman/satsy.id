import { readFileSync } from "node:fs"
import { test, expect, linksIn, type CaughtEmail } from "../support/fixtures.ts"
import { checkWhatsAppOutage, encryptCalendarToken, redeemLinkCode, runSweep, signUpAfterGoogle } from "../support/backend.ts"
import { deleteUser, sql, userRow } from "../support/db.ts"
import { URLS, apiDotEnv } from "../support/env.ts"
import { settleLatestPayment } from "../support/payments.ts"
import type { Page } from "@playwright/test"

/**
 * "90 Email": every transactional email in docs/09-email.md, end to end —
 * what triggers it, that it arrives once, and that it reads right.
 * Mail lands in the fake Resend; open http://localhost:3999 to look at it.
 */

const DAY = 86_400_000

/** Things every email must get right, whatever it says. */
function expectWellFormed(mail: CaughtEmail & { from?: string; text?: string }) {
  expect(mail.subject.trim().length, "subject").toBeGreaterThan(5)
  expect(mail.from).toBe(apiDotEnv.MAIL_FROM ?? "Satsy <noreply@satsy.id>")
  expect(mail.text?.trim().length ?? 0, "plain-text part").toBeGreaterThan(20)
  for (const part of [mail.subject, mail.html, mail.text ?? ""]) {
    expect(part, "no template holes").not.toMatch(/undefined|\bnull\b|NaN|\[object Object\]|\{\{|\$\{/)
  }
  for (const link of linksIn(mail)) {
    if (link.startsWith("mailto:")) continue
    expect(link, "links are absolute").toMatch(/^https?:\/\//)
    if (link.includes("localhost")) expect(link.startsWith(URLS.web), `${link} points at the web app`).toBe(true)
  }
}

async function pay(page: Page, method?: RegExp) {
  await page.goto("/checkout?plan=pro&period=monthly")
  if (method) await page.getByRole("group", { name: "Metode pembayaran" }).getByRole("radio", { name: method }).check({ force: true })
  await page.getByRole("button", { name: /^Bayar/ }).click()
  await expect(page.getByText("Menunggu bayar")).toBeVisible()
}

test.describe("90 Email", () => {
  test("MAIL-001 Selamat datang @P0", async ({ inbox }) => {
    const email = `qa+welcome${Date.now()}@satsy.test`
    const id = signUpAfterGoogle(email, "Sari Baru")
    try {
      const mail = await inbox.waitFor(email, "welcome")
      expectWellFormed(mail)
      expect(mail.html).toContain("Sari")
      expect(linksIn(mail)).toContain(`${URLS.web}/pengaturan`)
      // Signing in again later is not a new account.
      signUpAfterGoogle(email, "Sari Baru")
      await inbox.expectNone(email, "welcome-again", 2_000)
      expect((await inbox.all(email)).filter((m) => m.kind === "welcome")).toHaveLength(1)
    } finally {
      await deleteUser(id)
    }
  })

  test("MAIL-002 Bukti pembayaran @P0", async ({ page, user, inbox }) => {
    await pay(page)
    await settleLatestPayment(user.id, "PAID")
    const mail = await inbox.waitFor(user.email, "payment-received")
    expectWellFormed(mail)
    expect(mail.html).toMatch(/Pro/)
    expect(mail.html).toMatch(/29\.000/)
    const until = new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", day: "numeric", month: "long", year: "numeric" }).format(new Date((await userRow(user.id)).plan_expires_at!))
    expect(mail.html, "masa aktif").toContain(until)
    await settleLatestPayment(user.id, "PAID")
    await new Promise((r) => setTimeout(r, 2_000))
    expect((await inbox.all(user.email)).filter((m) => m.kind === "payment-received")).toHaveLength(1)
  })

  test("MAIL-003 Tagihan menunggu dibayar @P0", async ({ page, user, makeUser, signIn, inbox }) => {
    await pay(page, /^Virtual account/)
    const mail = await inbox.waitFor(user.email, "payment-pending")
    expectWellFormed(mail)
    expect(mail.html).toMatch(/8888\d{8}/)
    expect(mail.html).toMatch(/29\.000/)

    // QRIS is paid on the spot: no "waiting" email.
    const qris = await makeUser()
    await signIn(qris)
    await pay(page, /^QRIS/)
    await inbox.expectNone(qris.email, "payment-pending", 4_000)
  })

  test("MAIL-004 Langganan hampir habis (H-3) @P0", async ({ makeUser, inbox }) => {
    const due = await makeUser({ plan: "pro", planExpiresAt: new Date(Date.now() + 2.5 * DAY) })
    const canceled = await makeUser({ plan: "pro", planExpiresAt: new Date(Date.now() + 2.5 * DAY), planCanceledAt: new Date() })
    const later = await makeUser({ plan: "pro", planExpiresAt: new Date(Date.now() + 10 * DAY) })
    runSweep("plan-reminder")
    const mail = await inbox.waitFor(due.email, "plan-expiring")
    expectWellFormed(mail)
    expect(linksIn(mail)).toContain(`${URLS.web}/langganan`)

    // The next hourly sweep does not send it again.
    runSweep("plan-reminder")
    await inbox.expectNone(canceled.email, "plan-expiring", 3_000)
    await inbox.expectNone(later.email, "plan-expiring", 0)
    expect((await inbox.all(due.email)).filter((m) => m.kind === "plan-expiring")).toHaveLength(1)
  })

  test("MAIL-005 Langganan habis hari ini @P1", async ({ makeUser, inbox }) => {
    const user = await makeUser({ plan: "pro", planExpiresAt: new Date(Date.now() + 2.5 * DAY) })
    runSweep("plan-reminder")
    await inbox.waitFor(user.email, "plan-expiring")
    // Two days later it is the last day: a second, separate email.
    runSweep("plan-reminder", new Date(Date.now() + 2 * DAY))
    await expect.poll(async () => (await inbox.all(user.email)).filter((m) => m.kind === "plan-expiring").length, { timeout: 20_000 }).toBe(2)
    const [last, first] = (await inbox.all(user.email)).filter((m) => m.kind === "plan-expiring")
    expect(last.subject).not.toBe(first.subject)
    expectWellFormed(last)
  })

  test("MAIL-006 Konfirmasi pembatalan @P0", async ({ makeUser, apiAs, inbox }) => {
    const user = await makeUser({ plan: "pro" })
    const api = await apiAs(user)
    expect((await api.post("billing/cancel")).status()).toBe(200)
    const mail = await inbox.waitFor(user.email, "plan-canceled")
    expectWellFormed(mail)
    const until = new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", day: "numeric", month: "long", year: "numeric" }).format(new Date((await userRow(user.id)).plan_expires_at!))
    expect(mail.html).toContain(until)
    await api.post("billing/cancel")
    await new Promise((r) => setTimeout(r, 2_000))
    expect((await inbox.all(user.email)).filter((m) => m.kind === "plan-canceled")).toHaveLength(1)
  })

  test("MAIL-007 Paket berakhir, turun ke Gratis @P0", async ({ makeUser, inbox }) => {
    const user = await makeUser({ plan: "pro", planExpiresAt: new Date(Date.now() - 5 * DAY) })
    runSweep("storage-retention")
    const mail = await inbox.waitFor(user.email, "plan-ended")
    expectWellFormed(mail)
    expect(mail.html).toMatch(/Pro/)
    expect(mail.html).toMatch(/Gratis/)
    runSweep("storage-retention")
    await new Promise((r) => setTimeout(r, 2_000))
    expect((await inbox.all(user.email)).filter((m) => m.kind === "plan-ended")).toHaveLength(1)
  })

  test("MAIL-008 File akan dihapus besok @P0", async ({ makeUser, inbox }) => {
    const user = await makeUser({ storagePurgeAt: new Date(Date.now() + 20 * 3_600_000) })
    await sql(
      `insert into attachments (user_id, filename, mime_type, size_bytes, storage_key, extraction_status)
       values ($1, 'kontrak.pdf', 'application/pdf', 601, $2, 'skipped')`,
      [user.id, `e2e/${user.id}/kontrak.pdf`]
    )
    await fetch(`${URLS.mail}/s3/satsy-e2e/e2e/${user.id}/kontrak.pdf`, { method: "PUT", body: readFileSync("fixtures/invoice.pdf") })
    runSweep("storage-retention")
    const mail = await inbox.waitFor(user.email, "storage-purge-final")
    expectWellFormed(mail)
    expect(linksIn(mail)).toContain(`${URLS.web}/file`)
    runSweep("storage-retention")
    await new Promise((r) => setTimeout(r, 2_000))
    expect((await inbox.all(user.email)).filter((m) => m.kind === "storage-purge-final")).toHaveLength(1)
  })

  test("MAIL-009 WhatsApp Satsy terputus @P1", async ({ makeUser, apiAs, inbox }) => {
    const user = await makeUser({ plan: "pro" })
    const telegramOnly = await makeUser()
    const offer = await (await (await apiAs(user)).post("channels/whatsapp/link-code")).json()
    expect(redeemLinkCode(offer.code, "whatsapp", `62813${Date.now() % 1e7}@c.us`).ok).toBe(true)
    const setStatus = (status: string) => fetch(`${URLS.mail}/waha/_e2e/status`, { method: "POST", body: JSON.stringify({ status }) })
    try {
      await setStatus("WORKING")
      checkWhatsAppOutage()
      await setStatus("FAILED")
      const start = new Date()
      checkWhatsAppOutage(start)
      // Not yet: a short blip is not worth an email.
      await inbox.expectNone(user.email, "whatsapp-disconnected", 2_000)
      checkWhatsAppOutage(new Date(start.getTime() + 16 * 60_000))
      const mail = await inbox.waitFor(user.email, "whatsapp-disconnected")
      expectWellFormed(mail)
      checkWhatsAppOutage(new Date(start.getTime() + 21 * 60_000))
      await new Promise((r) => setTimeout(r, 2_000))
      expect((await inbox.all(user.email)).filter((m) => m.kind === "whatsapp-disconnected")).toHaveLength(1)
      expect((await inbox.all(telegramOnly.email)).filter((m) => m.kind === "whatsapp-disconnected")).toHaveLength(0)
    } finally {
      await setStatus("WORKING")
      checkWhatsAppOutage()
    }
  })

  test("MAIL-010 Google Calendar terputus @P1", async ({ user, apiAs, inbox }) => {
    test.info().annotations.push({ type: "network", description: "Memanggil token endpoint Google sungguhan dengan token palsu." })
    await sql(
      `insert into calendar_connections (user_id, provider_account_id, provider_account_email, encrypted_refresh_token, granted_scopes, status)
       values ($1, 'g-mail', 'qa.calendar@gmail.test', $2, $3, 'active')`,
      [user.id, encryptCalendarToken("1//e2e-revoked"), ["https://www.googleapis.com/auth/calendar.readonly"]]
    )
    const api = await apiAs(user)
    await api.post("calendar/sync")
    const mail = await inbox.waitFor(user.email, "calendar-needs-reauth")
    expectWellFormed(mail)
    await api.post("calendar/sync")
    await new Promise((r) => setTimeout(r, 2_000))
    expect((await inbox.all(user.email)).filter((m) => m.kind === "calendar-needs-reauth")).toHaveLength(1)
  })

  test("MAIL-011 Salinan data diunduh @P0", async ({ user, apiAs, inbox }) => {
    const response = await (await apiAs(user)).get("users/data-export", { params: { format: "json" } })
    expect(response.status()).toBe(200)
    const mail = await inbox.waitFor(user.email, "data-exported")
    expectWellFormed(mail)
    expect(linksIn(mail)).toContain(`${URLS.web}/data-privasi`)
  })

  test("MAIL-012 Akun dihapus @P0", async ({ user, apiAs, inbox }) => {
    expect((await (await apiAs(user)).delete("users/account", { data: { confirmation: "HAPUS AKUN" } })).status()).toBeLessThan(300)
    const mail = await inbox.waitFor(user.email, "account-deleted")
    expectWellFormed(mail)
  })
})
