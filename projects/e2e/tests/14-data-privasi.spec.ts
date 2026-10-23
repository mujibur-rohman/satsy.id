import { readFileSync } from "node:fs"
import { test, expect } from "../support/fixtures.ts"
import { redeemLinkCode } from "../support/backend.ts"
import { sql } from "../support/db.ts"
import { URLS } from "../support/env.ts"
import { SESSION_COOKIE, mintSessionToken } from "../support/session.ts"
import { createItem, hoursFromNow } from "../support/seed.ts"
import type { APIRequestContext, Page } from "@playwright/test"

/** Sheet "14 Data & Privasi". */

async function download(page: Page, button: string) {
  const downloading = page.waitForEvent("download")
  await page.getByRole("button", { name: button }).click()
  const file = await downloading
  return { name: file.suggestedFilename(), text: readFileSync((await file.path())!, "utf8") }
}

/** A user with a bit of everything, including a stored file and a share link. */
async function fillAccount(api: APIRequestContext, userId: string) {
  await createItem(api, { kind: "task", title: "Tugas ✨ ñ\nbaris dua", body: 'kutip "ganda", koma' })
  await createItem(api, { kind: "reminder", title: "=HYPERLINK(\"http://evil\")", dueAt: hoursFromNow(5) })
  await api.post("memories", { data: { title: "Catatan pribadi", content: "isi rahasia" } })
  await api.post("finance/transactions", { data: { type: "expense", amountIdr: 12345, occurredAt: new Date().toISOString(), merchant: "Kopi" } })
  const offer = await (await api.post("channels/telegram/link-code")).json()
  redeemLinkCode(offer.code, "telegram", `tg-priv-${userId.slice(0, 8)}`)
  // A stored file, through the real upload path.
  const key = `e2e/${userId}/arsip.pdf`
  await fetch(`${URLS.mail}/s3/satsy-e2e/${key}`, { method: "PUT", body: readFileSync("fixtures/invoice.pdf") })
  const [file] = await sql<{ id: string }>(
    `insert into attachments (user_id, filename, mime_type, size_bytes, storage_key, extraction_status)
     values ($1, 'arsip.pdf', 'application/pdf', 601, $2, 'skipped') returning id`,
    [userId, key]
  )
  const share = await (await api.post(`attachments/${file.id}/share`)).json()
  return { key, token: new URL(share.url ?? share.shareUrl).pathname.split("/").at(-1)! }
}

async function openDelete(page: Page) {
  await page.goto("/data-privasi")
  await page.getByRole("button", { name: "Hapus akun" }).click()
  await page.getByRole("alertdialog").getByRole("button", { name: "Lanjutkan" }).click()
  const dialog = page.getByRole("dialog", { name: "Konfirmasi penghapusan akun" })
  await expect(dialog).toBeVisible()
  return dialog
}

test.describe("14 Data & Privasi", () => {
  test("PRIV-001 Informasi privasi @P2", async ({ page, user }) => {
    await page.goto("/data-privasi")
    const main = page.getByRole("main")
    for (const heading of ["Cara Satsy memproses data", "Layanan yang memproses data", "Penyimpanan dan retensi", "Ekspor data", "Hapus akun"]) {
      await expect(main.getByRole("heading", { name: heading, level: 2 })).toBeVisible()
    }
    for (const text of ["Terenkripsi", "Milikmu", "Pemrosesan dengan AI", "Tautan berbagi file", "tidak digunakan Satsy untuk melatih model AI"]) {
      await expect(main).toContainText(text)
    }
    await main.getByRole("link", { name: "Kelola tautan file" }).click()
    await expect(page).toHaveURL(/\/file$/)
  })

  test("PRIV-002 Ekspor JSON @P0", async ({ page, user, apiAs, makeUser, inbox }) => {
    const api = await apiAs(user)
    await fillAccount(api, user.id)
    const stranger = await makeUser({ displayName: "Orang Lain" })
    await (await apiAs(stranger)).post("memories", { data: { title: "Punya orang lain", content: "bukan milikmu" } })

    await page.goto("/data-privasi")
    const { name, text } = await download(page, "Unduh JSON")
    expect(name).toMatch(/\.json$/)
    const data = JSON.parse(text)
    const flat = JSON.stringify(data)
    expect(flat).toContain(user.email)
    expect(flat).toContain("Catatan pribadi")
    expect(flat).toContain("Kopi")
    expect(flat).toContain("arsip.pdf")
    // Nothing secret, nothing of anybody else.
    for (const secret of ["encrypted_refresh_token", "encryptedRefreshToken", "share_token", "shareToken", "storage_key", "storageKey", "google_sub", "googleSub", "Punya orang lain", stranger.email]) {
      expect(flat, `export must not contain ${secret}`).not.toContain(secret)
    }
    // PDP receipt: an email says a copy was taken.
    await inbox.waitFor(user.email, "data-exported")
  })

  test("PRIV-003 Ekspor CSV item @P0", async ({ page, user, apiAs }) => {
    await fillAccount(await apiAs(user), user.id)
    await page.goto("/data-privasi")
    const { name, text } = await download(page, "Unduh CSV")
    expect(name).toMatch(/\.csv$/)
    // Multi-line, quotes and unicode survive as one quoted field.
    expect(text).toContain('"Tugas ✨ ñ\nbaris dua"')
    expect(text).toContain('"kutip ""ganda"", koma"')
    // A title that starts with "=" must not run as a spreadsheet formula.
    expect(text, "CSV injection: sel diawali = harus dinetralkan").not.toMatch(/(^|,)"?=HYPERLINK/m)
    expect(text).not.toContain("Catatan pribadi")
  })

  test("PRIV-004 Ekspor saat data kosong @P2", async ({ page, user }) => {
    await page.goto("/data-privasi")
    const json = await download(page, "Unduh JSON")
    expect(() => JSON.parse(json.text)).not.toThrow()
    const csv = await download(page, "Unduh CSV")
    const lines = csv.text.trim().split(/\r?\n/)
    expect(lines).toHaveLength(1)
    expect(lines[0]).toMatch(/,/)
  })

  test("PRIV-005 Frasa konfirmasi hapus @P0", async ({ page, makeUser, signIn }) => {
    for (const [locale, phrase] of [["id-ID", "HAPUS AKUN"], ["en-US", "DELETE ACCOUNT"]] as const) {
      const user = await makeUser({ locale })
      await signIn(user)
      await page.goto("/data-privasi")
      await page.getByRole("button", { name: locale === "id-ID" ? "Hapus akun" : "Delete account" }).click()
      await page.getByRole("alertdialog").getByRole("button", { name: locale === "id-ID" ? "Lanjutkan" : "Continue" }).click()
      const dialog = page.getByRole("dialog")
      const input = dialog.getByRole("textbox")
      const confirm = dialog.getByRole("button", { name: locale === "id-ID" ? "Hapus permanen" : "Delete permanently" })
      for (const wrong of [phrase.toLowerCase(), `${phrase} `.slice(0, -2), "HAPUS", "DELETE ACCOUNT!".slice(0, phrase.length - 1)]) {
        await input.fill(wrong)
        await expect(confirm, `"${wrong}" must not unlock`).toBeDisabled()
      }
      await input.fill(phrase)
      await expect(confirm).toBeEnabled()
      await dialog.getByRole("button", { name: locale === "id-ID" ? "Batal" : "Cancel" }).click()
    }
  })

  test("PRIV-006 Batalkan penghapusan @P1", async ({ page, user, apiAs }) => {
    await page.goto("/data-privasi")
    await page.getByRole("button", { name: "Hapus akun" }).click()
    await page.getByRole("alertdialog").getByRole("button", { name: "Batal" }).click()
    const dialog = await openDelete(page)
    await dialog.getByRole("textbox").fill("HAPUS AKUN")
    await dialog.getByRole("button", { name: "Batal" }).click()
    await expect(dialog).toBeHidden()
    expect(await sql("select 1 from users where id = $1 and deleted_at is null", [user.id])).toHaveLength(1)
    expect((await (await apiAs(user)).get("auth/me")).status()).toBe(200)
  })

  test("PRIV-007 Hapus akun permanen @P0", async ({ page, user, apiAs, inbox }) => {
    const api = await apiAs(user)
    const { key } = await fillAccount(api, user.id)
    const dialog = await openDelete(page)
    await dialog.getByRole("textbox").fill("HAPUS AKUN")
    await dialog.getByRole("button", { name: "Hapus permanen" }).click()
    await expect(page).toHaveURL(`${URLS.web}/`, { timeout: 20_000 })

    for (const table of ["items", "memories", "channel_links", "attachments", "financial_transactions", "energy_usage"]) {
      expect(await sql(`select 1 from ${table} where user_id = $1`, [user.id]), `${table} kosong`).toHaveLength(0)
    }
    const [row] = await sql<{ email: string; deleted_at: Date | null }>("select email, deleted_at from users where id = $1", [user.id])
    expect(row === undefined || (row.deleted_at !== null && row.email !== user.email)).toBe(true)
    expect((await fetch(`${URLS.mail}/s3/satsy-e2e/${key}`)).status).toBe(404)
    await inbox.waitFor(user.email, "account-deleted")
  })

  test("PRIV-008 Akses setelah dihapus @P0", async ({ page, user, apiAs, playwright }) => {
    const api = await apiAs(user)
    const { token } = await fillAccount(api, user.id)
    const oldCookie = mintSessionToken(user.id)
    expect((await api.delete("users/account", { data: { confirmation: "HAPUS AKUN" } })).status()).toBeLessThan(300)

    const old = await playwright.request.newContext({ baseURL: `${URLS.api}/`, extraHTTPHeaders: { cookie: `${SESSION_COOKIE}=${oldCookie}` } })
    for (const path of ["auth/me", "items", "memories", "attachments", "finance/transactions", "users/data-export?format=json"]) {
      expect((await old.get(path)).status(), path).toBe(401)
    }
    await old.dispose()
    expect((await fetch(`${URLS.api}/attachments/shared/${token}`)).status).toBe(404)
    await page.context().addCookies([{ name: SESSION_COOKIE, value: oldCookie, domain: "localhost", path: "/", httpOnly: true, sameSite: "Lax" }])
    await page.goto("/dashboard")
    await expect(page).toHaveURL(`${URLS.web}/`)
  })

  test("PRIV-009 Kegagalan hapus sebagian @P0", async ({ user, apiAs }) => {
    const api = await apiAs(user)
    const { key } = await fillAccount(api, user.id)
    // Only this user's objects fail to delete; parallel tests are unaffected.
    const toggle = (on: boolean) => fetch(`${URLS.mail}/s3/_e2e/fail-deletes`, { method: "POST", body: JSON.stringify({ prefix: `e2e/${user.id}/`, on }) })
    await toggle(true)
    let first: number
    try {
      first = (await api.delete("users/account", { data: { confirmation: "HAPUS AKUN" } })).status()
    } finally {
      await toggle(false)
    }
    const userLeft = (await sql("select 1 from users where id = $1 and deleted_at is null", [user.id])).length
    if (first >= 400) {
      // Refused honestly: the account is intact and a retry finishes the job.
      expect(userLeft).toBe(1)
      expect((await api.delete("users/account", { data: { confirmation: "HAPUS AKUN" } })).status()).toBeLessThan(300)
    } else {
      // Claimed success: then nothing of the account may be left behind,
      // apart from a stored object queued for a later clean-up.
      expect(userLeft).toBe(0)
      expect(await sql("select 1 from attachments where user_id = $1", [user.id])).toHaveLength(0)
    }
    await expect.poll(async () => (await fetch(`${URLS.mail}/s3/satsy-e2e/${key}`)).status, { timeout: 15_000, message: "file milik akun yang dihapus harus ikut terhapus dari storage" }).toBe(404)
  })
})
