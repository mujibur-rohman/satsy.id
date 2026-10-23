import { test, expect, manual } from "../support/fixtures.ts"
import { leadJob, reminderJob } from "../support/queues.ts"
import { createItem, getItem, hoursFromNow, listItems } from "../support/seed.ts"
import { jakartaAt, pickDate, pickTime, toast, wallClock } from "../support/ui.ts"

/** Sheet "04 Pengingat UI". */

const editor = (page: import("@playwright/test").Page, name = "Pengingat baru") => page.getByRole("dialog", { name })

async function openNew(page: import("@playwright/test").Page) {
  await page.goto("/pengingat")
  await page.getByRole("main").getByRole("button", { name: "Tambah pengingat" }).first().click()
  await expect(editor(page)).toBeVisible()
  return editor(page)
}

async function setWhen(page: import("@playwright/test").Page, dialog: import("@playwright/test").Locator, at: Date) {
  await pickDate(page, dialog.getByRole("button", { name: "Tanggal dan jam" }), at)
  const { hour, minute } = wallClock(at)
  await pickTime(page, dialog, hour, minute)
}

async function rowAction(page: import("@playwright/test").Page, title: string, action: string) {
  await page.getByRole("button", { name: `Aksi: ${title}` }).click()
  await page.getByRole("menuitem", { name: action }).click()
  // Completing asks first ("Tandai selesai?").
  if (action === "Tandai selesai") {
    await page.getByRole("alertdialog", { name: "Tandai selesai?" }).getByRole("button", { name: "Tandai selesai" }).click()
  }
}

test.describe("04 Pengingat UI", () => {
  test("REM-001 Buat pengingat sekali @P0", async ({ page, user, apiAs }) => {
    const api = await apiAs(user)
    const at = jakartaAt(1, 9, 0)
    const dialog = await openNew(page)
    await dialog.getByRole("textbox", { name: "Ingatkan tentang apa?" }).fill("Bayar listrik")
    await setWhen(page, dialog, at)
    await dialog.getByRole("button", { name: "15 menit" }).click()
    await expect(dialog.getByText("Kamu dapat dua pesan")).toBeVisible()
    await dialog.getByRole("textbox", { name: "Detail tambahan (opsional)" }).fill("ID pelanggan 1234")
    await dialog.getByRole("button", { name: "Simpan pengingat" }).click()
    await expect(editor(page)).toBeHidden()
    await expect(page.getByRole("listitem").filter({ hasText: "Bayar listrik" })).toBeVisible()

    const { data } = await listItems(api, { kind: "reminder" })
    expect(data).toHaveLength(1)
    const item = data[0]
    expect(item.dueAt).toBe(at.toISOString())
    expect(item.leadMinutes).toBe(15)
    expect(item.body).toBe("ID pelanggan 1234")
    expect(item.recurrence).toBeNull()

    // Scheduled: one on-time job, one heads-up 15 minutes before.
    expect((await reminderJob(item.id))?.runsAt.toISOString()).toBe(at.toISOString())
    expect((await leadJob(item.id))?.runsAt.toISOString()).toBe(new Date(at.getTime() - 15 * 60_000).toISOString())
  })

  test("REM-002 Validasi judul kosong @P1", async ({ page, user, apiAs }) => {
    const dialog = await openNew(page)
    await expect(dialog.getByRole("button", { name: "Simpan pengingat" })).toBeDisabled()
    await dialog.getByRole("textbox", { name: "Ingatkan tentang apa?" }).fill("   ")
    await expect(dialog.getByRole("button", { name: "Simpan pengingat" })).toBeDisabled()

    // The API refuses it too, for clients that skip the form.
    const api = await apiAs(user)
    const response = await api.post("items", { data: { kind: "reminder", title: "", dueAt: hoursFromNow(2) } })
    expect(response.status()).toBe(400)
    expect((await listItems(api, { kind: "reminder" })).total).toBe(0)
  })

  test("REM-003 Validasi waktu lampau @P0", async ({ page, user, apiAs }) => {
    const dialog = await openNew(page)
    await dialog.getByRole("textbox", { name: "Ingatkan tentang apa?" }).fill("Sudah lewat")
    await setWhen(page, dialog, jakartaAt(-1, 9, 0))
    await dialog.getByRole("button", { name: "Simpan pengingat" }).click()
    await expect(toast(page, "Pilih waktu pengingat yang belum lewat.")).toBeVisible()
    await expect(editor(page)).toBeVisible()
    expect((await listItems(await apiAs(user), { kind: "reminder" })).total).toBe(0)
  })

  test("REM-004 Lead lebih besar dari jarak waktu @P1", async ({ page, user, apiAs }) => {
    // Ten minutes from now, rounded up to the next whole minute.
    const at = new Date(Math.ceil((Date.now() + 10 * 60_000) / 60_000) * 60_000)
    const dialog = await openNew(page)
    await dialog.getByRole("textbox", { name: "Ingatkan tentang apa?" }).fill("Mepet")
    await setWhen(page, dialog, at)
    await dialog.getByRole("button", { name: "1 jam" }).click()
    await dialog.getByRole("button", { name: "Simpan pengingat" }).click()

    // Either refused, or saved without a heads-up scheduled in the past.
    const { data } = await listItems(await apiAs(user), { kind: "reminder" })
    if (data.length === 0) {
      await expect(editor(page)).toBeVisible()
      return
    }
    await expect(editor(page)).toBeHidden()
    const lead = await leadJob(data[0].id)
    if (lead) expect(lead.runsAt.getTime()).toBeGreaterThanOrEqual(Date.now() - 60_000)
    expect(await reminderJob(data[0].id)).not.toBeNull()
  })

  test("REM-005 Repeat harian @P0", async ({ page, user, apiAs }) => {
    const at = jakartaAt(1, 8, 0)
    const until = jakartaAt(7, 8, 0)
    const dialog = await openNew(page)
    await dialog.getByRole("textbox", { name: "Ingatkan tentang apa?" }).fill("Minum vitamin")
    await setWhen(page, dialog, at)
    await dialog.getByRole("button", { name: "Tiap hari" }).click()
    await pickDate(page, dialog.locator("#reminder-until"), until)
    await dialog.getByRole("button", { name: "Simpan pengingat" }).click()
    await expect(editor(page)).toBeHidden()

    const [item] = (await listItems(await apiAs(user), { kind: "reminder" })).data
    expect(item.recurrence).toMatch(/FREQ=DAILY/)
    // "Until the 7th" includes the 7th: the bound is the end of that day.
    expect(wallClock(new Date(item.recurrenceUntil!)).ymd).toBe(wallClock(until).ymd)
    expect((await reminderJob(item.id))?.runsAt.toISOString()).toBe(at.toISOString())
  })

  test("REM-006 Repeat mingguan multi-hari @P0", async ({ page, user, apiAs }) => {
    const at = jakartaAt(1, 7, 0)
    const dialog = await openNew(page)
    await dialog.getByRole("textbox", { name: "Ingatkan tentang apa?" }).fill("Olahraga pagi")
    await setWhen(page, dialog, at)
    await dialog.getByRole("button", { name: "Tiap minggu" }).click()
    const days = dialog.getByRole("group", { name: "Hari pengulangan" })
    // The start day comes preselected: press the wanted days first, then
    // release the rest (the group never lets the last day go).
    const wanted = ["Senin", "Rabu", "Jumat"]
    for (const day of wanted) {
      const button = days.getByRole("button", { name: new RegExp(day) })
      if ((await button.getAttribute("aria-pressed")) !== "true") await button.click()
    }
    for (const button of await days.getByRole("button").all()) {
      const name = (await button.getAttribute("aria-label")) ?? (await button.innerText())
      if (!wanted.some((d) => name.includes(d)) && (await button.getAttribute("aria-pressed")) === "true") await button.click()
    }
    await dialog.getByRole("button", { name: "Simpan pengingat" }).click()
    await expect(editor(page)).toBeHidden()

    const [item] = (await listItems(await apiAs(user), { kind: "reminder" })).data
    expect(item.recurrence).toMatch(/FREQ=WEEKLY/)
    const byday = /BYDAY=([A-Z,]+)/.exec(item.recurrence!)?.[1].split(",").sort()
    expect(byday).toEqual(["FR", "MO", "WE"])
    // The first run is the first Mon/Wed/Fri at 07:00 Jakarta on or after the start.
    const job = await reminderJob(item.id)
    const weekday = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Jakarta", weekday: "short" }).format(job!.runsAt)
    expect(["Mon", "Wed", "Fri"]).toContain(weekday)
    expect(wallClock(job!.runsAt).hour).toBe("07")
  })

  test("REM-007 Repeat bulanan tanggal 31 @P1", async ({ page, user, apiAs }) => {
    const api = await apiAs(user)
    // The next 31st that is still ahead, at 09:00 Jakarta.
    let probe = new Date()
    let due: Date
    for (;;) {
      const { year, month } = wallClock(probe)
      due = new Date(Date.UTC(year, month - 1, 31, 2, 0))
      if (wallClock(due).day === 31 && due.getTime() > Date.now() + 3_600_000) break
      probe = new Date(Date.UTC(year, month, 1, 12))
    }
    const item = await createItem(api, { kind: "reminder", title: "Bayar sewa", dueAt: due.toISOString(), recurrence: "FREQ=MONTHLY;BYMONTHDAY=31" })

    await page.goto("/pengingat")
    await rowAction(page, "Bayar sewa", "Tandai selesai")
    await expect.poll(async () => (await getItem(api, item.id))?.dueAt).not.toBe(item.dueAt)

    const next = new Date((await getItem(api, item.id))!.dueAt!)
    // A month without a 31st is skipped, never moved to the 30th.
    expect(wallClock(next).day).toBe(31)
    expect(wallClock(next).hour).toBe("09")
    const job = await reminderJob(item.id)
    expect(job?.runsAt.toISOString()).toBe(next.toISOString())
  })

  test("REM-008 Edit recurring tetap recurring @P0", async ({ page, user, apiAs }) => {
    const api = await apiAs(user)
    const item = await createItem(api, { kind: "reminder", title: "Minum vitamn", dueAt: hoursFromNow(20), recurrence: "FREQ=DAILY" })
    await page.goto("/pengingat")
    await rowAction(page, "Minum vitamn", "Edit pengingat")
    const dialog = editor(page, "Edit pengingat")
    await dialog.getByRole("textbox", { name: "Ingatkan tentang apa?" }).fill("Minum vitamin")
    await dialog.getByRole("button", { name: "Simpan pengingat" }).click()
    await expect(dialog).toBeHidden()

    const saved = await getItem(api, item.id)
    expect(saved?.title).toBe("Minum vitamin")
    expect(saved?.recurrence).toBe("FREQ=DAILY")
    expect(saved?.dueAt).toBe(item.dueAt)
  })

  test("REM-009 Ubah recurring menjadi sekali @P1", async ({ page, user, apiAs }) => {
    const api = await apiAs(user)
    const item = await createItem(api, { kind: "reminder", title: "Cek email", dueAt: hoursFromNow(20), recurrence: "FREQ=DAILY" })
    await page.goto("/pengingat")
    await rowAction(page, "Cek email", "Edit pengingat")
    const dialog = editor(page, "Edit pengingat")
    await dialog.getByRole("button", { name: "Sekali" }).click()
    await dialog.getByRole("button", { name: "Simpan pengingat" }).click()
    await expect(dialog).toBeHidden()

    const saved = await getItem(api, item.id)
    expect(saved?.recurrence).toBeNull()
    expect(saved?.recurrenceUntil).toBeNull()
    expect(await reminderJob(item.id)).not.toBeNull()
    await expect(page.getByRole("listitem").filter({ hasText: "Cek email" })).toContainText("Sekali")
  })

  test("REM-010 Cari, tab, dan halaman @P1", async ({ page, user, apiAs }) => {
    const api = await apiAs(user)
    for (let i = 1; i <= 23; i++) {
      await createItem(api, { kind: "reminder", title: `Tagihan ${String(i).padStart(2, "0")}`, dueAt: hoursFromNow(i) })
    }
    const snoozed = await createItem(api, { kind: "reminder", title: "Telepon ibu", dueAt: hoursFromNow(1) })
    await api.post(`items/${snoozed.id}/snooze`, { data: { until: hoursFromNow(3) } })
    const done = await createItem(api, { kind: "reminder", title: "Bayar air", dueAt: hoursFromNow(1) })
    await api.post(`items/${done.id}/complete`)

    await page.goto("/pengingat")
    const panel = page.getByRole("tabpanel")
    await expect(panel.getByRole("listitem")).toHaveCount(20)
    await expect(page.getByText("Halaman 1")).toBeVisible()
    await page.getByRole("button", { name: "Berikutnya" }).click()
    await expect(page.getByText("Halaman 2")).toBeVisible()
    // 23 open + 1 snoozed: "Belum selesai" also lists what is snoozed.
    await expect(panel.getByRole("listitem")).toHaveCount(4)

    // Searching starts again from the first page.
    await page.getByRole("textbox", { name: "Cari pengingat" }).fill("Tagihan 07")
    await expect(panel.getByRole("listitem")).toHaveCount(1)
    await expect(panel.getByRole("listitem")).toContainText("Tagihan 07")
    await expect(page.getByText("Halaman 2")).toHaveCount(0)
    await page.getByRole("textbox", { name: "Cari pengingat" }).fill("")

    await page.getByRole("tab", { name: "Ditunda" }).click()
    await expect(page.getByRole("tabpanel").getByRole("listitem")).toHaveCount(1)
    await expect(page.getByRole("tabpanel")).toContainText("Telepon ibu")
    await page.getByRole("tab", { name: "Selesai", exact: true }).click()
    await expect(page.getByRole("tabpanel")).toContainText("Bayar air")
    await expect(page.getByRole("tabpanel")).not.toContainText("Tagihan")
  })

  test("REM-011 Tunda dan majukan @P0", async ({ page, user, apiAs }) => {
    const api = await apiAs(user)
    const due = new Date(Math.ceil((Date.now() + 3 * 3_600_000) / 60_000) * 60_000)
    const item = await createItem(api, { kind: "reminder", title: "Rapat vendor", dueAt: due.toISOString() })
    await page.goto("/pengingat")

    await rowAction(page, "Rapat vendor", "Tunda jadwal")
    const snooze = page.getByRole("alertdialog", { name: "Tunda jadwal?" })
    await snooze.getByRole("button", { name: "30 menit" }).click()
    await snooze.getByRole("button", { name: "Tunda jadwal" }).click()
    await expect(toast(page, "Pengingat ditunda")).toBeVisible()
    const later = due.getTime() + 30 * 60_000
    await expect.poll(async () => (await reminderJob(item.id))?.runsAt.getTime()).toBe(later)

    await page.getByRole("tab", { name: "Ditunda" }).click()
    await rowAction(page, "Rapat vendor", "Majukan jadwal")
    const earlier = page.getByRole("alertdialog", { name: /Majukan jadwal/ })
    await earlier.getByRole("button", { name: "15 menit" }).click()
    await earlier.getByRole("button", { name: "Majukan jadwal" }).click()
    await expect(toast(page, "Jadwal dimajukan")).toBeVisible()
    await expect.poll(async () => (await reminderJob(item.id))?.runsAt.getTime()).toBe(later - 15 * 60_000)
  })

  test("REM-012 Complete reminder @P0", async ({ page, user, apiAs }) => {
    const api = await apiAs(user)
    const item = await createItem(api, { kind: "reminder", title: "Ambil paket", dueAt: hoursFromNow(5) })
    await createItem(api, { kind: "reminder", title: "Yang lain", dueAt: hoursFromNow(6) })
    await page.goto("/pengingat")
    const badge = page.getByRole("link", { name: "Pengingat", exact: true }).locator("..")
    await expect(badge).toContainText("2")

    await rowAction(page, "Ambil paket", "Tandai selesai")
    await expect(toast(page, "Ditandai selesai")).toBeVisible()
    await expect.poll(async () => (await getItem(api, item.id))?.status).toBe("done")
    expect(await reminderJob(item.id)).toBeNull()
    await expect(page.getByRole("tabpanel").getByText("Ambil paket")).toHaveCount(0)
    await expect(badge).toContainText("1")
  })

  test("REM-013 Hapus dan Urungkan @P0", async ({ page, user, apiAs }) => {
    const api = await apiAs(user)
    const item = await createItem(api, { kind: "reminder", title: "Servis motor", dueAt: hoursFromNow(8) })
    await page.goto("/pengingat")
    await rowAction(page, "Servis motor", "Hapus pengingat")
    await page.getByRole("alertdialog", { name: "Hapus pengingat?" }).getByRole("button", { name: "Hapus pengingat" }).click()
    await expect(toast(page, "Pengingat dihapus")).toBeVisible()
    await expect(page.getByRole("tabpanel").getByText("Servis motor")).toHaveCount(0)
    expect(await getItem(api, item.id)).toBeNull()
    expect(await reminderJob(item.id)).toBeNull()

    await page.getByRole("region", { name: /Notifications/ }).getByRole("button", { name: "Urungkan" }).click()
    await expect(page.getByRole("tabpanel").getByText("Servis motor")).toBeVisible()
    expect((await getItem(api, item.id))?.status).toBe("active")
    expect((await reminderJob(item.id))?.runsAt.toISOString()).toBe(item.dueAt)
    expect((await listItems(api, { kind: "reminder" })).total).toBe(1)
  })

  manual("REM-014", "Pengiriman saat kanal putus", "Pengiriman pesan ke Telegram/WhatsApp masuk suite chat.")
  manual("REM-015", "Idempotensi delivery", "Pengiriman pesan ke Telegram/WhatsApp masuk suite chat.")
})
