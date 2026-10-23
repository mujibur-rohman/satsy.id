import { test, expect } from "../support/fixtures.ts"
import { sql } from "../support/db.ts"
import { URLS } from "../support/env.ts"
import { createItem, getItem, hoursFromNow, listItems } from "../support/seed.ts"
import { jakartaAt, pickDate, pickTime, toast, wallClock } from "../support/ui.ts"
import type { Page } from "@playwright/test"

/** Sheet "03 Dashboard". */

/** Later today in Jakarta, never past 23:58 — a run near midnight still gets "today". */
function laterToday(minutes = 20): Date {
  const end = jakartaAt(0, 23, 58)
  const at = new Date(Math.ceil((Date.now() + minutes * 60_000) / 60_000) * 60_000)
  return at < end ? at : end
}

function expectedGreeting(date = new Date(), timeZone = "Asia/Jakarta") {
  const hour = Number(wallClock(date, timeZone).hour)
  return hour < 11 ? "Selamat pagi" : hour < 15 ? "Selamat siang" : hour < 18 ? "Selamat sore" : "Selamat malam"
}

const summary = (page: Page) => page.getByRole("region", { name: "Ringkasan dashboard" })

test.describe("03 Dashboard", () => {
  test("DASH-001 Ringkasan hari ini @P0", async ({ page, makeUser, signIn, apiAs }) => {
    const user = await makeUser({ displayName: "Rina Putri" })
    await signIn(user)
    const api = await apiAs(user)
    await createItem(api, { kind: "reminder", title: "Telepon klien", dueAt: laterToday().toISOString(), priority: 1 })
    await createItem(api, { kind: "reminder", title: "Bayar listrik", dueAt: hoursFromNow(30) })
    await createItem(api, { kind: "task", title: "Kirim invoice", dueAt: laterToday(25).toISOString() })
    const doing = await createItem(api, { kind: "task", title: "Desain ulang" })
    await api.patch(`items/${doing.id}`, { data: { status: "in_progress" } })
    const finished = await createItem(api, { kind: "reminder", title: "Sudah tadi", dueAt: laterToday(5).toISOString() })
    await api.post(`items/${finished.id}/complete`)

    await page.goto("/dashboard")
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(`${expectedGreeting()}, Rina.`)
    const today = new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(new Date())
    await expect(page.getByRole("main")).toContainText(today)

    // Today: 2 open (reminder + task) and 1 done → "1 dari 3 selesai".
    await expect(summary(page)).toContainText(/Ritme\s*hari\s*ini\s*1\s*dari\s*3\s*selesai/)
    await expect(summary(page)).toContainText(/2\s*agenda\s*tersisa\s*hari\s*ini/)
    await expect(summary(page)).toContainText(/Pengingat\s*belum\s*selesai\s*2\s*pengingat/)
    await expect(summary(page)).toContainText("1 prioritas tinggi")
    await expect(summary(page)).toContainText(/Pekerjaan\s*aktif\s*2\s*tugas\s*belum\s*selesai/)
    await expect(summary(page)).toContainText("1 sedang dikerjakan")
  })

  test("DASH-002 Tab agenda @P1", async ({ page, user, apiAs }) => {
    const api = await apiAs(user)
    await createItem(api, { kind: "reminder", title: "Penting sekali", dueAt: hoursFromNow(30), priority: 1 })
    await createItem(api, { kind: "reminder", title: "Biasa saja", dueAt: laterToday().toISOString(), priority: 3 })
    await createItem(api, { kind: "task", title: "Tugas A", dueAt: hoursFromNow(50) })
    await createItem(api, { kind: "task", title: "Tugas B", dueAt: hoursFromNow(26) })
    await createItem(api, { kind: "event", title: "Rapat", dueAt: hoursFromNow(28), endsAt: hoursFromNow(29) })

    await page.goto("/dashboard")
    const tab = (name: RegExp) => page.getByRole("tab", { name })
    const panel = () => page.getByRole("tabpanel")

    await tab(/^Semua agenda/).click()
    await expect(panel()).toContainText("Biasa saja")
    await expect(panel()).not.toContainText("Penting sekali")

    await tab(/^Pengingat prioritas/).click()
    await expect(panel()).toContainText("Penting sekali")
    await expect(panel()).not.toContainText("Biasa saja")
    await expect(panel()).not.toContainText("Tugas A")

    await tab(/^Tugas aktif/).click()
    await expect(panel()).toContainText("Tugas A")
    await expect(panel()).toContainText("Tugas B")
    await expect(panel()).not.toContainText("Rapat")
    // Sorted by time: B (26h) before A (50h).
    const text = await panel().innerText()
    expect(text.indexOf("Tugas B")).toBeLessThan(text.indexOf("Tugas A"))

    await tab(/^Acara mendatang/).click()
    await expect(panel()).toContainText("Rapat")
    await expect(panel()).not.toContainText("Tugas")
  })

  test("DASH-003 Tambah pengingat dari dashboard @P0", async ({ page, user, apiAs }) => {
    await page.goto("/dashboard")
    await page.getByRole("main").getByRole("button", { name: "Tambah pengingat" }).first().click()
    const dialog = page.getByRole("dialog", { name: "Pengingat baru" })
    await dialog.getByRole("textbox", { name: "Ingatkan tentang apa?" }).fill("Bayar listrik")
    const at = jakartaAt(1, 9, 0)
    await pickDate(page, dialog.getByRole("button", { name: "Tanggal dan jam" }), at)
    await pickTime(page, dialog, "09", "00")
    await dialog.getByRole("button", { name: "Simpan pengingat" }).click()
    await expect(dialog).toBeHidden()

    await page.reload()
    await page.getByRole("tab", { name: /^Pengingat prioritas/ }).waitFor()
    const [item] = (await listItems(await apiAs(user), { kind: "reminder" })).data
    expect(item.title).toBe("Bayar listrik")
    expect(item.dueAt).toBe(at.toISOString())
    await page.goto("/pengingat")
    await expect(page.getByRole("tabpanel")).toContainText("Bayar listrik")
  })

  test("DASH-004 Tambah tugas dari dashboard @P0", async ({ page, user, apiAs }) => {
    await page.goto("/dashboard")
    await page.getByRole("main").getByRole("button", { name: "Tambah tugas" }).click()
    const dialog = page.getByRole("dialog", { name: "Tugas baru" })
    await dialog.getByRole("textbox", { name: "Nama tugas" }).fill("Revisi proposal")
    await dialog.getByRole("button", { name: "Simpan tugas" }).click()
    await expect(dialog).toBeHidden()

    await expect(page.getByRole("region", { name: "Perlu tindakan" })).toContainText("Revisi proposal")
    const [task] = (await listItems(await apiAs(user), { kind: "task" })).data
    expect(task.status).toBe("active")
    await page.goto("/tugas")
    await expect(page.getByRole("region", { name: "Belum dimulai" })).toContainText("Revisi proposal")
  })

  test("DASH-005 Aksi cepat agenda @P0", async ({ page, user, apiAs }) => {
    const api = await apiAs(user)
    // High priority, so it stays on the "Pengingat prioritas" tab whatever the
    // hour: snoozing near midnight would otherwise push it out of "today".
    const item = await createItem(api, { kind: "reminder", title: "Ambil jahitan", dueAt: hoursFromNow(3), priority: 1 })
    await page.goto("/dashboard")
    await page.getByRole("tab", { name: /^Pengingat prioritas/ }).click()
    const panel = page.getByRole("tabpanel")
    await expect(panel).toContainText("Ambil jahitan")
    const act = async (action: string) => {
      await panel.getByRole("button", { name: /^Aksi/ }).first().click()
      await page.getByRole("menuitem", { name: action }).click()
    }

    // Snooze 15 minutes.
    await act("Tunda jadwal")
    await page.getByRole("alertdialog").getByRole("button", { name: "Tunda jadwal" }).click()
    await expect(toast(page, "Pengingat ditunda")).toBeVisible()
    await expect.poll(async () => (await getItem(api, item.id))?.status).toBe("snoozed")

    // Edit: rename.
    await act("Edit pengingat")
    const dialog = page.getByRole("dialog", { name: "Edit pengingat" })
    await dialog.getByRole("textbox", { name: "Ingatkan tentang apa?" }).fill("Ambil jahitan baju")
    await dialog.getByRole("button", { name: "Simpan pengingat" }).click()
    await expect(dialog).toBeHidden()
    await expect.poll(async () => (await getItem(api, item.id))?.title).toBe("Ambil jahitan baju")

    // Delete, then undo.
    await act("Hapus pengingat")
    await page.getByRole("alertdialog").getByRole("button", { name: "Hapus pengingat" }).click()
    await expect(toast(page, "Pengingat dihapus")).toBeVisible()
    await expect.poll(async () => getItem(api, item.id)).toBeNull()
    await page.getByRole("region", { name: /Notifications/ }).getByRole("button", { name: "Urungkan" }).click()
    await expect.poll(async () => (await getItem(api, item.id))?.title).toBe("Ambil jahitan baju")

    // Mark done: the count goes down.
    await act("Tandai selesai")
    const confirm = page.getByRole("alertdialog", { name: "Tandai selesai?" })
    if (await confirm.isVisible()) await confirm.getByRole("button", { name: "Tandai selesai" }).click()
    await expect.poll(async () => (await getItem(api, item.id))?.status).toBe("done")
    await expect(summary(page)).toContainText(/Pengingat\s*belum\s*selesai\s*0\s*pengingat/)
  })

  test("DASH-006 Agenda lewat waktu @P1", async ({ page, user }) => {
    // The API refuses new reminders in the past, so this is one that was made
    // earlier and has since gone overdue.
    await sql("insert into items (user_id, kind, title, status, due_at) values ($1, 'reminder', 'Kemarin lupa', 'active', $2)", [user.id, jakartaAt(-1, 10)])
    await page.goto("/dashboard")
    await expect(page.getByText("Masih perlu perhatian", { exact: true })).toBeVisible()
    await expect(page.getByText("1 agenda sebelumnya belum selesai.")).toBeVisible()
    await expect(page.getByRole("main").getByText("Kemarin lupa")).toBeVisible()
    // Not counted as today's work, and not done.
    await expect(summary(page)).toContainText(/0\s*dari\s*0\s*selesai/)
    await expect(page.getByRole("tabpanel")).not.toContainText("Kemarin lupa")
  })

  test("DASH-007 Navigasi sidebar dan badge @P1", async ({ page, user }) => {
    // 120 open reminders straight into the table: the badge caps at 99+.
    await sql(
      `insert into items (user_id, kind, title, status, due_at)
       select $1, 'reminder', 'Massal ' || g, 'active', now() + (g || ' hours')::interval from generate_series(1, 120) g`,
      [user.id]
    )
    await page.goto("/dashboard")
    const nav = page.getByRole("link", { name: "Pengingat", exact: true }).locator("xpath=ancestor::li[1]")
    await expect(nav).toContainText("99+")
    await expect(page.getByLabel("Paket Gratis")).toBeVisible()

    for (const [name, path] of [
      ["Hari Ini", "/dashboard"], ["Pengingat", "/pengingat"], ["Manajemen Tugas", "/tugas"], ["Catatan", "/catatan"],
      ["Acara", "/acara"], ["Keuangan", "/keuangan"], ["Manajemen File", "/file"], ["Energy", "/pengaturan/energy"],
      ["Riwayat", "/riwayat"], ["Langganan", "/langganan"],
    ] as const) {
      await page.getByRole("link", { name, exact: true }).first().click()
      await expect(page).toHaveURL(`${URLS.web}${path}`)
      await expect(page.getByRole("link", { name, exact: true }).first()).toHaveAttribute("data-active")
    }

    const settings = page.getByRole("button", { name: "Pengaturan" })
    await settings.click()
    await expect(settings).toHaveAttribute("aria-expanded", "true")
    await expect(page.locator("#settings-submenu")).toBeVisible()
    await settings.click()
    await expect(settings).toHaveAttribute("aria-expanded", "false")
  })

  test("DASH-008 Empty state @P2", async ({ page, user }) => {
    await page.goto("/dashboard")
    await expect(page.getByText("Ada ruang untuk bernapas")).toBeVisible()
    await expect(page.getByRole("tabpanel").getByRole("button", { name: "Tambah pengingat" })).toBeVisible()
    await expect(page.getByRole("region", { name: "Perlu tindakan" })).toContainText("Belum ada tugas di sini.")
    // Nothing spills sideways.
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    expect(overflow).toBeLessThanOrEqual(0)
  })

  test("DASH-009 Partial API failure @P1", async ({ page, user, apiAs }) => {
    await createItem(await apiAs(user), { kind: "reminder", title: "Muncul setelah retry", dueAt: laterToday().toISOString() })
    let fail = true
    await page.route(/\/api\/v1\/items\?/, (route) =>
      fail ? route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ statusCode: 503, message: "down" }) }) : route.fallback()
    )
    await page.goto("/dashboard")
    await expect(page.getByRole("tabpanel").getByRole("heading", { name: "Agenda belum bisa dimuat" })).toBeVisible({ timeout: 30_000 })
    // The rest of the page is still usable.
    await expect(page.getByRole("heading", { name: "Catatan cepat" })).toBeVisible()
    await expect(page.getByRole("textbox", { name: "Isi catatan cepat" })).toBeEditable()

    fail = false
    await page.getByRole("button", { name: "Coba lagi" }).first().click()
    await expect(page.getByRole("tabpanel")).toContainText("Muncul setelah retry")
  })

  test("DASH-010 Timezone dashboard @P0", async ({ page, makeUser, signIn, apiAs }) => {
    // The browser runs in Jakarta; the account lives in New York.
    const zone = "America/New_York"
    const user = await makeUser({ timezone: zone })
    await signIn(user)
    const api = await apiAs(user)
    const nyNow = wallClock(new Date(), zone)
    // An hour from now — "today" in New York. Skipped if New York is about to roll over.
    const soon = new Date(Math.ceil((Date.now() + 60 * 60_000) / 60_000) * 60_000)
    test.skip(wallClock(soon, zone).ymd !== nyNow.ymd, "New York is within an hour of midnight")
    await createItem(api, { kind: "reminder", title: "Agenda New York", dueAt: soon.toISOString() })

    await page.goto("/dashboard")
    const nyDate = new Intl.DateTimeFormat("id-ID", { timeZone: zone, weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(new Date())
    await expect(page.getByRole("main")).toContainText(nyDate)
    await expect(page.getByRole("main")).toContainText(zone)
    await expect(page.getByRole("heading", { level: 1 })).toContainText(expectedGreeting(new Date(), zone))
    await expect(page.getByRole("tabpanel")).toContainText("Agenda New York")
    const hhmm = `${wallClock(soon, zone).hour}.${wallClock(soon, zone).minute}`
    await expect(page.getByRole("tabpanel")).toContainText(hhmm)
  })
})
