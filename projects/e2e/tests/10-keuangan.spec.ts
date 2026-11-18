import { readFileSync } from "node:fs"
import { test, expect, manual, obsolete } from "../support/fixtures.ts"
import { sql } from "../support/db.ts"
import { URLS } from "../support/env.ts"
import { choose, jakartaAt, loose, pickDate, wallClock } from "../support/ui.ts"
import type { APIRequestContext, Page } from "@playwright/test"

/** Sheet "10 Keuangan UI". */

interface Txn {
  id: string
  type: "income" | "expense"
  amountIdr: number
  occurredAt: string
  merchant: string | null
  description: string | null
  category: string
  paymentSource: string | null
  status: string
}

async function createTxn(api: APIRequestContext, data: Partial<Txn> & { type: Txn["type"]; amountIdr: number }) {
  const response = await api.post("finance/transactions", { data: { occurredAt: new Date().toISOString(), ...data } })
  if (!response.ok()) throw new Error(`POST transactions ${response.status()}: ${await response.text()}`)
  return (await response.json()) as Txn
}

async function txns(api: APIRequestContext, params: Record<string, string> = {}): Promise<Txn[]> {
  const body = await (await api.get("finance/transactions", { params: { limit: "100", ...params } })).json()
  return body.items ?? body.transactions ?? body.data
}

async function summary(api: APIRequestContext) {
  return (await api.get("finance/summary")).json() as Promise<{ income: number; expense: number; budgets: { id: string; spentIdr: number; limitIdr: number; category: string | null; cadence: string }[] }>
}

/** "Rp 35.000" and "Rp35.000" read the same. */
const rp = (n: number) => new RegExp(`Rp\\s?${n.toLocaleString("id-ID").replace(/\./g, "\\.")}`)

/** The figure printed under a summary label ("Pengeluaran tercatat" → "Rp 35.000"). */
const figure = (page: Page, label: string) => page.getByText(label, { exact: true }).locator("xpath=following-sibling::p[1]")

/** The row of one transaction in the list, by its title. */
const row = (page: Page, title: string) =>
  page.getByText(title, { exact: true }).locator("xpath=ancestor::div[.//button[@aria-label='Hapus transaksi']][1]")

async function openForm(page: Page) {
  await page.goto("/keuangan")
  await page.getByRole("button", { name: "Catat transaksi" }).click()
  const dialog = page.getByRole("dialog", { name: "Catat transaksi" })
  await expect(dialog).toBeVisible()
  return dialog
}

test.describe("10 Keuangan UI", () => {
  test("FIN-001 Catat pengeluaran @P0", async ({ page, user, apiAs }) => {
    const dialog = await openForm(page)
    await dialog.getByRole("textbox", { name: "Nominal (Rp)" }).fill("35000")
    await dialog.getByRole("textbox", { name: "Merchant / judul" }).fill("Makan siang")
    await choose(page, dialog.getByRole("combobox", { name: "Kategori" }), /makanan/i)
    await dialog.getByRole("textbox", { name: "Sumber pembayaran" }).fill("GoPay")
    await dialog.getByRole("button", { name: "Simpan transaksi" }).click()
    await expect(dialog).toBeHidden()

    const [txn] = await txns(await apiAs(user))
    expect(txn).toMatchObject({ type: "expense", amountIdr: 35000, merchant: "Makan siang", category: "makanan", paymentSource: "GoPay" })
    await expect(figure(page, "Pengeluaran tercatat")).toHaveText(rp(35000))
    await expect(page.getByRole("main")).toContainText(/makanan\s*35\.000\s*100%/)
  })

  test("FIN-002 Catat pemasukan @P0", async ({ page, user, apiAs }) => {
    await createTxn(await apiAs(user), { type: "expense", amountIdr: 35000, merchant: "Warteg", category: "makanan" })
    const dialog = await openForm(page)
    await choose(page, dialog.getByRole("combobox", { name: "Jenis" }), "Pemasukan")
    await dialog.getByRole("textbox", { name: "Nominal (Rp)" }).fill("5000000")
    await dialog.getByRole("textbox", { name: "Merchant / judul" }).fill("Gaji Oktober")
    await dialog.getByRole("button", { name: "Simpan transaksi" }).click()
    await expect(dialog).toBeHidden()

    await expect(figure(page, "Pemasukan tercatat")).toHaveText(rp(5_000_000))
    await expect(figure(page, "Selisih masuk–keluar")).toHaveText(rp(4_965_000))
    const totals = await summary(await apiAs(user))
    expect(totals.income - totals.expense).toBe(4_965_000)
  })

  test("FIN-003 Validasi nominal @P0", async ({ page, user, apiAs }) => {
    const dialog = await openForm(page)
    const amount = dialog.getByRole("textbox", { name: "Nominal (Rp)" })
    for (const value of ["0", "-5000", "abc"]) {
      await amount.fill(value)
      await dialog.getByRole("button", { name: "Simpan transaksi" }).click()
      // A save that went through would close the dialog a moment later.
      await page.waitForTimeout(1000)
      await expect(dialog, `nominal "${value}" must not save`).toBeVisible()
    }
    const api = await apiAs(user)
    expect(await txns(api)).toHaveLength(0)
    for (const amountIdr of [0, -1, 2_147_483_648, "abc"]) {
      const response = await api.post("finance/transactions", { data: { type: "expense", amountIdr, occurredAt: new Date().toISOString() } })
      expect(response.status(), `amountIdr ${amountIdr}`).toBe(400)
    }
    expect(await txns(api)).toHaveLength(0)
  })

  obsolete("FIN-004", "Needs review", "Dashboard tidak punya alur 'Periksa' / filter needs_review; status itu hanya dipakai jalur chat.")

  test("FIN-005 Edit transaksi @P0", async ({ page, user, apiAs }) => {
    const api = await apiAs(user)
    const txn = await createTxn(api, { type: "expense", amountIdr: 50000, merchant: "Kopi", category: "makanan" })
    await page.goto("/keuangan/transaksi")
    await row(page, "Kopi").getByRole("button", { name: "Edit transaksi" }).click()
    const dialog = page.getByRole("dialog").filter({ has: page.getByRole("textbox", { name: "Nominal (Rp)" }) })
    await choose(page, dialog.getByRole("combobox", { name: "Jenis" }), "Pemasukan")
    await dialog.getByRole("textbox", { name: "Nominal (Rp)" }).fill("75000")
    const yesterday = jakartaAt(-1, 10)
    await pickDate(page, dialog.getByRole("button", { name: "Tanggal dan jam" }), yesterday)
    await dialog.getByRole("textbox", { name: "Merchant / judul" }).fill("Jual barang bekas")
    await choose(page, dialog.getByRole("combobox", { name: "Kategori" }), /lainnya/i)
    await dialog.getByRole("textbox", { name: "Sumber pembayaran" }).fill("BCA")
    await dialog.getByRole("button", { name: /Simpan/ }).click()
    await expect(dialog).toBeHidden()

    const all = await txns(api)
    expect(all).toHaveLength(1)
    expect(all[0]).toMatchObject({ id: txn.id, type: "income", amountIdr: 75000, merchant: "Jual barang bekas", category: "lainnya", paymentSource: "BCA" })
    expect(wallClock(new Date(all[0].occurredAt)).ymd).toBe(wallClock(yesterday).ymd)
    const totals = await summary(api)
    expect([totals.income, totals.expense]).toEqual([75000, 0])
    await page.goto("/keuangan")
    await expect(figure(page, "Pengeluaran tercatat")).toHaveText(rp(0))
  })

  test("FIN-006 Hapus transaksi @P0", async ({ page, user, apiAs }) => {
    const api = await apiAs(user)
    await api.post("finance/budgets", { data: { cadence: "monthly", limitIdr: 100000 } })
    await createTxn(api, { type: "expense", amountIdr: 40000, merchant: "Bensin", category: "transportasi" })
    await page.goto("/keuangan/transaksi")
    // Note: this confirmation is a plain dialog, not an alertdialog.
    const confirm = page.getByRole("dialog", { name: /Hapus Bensin/ })

    await row(page, "Bensin").getByRole("button", { name: "Hapus transaksi" }).click()
    await confirm.getByRole("button", { name: "Batal" }).click()
    await expect(confirm).toBeHidden()
    expect(await txns(api)).toHaveLength(1)

    await row(page, "Bensin").getByRole("button", { name: "Hapus transaksi" }).click()
    await confirm.getByRole("button", { name: "Hapus", exact: true }).click()
    await expect(confirm).toBeHidden()
    await expect.poll(async () => (await txns(api)).length).toBe(0)
    await expect(page.getByText("Bensin", { exact: true })).toHaveCount(0)
    expect((await summary(api)).budgets[0].spentIdr).toBe(0)
    await page.goto("/keuangan/budget")
    await expect(page.getByRole("main")).toContainText(loose("Rp 0 / Rp 100.000"))
  })

  test("FIN-007 Filter transaksi @P1", async ({ page, user, apiAs }) => {
    const api = await apiAs(user)
    for (let i = 1; i <= 23; i++) await createTxn(api, { type: "expense", amountIdr: 1000 * i, merchant: `Jajan ${i}`, category: "makanan" })
    await createTxn(api, { type: "expense", amountIdr: 90000, merchant: "Grab ke kantor", category: "transportasi" })
    await createTxn(api, { type: "income", amountIdr: 200000, merchant: "Freelance logo", category: "freelance" })
    await page.goto("/keuangan/transaksi")
    const counter = page.getByText(/\d+–\d+ \/ \d+ transaksi/)
    await expect(counter).toContainText("/ 25 transaksi")

    await choose(page, page.getByRole("combobox", { name: "Jenis" }), "Pemasukan")
    await expect(counter).toContainText("1–1 / 1 transaksi")
    await expect(page.getByText("Freelance logo", { exact: true })).toBeVisible()

    await page.getByRole("button", { name: "Reset filter" }).click()
    await choose(page, page.getByRole("combobox", { name: "Kategori" }).last(), /transportasi/i)
    await expect(counter).toContainText("/ 1 transaksi")

    await page.getByRole("button", { name: "Reset filter" }).click()
    await page.getByRole("textbox", { name: "Cari transaksi" }).fill("Jajan")
    await page.getByRole("button", { name: "Cari", exact: true }).click()
    await expect(counter).toContainText("/ 23 transaksi")
    const firstPage = await counter.innerText()
    if (await page.getByRole("button", { name: "Berikutnya" }).isEnabled()) {
      await page.getByRole("button", { name: "Berikutnya" }).click()
      await expect(counter).not.toHaveText(firstPage)
      await expect(counter).toContainText("/ 23 transaksi")
    }

    await page.getByRole("button", { name: "Reset filter" }).click()
    await expect(page.getByRole("textbox", { name: "Cari transaksi" })).toHaveValue("")
    await expect(counter).toContainText("/ 25 transaksi")
  })

  test("FIN-008 Periode custom tidak bisa terbalik @P1", async ({ page, user }) => {
    await page.goto("/keuangan")
    await choose(page, page.getByRole("combobox", { name: "Periode laporan" }), "Pilih tanggal")
    const requests: string[] = []
    page.on("request", (r) => {
      if (/finance\/(summary|transactions)\?/.test(r.url())) requests.push(r.url())
    })
    const later = jakartaAt(5, 12)
    const earlier = jakartaAt(-5, 12)
    await pickDate(page, page.locator("#finance-to"), earlier)
    await pickDate(page, page.locator("#finance-from"), later)
    // Moving "from" past "to" drags "to" along: the range can never be backwards.
    await expect(page.locator("#finance-to")).toContainText(String(wallClock(later).day))
    await page.getByRole("button", { name: /Terapkan|Pakai/ }).click()
    for (const url of requests) {
      const q = new URL(url).searchParams
      if (q.get("from") && q.get("to")) expect(new Date(q.get("from")!).getTime()).toBeLessThanOrEqual(new Date(q.get("to")!).getTime())
    }
  })

  test("FIN-009 Ekspor hasil filter @P1", async ({ page, user, apiAs }) => {
    const api = await apiAs(user)
    await createTxn(api, { type: "expense", amountIdr: 35000, merchant: "Warteg, \"Bu Sri\"", category: "makanan" })
    await createTxn(api, { type: "expense", amountIdr: 90000, merchant: "Grab", category: "transportasi" })
    await createTxn(api, { type: "income", amountIdr: 1234567, merchant: "Gaji", category: "gaji" })
    await page.goto("/keuangan/transaksi")
    await choose(page, page.getByRole("combobox", { name: "Jenis" }), "Pengeluaran")
    await expect(page.getByText(/\/ 2 transaksi/)).toBeVisible()

    const downloading = page.waitForEvent("download")
    await page.getByRole("button", { name: "Ekspor hasil filter" }).click()
    const download = await downloading
    expect(download.suggestedFilename()).toMatch(/^satsy-keuangan-.*\.csv$/)
    const csv = readFileSync((await download.path())!, "utf8")
    const lines = csv.trim().split(/\r?\n/)
    expect(lines).toHaveLength(3)
    expect(csv).toContain("Warteg")
    expect(csv).toContain('"Warteg, ""Bu Sri"""')
    expect(csv).toContain("Grab")
    expect(csv).not.toContain("Gaji")
    expect(csv).toMatch(/35000|35\.000/)
  })

  test("FIN-010 Grafik dan ringkasan per periode @P1", async ({ page, user, apiAs }) => {
    const api = await apiAs(user)
    await createTxn(api, { type: "expense", amountIdr: 20000, category: "makanan", merchant: "Hari ini" })
    await createTxn(api, { type: "expense", amountIdr: 60000, category: "hiburan", merchant: "Bioskop" })
    await createTxn(api, { type: "income", amountIdr: 100000, category: "freelance", merchant: "Proyek" })
    // Two months back: outside this week and this month, inside "3 bulan".
    const old = new Date(Date.now() - 60 * 86_400_000).toISOString()
    await createTxn(api, { type: "expense", amountIdr: 500000, category: "belanja", merchant: "Lama", occurredAt: old })

    await page.goto("/keuangan")
    const period = page.getByRole("combobox", { name: "Periode laporan" })
    for (const [option, spend, income] of [
      ["Minggu ini", 80000, 100000],
      ["Bulan ini", 80000, 100000],
      ["3 bulan", 580000, 100000],
    ] as const) {
      await choose(page, period, option)
      await expect(figure(page, "Pengeluaran tercatat")).toHaveText(rp(spend))
      await expect(figure(page, "Pemasukan tercatat")).toHaveText(rp(income))
      await expect(figure(page, "Selisih masuk–keluar")).toHaveText(new RegExp(`${income - spend < 0 ? "[-−]\\s?" : ""}Rp\\s?${Math.abs(income - spend).toLocaleString("id-ID").replace(/\./g, "\\.")}`))
    }
    await choose(page, period, "Bulan ini")
    await expect(page.getByRole("main")).toContainText(/hiburan\s*60\.000\s*75%/)
    await expect(page.getByRole("main")).toContainText(/Pengeluaran terbesar\s*hiburan/)
  })

  test("FIN-011 Budget mingguan total @P0", async ({ page, user, apiAs }) => {
    const api = await apiAs(user)
    await createTxn(api, { type: "expense", amountIdr: 250000, category: "belanja", merchant: "Pasar" })
    await page.goto("/keuangan/budget")
    await page.getByRole("button", { name: "Buat budget" }).click()
    const dialog = page.getByRole("dialog", { name: "Buat budget" })
    await dialog.getByRole("textbox", { name: "Batas pengeluaran (Rp)" }).fill("1000000")
    await choose(page, dialog.getByRole("combobox", { name: "Siklus budget" }), "Mingguan")
    await dialog.getByRole("button", { name: "Simpan budget" }).click()
    await expect(dialog).toBeHidden()

    const [budget] = (await summary(api)).budgets
    expect(budget).toMatchObject({ cadence: "weekly", limitIdr: 1_000_000, spentIdr: 250000, category: null })
    await expect(page.getByRole("main")).toContainText(loose("Rp 750.000 tersisa"))
    await expect(page.getByRole("main")).toContainText(loose("Rp 250.000 / Rp 1.000.000 · 25%"))
  })

  test("FIN-012 Budget bulanan per kategori @P0", async ({ page, user, apiAs }) => {
    const api = await apiAs(user)
    await createTxn(api, { type: "expense", amountIdr: 300000, category: "makanan", merchant: "Restoran" })
    await createTxn(api, { type: "expense", amountIdr: 700000, category: "transportasi", merchant: "Tiket" })
    await page.goto("/keuangan/budget")
    await page.getByRole("button", { name: "Buat budget" }).click()
    const dialog = page.getByRole("dialog", { name: "Buat budget" })
    await dialog.getByRole("textbox", { name: "Batas pengeluaran (Rp)" }).fill("2000000")
    await choose(page, dialog.getByRole("combobox", { name: "Kategori" }), /makanan/i)
    await dialog.getByRole("button", { name: "Simpan budget" }).click()
    await expect(dialog).toBeHidden()

    const [budget] = (await summary(api)).budgets
    expect(budget).toMatchObject({ cadence: "monthly", category: "makanan", spentIdr: 300000 })
    await expect(page.getByRole("main")).toContainText(loose("Rp 300.000 / Rp 2.000.000 · 15%"))
  })

  test("FIN-013 Edit dan hapus budget @P1", async ({ page, user, apiAs }) => {
    const api = await apiAs(user)
    await api.post("finance/budgets", { data: { cadence: "monthly", limitIdr: 500000 } })
    await createTxn(api, { type: "expense", amountIdr: 100000, category: "makanan", merchant: "Bakso" })
    await page.goto("/keuangan/budget")
    await page.getByRole("button", { name: "Edit budget" }).click()
    const dialog = page.getByRole("dialog").filter({ has: page.getByRole("textbox", { name: "Batas pengeluaran (Rp)" }) })
    await dialog.getByRole("textbox", { name: "Batas pengeluaran (Rp)" }).fill("200000")
    await dialog.getByRole("button", { name: /Simpan/ }).click()
    await expect(dialog).toBeHidden()
    await expect(page.getByRole("main")).toContainText(loose("Rp 100.000 / Rp 200.000 · 50%"))

    await page.getByRole("button", { name: "Hapus budget" }).click()
    await page.getByRole("dialog", { name: /^Hapus/ }).getByRole("button", { name: "Hapus", exact: true }).click()
    await expect.poll(async () => (await summary(api)).budgets.length).toBe(0)
    expect(await txns(api)).toHaveLength(1)
  })

  test("FIN-014 Budget melewati batas @P0", async ({ page, user, apiAs }) => {
    const api = await apiAs(user)
    await api.post("finance/budgets", { data: { cadence: "monthly", limitIdr: 100000, category: "hiburan" } })
    await createTxn(api, { type: "expense", amountIdr: 80000, category: "hiburan", merchant: "Konser" })
    await page.goto("/keuangan/budget")
    await expect(page.getByRole("main")).toContainText(loose("Rp 20.000 tersisa"))

    await createTxn(api, { type: "expense", amountIdr: 50000, category: "hiburan", merchant: "Karaoke" })
    await page.reload()
    await expect(page.getByRole("main")).toContainText(loose("Rp 30.000 melewati batas"))
    await expect(page.getByRole("main")).toContainText(loose("Rp 130.000 / Rp 100.000 · 130%"))
    test.info().annotations.push({ type: "chat", description: "Notifikasi budget lewat chat (cadence/idempotensi) dicek di suite chat." })
  })

  manual("FIN-015", "Transfer/top-up bukan expense", "Pengenalan transfer antar akun dilakukan agent chat; form web hanya punya Pengeluaran/Pemasukan dan sudah mengingatkan agar transfer tidak dicatat.")

  test("FIN-016 Lampiran transaksi @P1", async ({ page, user }) => {
    const png = readFileSync("fixtures/foto.png")
    const key = `e2e/${user.id}/struk.png`
    await fetch(`${URLS.mail}/s3/satsy-e2e/${key}`, { method: "PUT", body: png, headers: { "content-type": "image/png" } })
    const [att] = await sql<{ id: string }>(
      `insert into attachments (user_id, filename, mime_type, size_bytes, storage_key, extraction_status)
       values ($1, 'struk.png', 'image/png', $2, $3, 'done') returning id`,
      [user.id, png.length, key]
    )
    const [missing] = await sql<{ id: string }>(
      `insert into attachments (user_id, filename, mime_type, size_bytes, storage_key, extraction_status)
       values ($1, 'hilang.png', 'image/png', 10, 'e2e/tidak-ada', 'done') returning id`,
      [user.id]
    )
    for (const [merchant, attachment] of [["Indomaret", att.id], ["Alfamart", missing.id]]) {
      await sql(
        `insert into financial_transactions (user_id, type, amount_idr, occurred_at, occurred_timezone, merchant, category, status, source_attachment_id)
         values ($1, 'expense', 25000, now(), 'Asia/Jakarta', $2, 'belanja', 'confirmed', $3)`,
        [user.id, merchant, attachment]
      )
    }
    await page.goto("/keuangan/transaksi")
    const receipt = page.getByRole("img", { name: "Struk struk.png" })
    await expect(receipt).toBeVisible()
    expect(await receipt.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0)
    await expect(page.getByText("Foto tidak tersedia")).toBeVisible()
  })

  test("FIN-017 Isolasi data keuangan @P0", async ({ user, apiAs, makeUser }) => {
    const mine = await apiAs(user)
    const txn = await createTxn(mine, { type: "expense", amountIdr: 777000, merchant: "Rahasia", category: "lainnya" })
    const budget = await (await mine.post("finance/budgets", { data: { cadence: "monthly", limitIdr: 1000000 } })).json()

    const other = await apiAs(await makeUser())
    expect([403, 404]).toContain((await other.patch(`finance/transactions/${txn.id}`, { data: { amountIdr: 1 } })).status())
    expect([403, 404]).toContain((await other.delete(`finance/transactions/${txn.id}`)).status())
    expect([403, 404]).toContain((await other.patch(`finance/budgets/${budget.id}`, { data: { limitIdr: 1 } })).status())
    const theirs = await (await other.get("finance/transactions/export")).text()
    expect(theirs).not.toContain("Rahasia")
    expect(theirs).not.toContain("777")
    expect(JSON.stringify(await (await other.get("finance/summary")).json())).not.toContain("777000")
    expect((await txns(mine))[0].amountIdr).toBe(777000)
  })
})
