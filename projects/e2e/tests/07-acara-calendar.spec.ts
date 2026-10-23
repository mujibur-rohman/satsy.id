import { test, expect, manual } from "../support/fixtures.ts"
import { encryptCalendarToken } from "../support/backend.ts"
import { sql } from "../support/db.ts"
import { createItem, getItem, listItems } from "../support/seed.ts"
import { choose, jakartaAt, pickDate, toast, wallClock } from "../support/ui.ts"
import type { Page } from "@playwright/test"

/** Sheet "07 Acara & Calendar". */

async function openNew(page: Page) {
  await page.goto("/acara")
  await page.getByRole("button", { name: "Tambah acara" }).first().click()
  const dialog = page.getByRole("dialog", { name: "Acara baru" })
  await expect(dialog).toBeVisible()
  return dialog
}

/** The hour/minute selects of the "Mulai" or "Selesai" row. */
async function setClock(page: Page, dialog: import("@playwright/test").Locator, row: "Mulai" | "Selesai", hh: string, mm = "00") {
  const group = dialog.getByRole("group").filter({ hasText: new RegExp(`^${row}`) })
  await choose(page, group.getByRole("combobox", { name: "Jam" }), hh)
  await choose(page, group.getByRole("combobox", { name: "Menit" }), mm)
}

/** Picks a day in the month grid so the side panel lists its events. */
async function openDay(page: Page, date: Date) {
  const day = String(wallClock(date).day).padStart(2, "0")
  const thisMonth = wallClock(new Date()).month === wallClock(date).month
  if (!thisMonth) await page.getByRole("button", { name: "Bulan berikutnya" }).click()
  // The date number drills into the day view; the empty part of the cell
  // selects the day for the side panel instead.
  const cell = page.getByRole("table", { name: "Month View" }).getByRole("cell", { name: day, exact: true }).last()
  const box = (await cell.boundingBox())!
  await page.mouse.click(box.x + box.width / 2, box.y + box.height - 4)
}

async function connectCalendar(userId: string, opts: { status?: string; write?: boolean } = {}) {
  const scopes = [opts.write ? "https://www.googleapis.com/auth/calendar.events" : "https://www.googleapis.com/auth/calendar.readonly"]
  await sql(
    `insert into calendar_connections (user_id, provider_account_id, provider_account_email, encrypted_refresh_token, granted_scopes, status, last_synced_at)
     values ($1, 'g-e2e', 'qa.calendar@gmail.test', $2, $3, $4, now() - interval '1 hour')`,
    // A refresh token Google has never issued: any call with it is refused.
    [userId, encryptCalendarToken("1//e2e-revoked-token"), scopes, opts.status ?? "active"]
  )
}

test.describe("07 Acara & Calendar", () => {
  test("CAL-001 Buat acara bertanggal @P0", async ({ page, user, apiAs }) => {
    const day = jakartaAt(1, 15)
    const dialog = await openNew(page)
    await dialog.getByRole("textbox", { name: "Nama acara" }).fill("Meeting vendor")
    await pickDate(page, dialog.getByRole("button", { name: "Tanggal", exact: true }), day)
    await setClock(page, dialog, "Mulai", "15")
    await setClock(page, dialog, "Selesai", "16")
    await dialog.getByRole("textbox", { name: "Kategori (opsional)" }).fill("Kerja")
    await dialog.getByRole("spinbutton", { name: "Ingatkan sebelum mulai (opsional)" }).fill("15")
    await dialog.getByRole("textbox", { name: "Catatan (opsional)" }).fill("Zoom: link")
    await dialog.getByRole("button", { name: "Simpan acara" }).click()
    await expect(dialog).toBeHidden()

    const [event] = (await listItems(await apiAs(user), { kind: "event" })).data
    expect(event.title).toBe("Meeting vendor")
    expect(event.dueAt).toBe(jakartaAt(1, 15).toISOString())
    expect(event.endsAt).toBe(jakartaAt(1, 16).toISOString())
    expect(new Date(event.endsAt!).getTime()).toBeGreaterThan(new Date(event.dueAt!).getTime())
    expect(event.leadMinutes).toBe(15)
    expect(event.body).toBe("Zoom: link")
    expect(event.tags.map((t) => t.toLowerCase())).toContain("kerja")

    await expect(page.getByRole("table", { name: "Month View" })).toContainText("Meeting vendor")
    await page.getByRole("group", { name: "Tampilan kalender" }).getByRole("button", { name: "Agenda" }).click()
    await expect(page.getByRole("region", { name: "Kalender acara" })).toContainText(/15:00\s*–\s*16:00/)
  })

  test("CAL-002 Acara sepanjang hari @P1", async ({ page, user, apiAs }) => {
    const day = jakartaAt(2, 12)
    const dialog = await openNew(page)
    await dialog.getByRole("textbox", { name: "Nama acara" }).fill("Cuti")
    await dialog.getByRole("button", { name: "Sepanjang hari" }).click()
    await pickDate(page, dialog.getByRole("button", { name: /^Tanggal/ }).first(), day)
    await dialog.getByRole("button", { name: "Simpan acara" }).click()
    await expect(dialog).toBeHidden()

    const [event] = (await listItems(await apiAs(user), { kind: "event" })).data
    expect(event).toMatchObject({ title: "Cuti" })
    expect((event as unknown as { allDay: boolean }).allDay).toBe(true)
    // Stored as that calendar day in the account's zone, not shifted by UTC.
    expect(wallClock(new Date(event.dueAt!)).ymd).toBe(wallClock(day).ymd)
    await page.getByRole("group", { name: "Tampilan kalender" }).getByRole("button", { name: "Agenda" }).click()
    const row = page.getByRole("region", { name: "Kalender acara" }).getByRole("row").filter({ hasText: "Cuti" })
    await expect(row).toContainText(/sepanjang hari|seharian|all day/i)
  })

  test("CAL-003 Validasi selesai sebelum mulai @P0", async ({ page, user, apiAs }) => {
    const dialog = await openNew(page)
    await dialog.getByRole("textbox", { name: "Nama acara" }).fill("Terbalik")
    await pickDate(page, dialog.getByRole("button", { name: "Tanggal", exact: true }), jakartaAt(1, 16))
    await setClock(page, dialog, "Mulai", "16")
    await setClock(page, dialog, "Selesai", "15")
    // The form either refuses, or says plainly it reads this as ending the next day.
    const saidNextDay = await dialog.getByText("Selesai keesokan harinya.").isVisible()
    await dialog.getByRole("button", { name: "Simpan acara" }).click()
    await page.waitForTimeout(1500)
    const saved = (await listItems(await apiAs(user), { kind: "event" })).data
    if (!saidNextDay) {
      expect(saved, "end before start must be refused").toHaveLength(0)
      return
    }
    expect(saved).toHaveLength(1)
    expect(new Date(saved[0].endsAt!).getTime()).toBeGreaterThan(new Date(saved[0].dueAt!).getTime())
    expect(saved[0].endsAt).toBe(jakartaAt(2, 15).toISOString())
  })

  test("CAL-004 Navigasi kalender @P1", async ({ page, user }) => {
    await page.goto("/acara")
    const region = page.getByRole("region", { name: "Kalender acara" })
    const heading = region.getByRole("heading", { level: 2 })
    const month = (d: Date) => new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", month: "long", year: "numeric" }).format(d)
    const now = new Date()
    const next = new Date(Date.UTC(wallClock(now).year, wallClock(now).month, 15))

    await expect(heading).toHaveText(month(now))
    await region.getByRole("button", { name: "Bulan berikutnya" }).click()
    await expect(heading).toHaveText(month(next))
    await region.getByRole("button", { name: "Bulan sebelumnya" }).click()
    await expect(heading).toHaveText(month(now))

    const views = page.getByRole("group", { name: "Tampilan kalender" })
    await views.getByRole("button", { name: "Minggu" }).click()
    await expect(views.getByRole("button", { name: "Minggu" })).toHaveAttribute("aria-pressed", "true")
    await region.getByRole("button", { name: "Minggu berikutnya" }).click()
    await region.getByRole("button", { name: "Kembali ke hari ini" }).click()
    await views.getByRole("button", { name: "Hari" }).click()
    const today = new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", day: "numeric", month: "long" }).format(now)
    await expect(heading).toContainText(today)
    await region.getByRole("button", { name: "Hari berikutnya" }).click()
    await expect(heading).not.toContainText(today)
    await region.getByRole("button", { name: "Kembali ke hari ini" }).click()
    await expect(heading).toContainText(today)
    await views.getByRole("button", { name: "Agenda" }).click()
    await expect(heading).toHaveText("30 hari ke depan")
  })

  test("CAL-005 Drag acara ke hari lain @P1", async ({ page, user, apiAs }) => {
    const api = await apiAs(user)
    const start = jakartaAt(1, 10)
    const event = await createItem(api, { kind: "event", title: "Geser aku", dueAt: start.toISOString(), endsAt: jakartaAt(1, 11).toISOString() })
    test.skip(wallClock(jakartaAt(2, 10)).month !== wallClock(start).month, "The target day falls in next month's grid")
    await page.goto("/acara")
    const chip = page.getByRole("table", { name: "Month View" }).getByText("Geser aku")
    const target = page.getByRole("table", { name: "Month View" }).getByRole("cell", { name: String(wallClock(jakartaAt(2, 10)).day).padStart(2, "0"), exact: true }).last()
    await expect(async () => {
      const { drag } = await import("../support/ui.ts")
      await drag(page, chip, target)
      await expect.poll(async () => (await getItem(api, event.id))?.dueAt, { timeout: 3_000 }).toBe(jakartaAt(2, 10).toISOString())
    }).toPass({ timeout: 20_000 })
    // Same length after the move.
    expect((await getItem(api, event.id))?.endsAt).toBe(jakartaAt(2, 11).toISOString())
  })

  test("CAL-006 Edit dan hapus acara @P0", async ({ page, user, apiAs }) => {
    const api = await apiAs(user)
    const day = jakartaAt(1, 13)
    const event = await createItem(api, { kind: "event", title: "Makan siang", dueAt: day.toISOString(), endsAt: jakartaAt(1, 14).toISOString() })
    await page.goto("/acara")
    await openDay(page, day)
    const panel = page.getByRole("complementary")

    await panel.getByRole("button", { name: "Aksi: Makan siang" }).click()
    await page.getByRole("menuitem", { name: "Edit acara" }).click()
    const dialog = page.getByRole("dialog", { name: "Edit acara" })
    await dialog.getByRole("textbox", { name: "Nama acara" }).fill("Makan siang tim")
    await dialog.getByRole("button", { name: "Simpan acara" }).click()
    await expect(dialog).toBeHidden()
    await expect.poll(async () => (await getItem(api, event.id))?.title).toBe("Makan siang tim")

    const confirm = page.getByRole("alertdialog", { name: "Hapus acara?" })
    await panel.getByRole("button", { name: "Aksi: Makan siang tim" }).click()
    await page.getByRole("menuitem", { name: "Hapus acara" }).click()
    await confirm.getByRole("button", { name: "Batal" }).click()
    await expect(confirm).toBeHidden()
    expect(await getItem(api, event.id)).not.toBeNull()

    await panel.getByRole("button", { name: "Aksi: Makan siang tim" }).click()
    await page.getByRole("menuitem", { name: "Hapus acara" }).click()
    await confirm.getByRole("button", { name: "Hapus acara" }).click()
    await expect.poll(async () => getItem(api, event.id)).toBeNull()
    await expect(page.getByRole("table", { name: "Month View" })).not.toContainText("Makan siang tim")
  })

  manual("CAL-007", "Connect Google read-only", "Butuh akun Google dan layar consent sungguhan.")
  manual("CAL-008", "Upgrade two-way sync", "Butuh akun Google dan layar consent sungguhan.")
  manual("CAL-009", "Sync now dua arah", "Butuh Google Calendar sungguhan berisi perubahan.")

  test("CAL-010 Token expired/revoked @P0", async ({ page, user, apiAs, inbox }) => {
    test.info().annotations.push({ type: "network", description: "Memanggil token endpoint Google sungguhan dengan token palsu (ditolak invalid_grant)." })
    const api = await apiAs(user)
    const local = await createItem(api, { kind: "event", title: "Acara lokal", dueAt: jakartaAt(1, 9).toISOString(), endsAt: jakartaAt(1, 10).toISOString() })
    await connectCalendar(user.id)
    await page.goto("/pengaturan/koneksi")
    await expect(page.getByText("qa.calendar@gmail.test")).toBeVisible()

    const [sync] = await Promise.all([
      page.waitForResponse((r) => r.url().endsWith("/calendar/sync")),
      page.getByRole("button", { name: "Sinkronkan sekarang" }).click(),
    ])
    const firstStatus = sync.status()
    await expect.poll(async () => (await sql<{ status: string }>("select status from calendar_connections where user_id = $1", [user.id]))[0].status, { timeout: 20_000 }).toBe("needs_reauth")
    // The local event is untouched, and the user is told to reconnect, by email too.
    expect((await getItem(api, local.id))?.title).toBe("Acara lokal")
    await inbox.waitFor(user.email, "calendar-needs-reauth")
    await page.reload()
    await expect(page.getByRole("link", { name: /Hubungkan (ulang|lagi)|Hubungkan Google Calendar/ })).toBeVisible()
    // And the click that found out did not end in a generic server error.
    expect(firstStatus, "Sinkronkan sekarang dengan token dicabut harus memberi pesan hubungkan ulang, bukan 500").toBeLessThan(500)
  })

  manual("CAL-011", "Webhook duplikat/out-of-order", "Butuh notifikasi push Google dengan channel token asli; diuji di unit test API.")

  test("CAL-012 Disconnect Calendar @P1", async ({ page, user, apiAs }) => {
    const api = await apiAs(user)
    const local = await createItem(api, { kind: "event", title: "Tetap ada", dueAt: jakartaAt(1, 9).toISOString(), endsAt: jakartaAt(1, 10).toISOString() })
    await connectCalendar(user.id)
    await page.goto("/pengaturan/koneksi")
    await page.getByRole("button", { name: "Putuskan koneksi" }).click()
    const confirm = page.getByRole("alertdialog")
    if (await confirm.isVisible().catch(() => false)) await confirm.getByRole("button", { name: /Putuskan/ }).click()

    await expect(page.getByRole("link", { name: "Hubungkan Google Calendar" })).toBeVisible()
    const [row] = await sql<{ status: string; encrypted_refresh_token: string }>("select status, encrypted_refresh_token from calendar_connections where user_id = $1", [user.id])
    expect(row === undefined || row.status === "disconnected").toBe(true)
    if (row) expect(row.encrypted_refresh_token).not.toMatch(/^v1\./)
    expect((await getItem(api, local.id))?.title).toBe("Tetap ada")
  })

  test("CAL-013 Konflik jadwal @P1", async ({ page, user, apiAs }) => {
    const api = await apiAs(user)
    await createItem(api, { kind: "event", title: "Rapat A", dueAt: jakartaAt(1, 15).toISOString(), endsAt: jakartaAt(1, 16).toISOString() })
    const dialog = await openNew(page)
    await dialog.getByRole("textbox", { name: "Nama acara" }).fill("Rapat B")
    await pickDate(page, dialog.getByRole("button", { name: "Tanggal", exact: true }), jakartaAt(1, 15))
    await setClock(page, dialog, "Mulai", "15", "30")
    await setClock(page, dialog, "Selesai", "16", "30")
    await dialog.getByRole("button", { name: "Simpan acara" }).click()
    // Saved, but the overlap is said out loud.
    await expect(toast(page, /tersimpan, tetapi waktunya bentrok/)).toBeVisible()
    await expect(page.getByRole("region", { name: /Notifications/ })).toContainText("Rapat A")
    expect((await listItems(api, { kind: "event" })).total).toBe(2)
  })
})
