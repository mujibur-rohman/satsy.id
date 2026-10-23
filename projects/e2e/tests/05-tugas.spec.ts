import { test, expect } from "../support/fixtures.ts"
import { createItem, getItem, hoursFromNow, listItems } from "../support/seed.ts"
import { choose, dayLabel, drag, jakartaAt, pickDate, wallClock } from "../support/ui.ts"
import type { Page } from "@playwright/test"

/** Sheet "05 Tugas UI". */

const column = (page: Page, name: "Belum dimulai" | "Dikerjakan" | "Selesai") =>
  page.getByRole("tabpanel", { name: "Papan Kanban" }).getByRole("region", { name })
const card = (page: Page, title: string) => page.getByRole("article").filter({ has: page.getByRole("heading", { name: title }) })

async function openNew(page: Page) {
  await page.goto("/tugas")
  await page.getByRole("button", { name: "Tambah tugas" }).first().click()
  const dialog = page.getByRole("dialog", { name: "Tugas baru" })
  await expect(dialog).toBeVisible()
  return dialog
}

async function moveVia(page: Page, title: string, to: string) {
  await page.getByRole("button", { name: `Aksi: ${title}` }).click()
  await page.getByRole("menuitem", { name: to, exact: true }).click()
}

test.describe("05 Tugas UI", () => {
  test("TASK-001 Buat tugas lengkap @P0", async ({ page, user, apiAs }) => {
    const due = jakartaAt(2, 0, 0)
    const dialog = await openNew(page)
    await dialog.getByRole("textbox", { name: "Nama tugas" }).fill("Revisi proposal")
    await dialog.getByRole("textbox", { name: "Detail (opsional)" }).fill("Bab 3 dan anggaran")
    await dialog.getByRole("textbox", { name: "Tag (opsional)" }).fill("Kerja, Klien")
    await pickDate(page, dialog.getByRole("button", { name: "Tenggat (opsional)" }), due)
    await dialog.getByRole("button", { name: "Mendesak" }).click()
    await dialog.getByRole("button", { name: "Simpan tugas" }).click()
    await expect(dialog).toBeHidden()

    await expect(card(page, "Revisi proposal")).toBeVisible()
    await expect(column(page, "Belum dimulai")).toContainText("Revisi proposal")
    const [task] = (await listItems(await apiAs(user), { kind: "task" })).data
    expect(task.status).toBe("active")
    expect(task.body).toBe("Bab 3 dan anggaran")
    expect(task.tags.map((t) => t.toLowerCase()).sort()).toEqual(["kerja", "klien"])
    expect(task.priority).toBe(1)
    expect(wallClock(new Date(task.dueAt!)).ymd).toBe(wallClock(due).ymd)
  })

  test("TASK-002 Buat tugas tanpa deadline @P1", async ({ page, user, apiAs }) => {
    const dialog = await openNew(page)
    await dialog.getByRole("textbox", { name: "Nama tugas" }).fill("Beli kado")
    await dialog.getByRole("button", { name: "Simpan tugas" }).click()
    await expect(dialog).toBeHidden()
    await expect(card(page, "Beli kado")).toContainText("Tanpa tenggat")
    const [task] = (await listItems(await apiAs(user), { kind: "task" })).data
    expect(task.dueAt).toBeNull()
  })

  test("TASK-003 Validasi nama kosong @P1", async ({ page, user, apiAs }) => {
    const dialog = await openNew(page)
    await expect(dialog.getByRole("button", { name: "Simpan tugas" })).toBeDisabled()
    await dialog.getByRole("textbox", { name: "Nama tugas" }).fill("   ")
    await expect(dialog.getByRole("button", { name: "Simpan tugas" })).toBeDisabled()
    expect((await listItems(await apiAs(user), { kind: "task" })).total).toBe(0)
  })

  test("TASK-004 Deadline lampau @P1", async ({ page, user, apiAs }) => {
    const dialog = await openNew(page)
    await dialog.getByRole("textbox", { name: "Nama tugas" }).fill("Telat")
    const trigger = dialog.getByRole("button", { name: "Tenggat (opsional)" })
    await trigger.click()
    const yesterday = jakartaAt(-1, 12)
    const calendar = page.getByRole("dialog").filter({ has: page.getByRole("grid") }).last()
    const { year, month } = wallClock(yesterday)
    await calendar.getByRole("combobox", { name: "Pilih tahun" }).selectOption(String(year))
    await calendar.getByRole("combobox", { name: "Pilih bulan" }).selectOption({ index: month - 1 })
    const day = calendar.getByRole("button", { name: new RegExp(`${dayLabel(yesterday)}$`) })
    // Either the calendar does not offer yesterday at all, or saving refuses it.
    if (await day.isDisabled()) return
    await day.click()
    await dialog.getByRole("button", { name: "Simpan tugas" }).click()
    // Give the save time to land (or be refused) before looking.
    await expect(dialog.or(page.getByText("Tugas tersimpan"))).toBeVisible()
    await page.waitForTimeout(1500)
    const saved = (await listItems(await apiAs(user), { kind: "task" })).data
    expect(saved.map((t) => `${t.title} (tenggat ${t.dueAt})`), "tugas dengan tenggat kemarin tidak boleh tersimpan").toEqual([])
    await expect(dialog).toBeVisible()
  })

  test("TASK-005 Edit seluruh atribut @P0", async ({ page, user, apiAs }) => {
    const api = await apiAs(user)
    const task = await createItem(api, { kind: "task", title: "Draf laporan", body: "awal", tags: ["lama"], priority: 3 })
    await page.goto("/tugas")
    await page.getByRole("button", { name: `Aksi: Draf laporan` }).click()
    await page.getByRole("menuitem", { name: "Edit tugas" }).click()
    const dialog = page.getByRole("dialog", { name: "Edit tugas" })
    await dialog.getByRole("textbox", { name: "Nama tugas" }).fill("Laporan final")
    await dialog.getByRole("textbox", { name: "Detail (opsional)" }).fill("kirim ke atasan")
    await dialog.getByRole("textbox", { name: "Tag (opsional)" }).fill("Kantor")
    const due = jakartaAt(3, 0)
    await pickDate(page, dialog.getByRole("button", { name: "Tenggat (opsional)" }), due)
    await dialog.getByRole("button", { name: "Tinggi" }).click()
    await dialog.getByRole("button", { name: "Simpan tugas" }).click()
    await expect(dialog).toBeHidden()

    const saved = await getItem(api, task.id)
    expect(saved?.title).toBe("Laporan final")
    expect(saved?.body).toBe("kirim ke atasan")
    expect(saved?.tags.map((t) => t.toLowerCase())).toEqual(["kantor"])
    expect(saved?.priority).toBe(2)
    expect(wallClock(new Date(saved!.dueAt!)).ymd).toBe(wallClock(due).ymd)

    await page.reload()
    await expect(card(page, "Laporan final")).toContainText(/kantor/i)
    await page.getByRole("tab", { name: "Daftar" }).click()
    await expect(page.getByRole("tabpanel", { name: "Daftar" })).toContainText("Laporan final")
  })

  test("TASK-006 Drag antar status @P0", async ({ page, user, apiAs }) => {
    const api = await apiAs(user)
    const task = await createItem(api, { kind: "task", title: "Tulis artikel" })
    await page.goto("/tugas")
    await expect(card(page, "Tulis artikel")).toBeVisible()
    await page.waitForLoadState("networkidle")

    await drag(page, page.getByRole("button", { name: "Seret Tulis artikel" }), column(page, "Dikerjakan"))
    await expect(column(page, "Dikerjakan")).toContainText("Tulis artikel")
    await expect.poll(async () => (await getItem(api, task.id))?.status).toBe("in_progress")
    // Screen readers hear that it was saved.
    await expect(page.getByText("Status dan urutan tugas tersimpan.")).toBeAttached()
    await page.waitForLoadState("networkidle")

    // Right after a save the board refetches and briefly ignores the pointer;
    // a person would just try again, so the test does too.
    await expect(async () => {
      await drag(page, page.getByRole("button", { name: "Seret Tulis artikel" }), column(page, "Selesai"))
      await expect(column(page, "Selesai")).toContainText("Tulis artikel", { timeout: 2_000 })
    }).toPass({ timeout: 15_000 })
    await expect.poll(async () => (await getItem(api, task.id))?.status).toBe("done")
  })

  test("TASK-007 Reorder dalam kolom @P1", async ({ page, user, apiAs }) => {
    const api = await apiAs(user)
    for (const title of ["Satu", "Dua", "Tiga"]) await createItem(api, { kind: "task", title })
    await page.goto("/tugas")
    const todo = column(page, "Belum dimulai")
    await expect(todo.getByRole("article")).toHaveCount(3)
    await page.waitForLoadState("networkidle")
    const titles = () => todo.getByRole("heading", { level: 3 }).allInnerTexts()
    const before = await titles()
    const [first, , last] = before

    await expect(async () => {
      await drag(page, page.getByRole("button", { name: `Seret ${last}` }), card(page, first), "top")
      await expect.poll(async () => (await titles())[0], { timeout: 2_000 }).toBe(last)
    }).toPass({ timeout: 15_000 })
    const after = await titles()
    await page.waitForLoadState("networkidle")

    await page.reload()
    await expect.poll(titles).toEqual(after)
  })

  test("TASK-008 Batalkan drag @P2", async ({ page, user, apiAs }) => {
    const api = await apiAs(user)
    const task = await createItem(api, { kind: "task", title: "Jangan pindah" })
    await page.goto("/tugas")
    await expect(card(page, "Jangan pindah")).toBeVisible()
    await page.waitForLoadState("networkidle")
    await page.getByRole("button", { name: "Seret Jangan pindah" }).focus()
    await page.keyboard.press("Space")
    await page.keyboard.press("ArrowRight")
    await page.keyboard.press("Escape")
    await expect(column(page, "Belum dimulai")).toContainText("Jangan pindah")
    await expect(column(page, "Dikerjakan")).not.toContainText("Jangan pindah")
    expect((await getItem(api, task.id))?.status).toBe("active")
  })

  test("TASK-009 List vs Kanban @P1", async ({ page, user, apiAs }) => {
    const api = await apiAs(user)
    await createItem(api, { kind: "task", title: "A aktif" })
    const b = await createItem(api, { kind: "task", title: "B dikerjakan" })
    await api.patch(`items/${b.id}`, { data: { status: "in_progress" } })
    const c = await createItem(api, { kind: "task", title: "C selesai" })
    await api.post(`items/${c.id}/complete`)

    await page.goto("/tugas")
    const board = page.getByRole("tabpanel", { name: "Papan Kanban" })
    await expect(board.getByRole("article")).toHaveCount(3)
    const boardCount = await board.getByRole("article").count()
    await page.getByRole("tab", { name: "Daftar" }).click()
    const list = page.getByRole("tabpanel", { name: "Daftar" })
    for (const title of ["A aktif", "B dikerjakan", "C selesai"]) await expect(list).toContainText(title)
    await expect(list.getByText(/A aktif|B dikerjakan|C selesai/)).toHaveCount(boardCount)
  })

  test("TASK-010 Search, prioritas, tag, sort @P1", async ({ page, user, apiAs }) => {
    const api = await apiAs(user)
    await createItem(api, { kind: "task", title: "Desain logo", tags: ["desain"], priority: 1, dueAt: hoursFromNow(72) })
    await createItem(api, { kind: "task", title: "Desain banner", tags: ["desain"], priority: 3, dueAt: hoursFromNow(24) })
    await createItem(api, { kind: "task", title: "Bayar pajak", tags: ["pribadi"], priority: 1, dueAt: hoursFromNow(48) })
    await page.goto("/tugas")
    const visible = () => page.getByRole("tabpanel", { name: "Papan Kanban" }).getByRole("heading", { level: 3 }).allInnerTexts()
    await expect(page.getByText("3 dari 3 tugas")).toBeVisible()

    await page.getByRole("textbox", { name: "Cari tugas atau tag" }).fill("desain")
    await expect.poll(async () => (await visible()).sort()).toEqual(["Desain banner", "Desain logo"])

    await choose(page, page.getByRole("combobox", { name: "Prioritas" }), "Mendesak")
    await expect.poll(visible).toEqual(["Desain logo"])

    await page.getByRole("textbox", { name: "Cari tugas atau tag" }).fill("")
    await choose(page, page.getByRole("combobox", { name: "Tag" }), /pribadi/i)
    await expect.poll(visible).toEqual(["Bayar pajak"])

    await choose(page, page.getByRole("combobox", { name: "Prioritas" }), "Semua prioritas")
    await choose(page, page.getByRole("combobox", { name: "Tag" }), "Semua tag")
    await choose(page, page.getByRole("combobox", { name: "Urutan" }), "Tenggat terdekat")
    await expect.poll(visible).toEqual(["Desain banner", "Bayar pajak", "Desain logo"])
    await choose(page, page.getByRole("combobox", { name: "Urutan" }), "Prioritas tertinggi")
    const byPriority = await visible()
    expect(byPriority.at(-1)).toBe("Desain banner")
    await expect(page.getByText("3 dari 3 tugas")).toBeVisible()
  })

  test("TASK-011 Hapus tugas @P0", async ({ page, user, apiAs }) => {
    const api = await apiAs(user)
    const task = await createItem(api, { kind: "task", title: "Hapus aku", dueAt: hoursFromNow(3) })
    await page.goto("/tugas")
    const confirm = page.getByRole("alertdialog", { name: "Hapus tugas?" })

    await page.getByRole("button", { name: "Aksi: Hapus aku" }).click()
    await page.getByRole("menuitem", { name: "Hapus tugas" }).click()
    await confirm.getByRole("button", { name: "Batal" }).click()
    await expect(confirm).toBeHidden()
    await expect(card(page, "Hapus aku")).toBeVisible()
    expect(await getItem(api, task.id)).not.toBeNull()

    await page.getByRole("button", { name: "Aksi: Hapus aku" }).click()
    await page.getByRole("menuitem", { name: "Hapus tugas" }).click()
    await confirm.getByRole("button", { name: "Hapus tugas" }).click()
    // While the dialog is open the board is hidden from roles, so wait for it
    // to close before checking the card is gone.
    await expect(confirm).toBeHidden()
    await expect(card(page, "Hapus aku")).toHaveCount(0)
    await expect.poll(async () => getItem(api, task.id)).toBeNull()
    await page.goto("/dashboard")
    await expect(page.getByRole("main")).not.toContainText("Hapus aku")
  })

  test("TASK-012 Konflik update dari sesi lain @P1", async ({ page, user, apiAs }) => {
    const api = await apiAs(user)
    const task = await createItem(api, { kind: "task", title: "Rebutan" })
    await page.goto("/tugas")
    await expect(card(page, "Rebutan")).toBeVisible()

    // Another device deletes it while this one still shows it.
    await api.delete(`items/${task.id}`)
    await moveVia(page, "Rebutan", "Dikerjakan")
    // The failure is said out loud, and the board falls back to the server's truth.
    await expect(page.getByRole("region", { name: /Notifications/ }).getByRole("listitem")).toBeVisible()
    await expect(card(page, "Rebutan")).toHaveCount(0)
    expect((await listItems(api, { kind: "task" })).total).toBe(0)
  })

  test("TASK-013 Insight minggu ini @P2", async ({ page, user, apiAs }) => {
    const api = await apiAs(user)
    await createItem(api, { kind: "task", title: "Belum 1" })
    await createItem(api, { kind: "task", title: "Belum 2" })
    const doing = await createItem(api, { kind: "task", title: "Lagi" })
    await api.patch(`items/${doing.id}`, { data: { status: "in_progress" } })
    const done = await createItem(api, { kind: "task", title: "Beres" })
    await api.post(`items/${done.id}/complete`)

    await page.goto("/tugas")
    const insight = page.getByRole("complementary").filter({ has: page.getByRole("heading", { name: "Fokus minggu ini" }) })
    const value = (term: string) => insight.getByRole("term").filter({ hasText: term }).locator("xpath=following-sibling::*[1]")
    await expect(value("Belum dimulai")).toHaveText("2")
    await expect(value("Dikerjakan")).toHaveText("1")
    await expect(value("Selesai minggu ini")).toHaveText("1")
  })
})
