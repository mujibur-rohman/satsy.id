import { test, expect } from "../support/fixtures.ts"
import type { APIRequestContext, Page } from "@playwright/test"

/** Sheet "06 Catatan & Pencarian". */

interface Note {
  id: string
  title: string
  content: string
  tags: string[]
  updatedAt: string
}

async function createNote(api: APIRequestContext, data: { title: string; content: string; tags?: string[] }): Promise<Note> {
  const response = await api.post("memories", { data })
  if (!response.ok()) throw new Error(`POST /memories ${response.status()}: ${await response.text()}`)
  return response.json()
}

async function notes(api: APIRequestContext): Promise<Note[]> {
  const body = await (await api.get("memories")).json()
  return body.notes
}

const noteCard = (page: Page, title: string) => page.getByRole("region", { name: "Daftar catatan" }).getByRole("article").filter({ has: page.getByRole("heading", { name: title }) })

async function search(page: Page, query: string) {
  const box = page.getByRole("searchbox", { name: "Cari memori" })
  await box.fill(query)
  await box.press("Enter")
}

test.describe("06 Catatan & Pencarian", () => {
  test("NOTE-001 Buat catatan @P0", async ({ page, user, apiAs }) => {
    const api = await apiAs(user)
    await createNote(api, { title: "Catatan lama", content: "isi lama" })
    await page.goto("/catatan")
    await page.getByRole("button", { name: "Tambah catatan" }).first().click()
    const dialog = page.getByRole("dialog", { name: "Catatan baru" })
    await dialog.getByRole("textbox", { name: "Judul" }).fill("Wifi kantor")
    await dialog.getByRole("textbox", { name: "Isi catatan" }).fill("Password: kopi123")
    await dialog.getByRole("textbox", { name: "Label (opsional)" }).fill("  Fakta , Keuangan,fakta ")
    await dialog.getByRole("button", { name: "Simpan catatan" }).click()
    await expect(dialog).toBeHidden()

    // Newest first.
    await expect(page.getByRole("region", { name: "Daftar catatan" }).getByRole("heading", { level: 2 }).first()).toHaveText("Wifi kantor")
    const saved = (await notes(api)).find((n) => n.title === "Wifi kantor")!
    expect(saved.content).toBe("Password: kopi123")
    // Labels: trimmed, no empties, no case-duplicates.
    expect(saved.tags.every((t) => t === t.trim() && t.length > 0)).toBe(true)
    expect(saved.tags, "label yang beda huruf besar/kecil saja harus jadi satu").toHaveLength(new Set(saved.tags.map((t) => t.toLowerCase())).size)
    expect(saved.tags.map((t) => t.toLowerCase()).sort()).toEqual(["fakta", "keuangan"])
  })

  test("NOTE-002 Validasi field wajib @P1", async ({ page, user, apiAs }) => {
    await page.goto("/catatan")
    await page.getByRole("button", { name: "Tambah catatan" }).first().click()
    const dialog = page.getByRole("dialog", { name: "Catatan baru" })
    const save = dialog.getByRole("button", { name: "Simpan catatan" })
    await expect(save).toBeDisabled()
    await dialog.getByRole("textbox", { name: "Isi catatan" }).fill("isi tanpa judul")
    await expect(save).toBeDisabled()
    await dialog.getByRole("textbox", { name: "Judul" }).fill("   ")
    await expect(save).toBeDisabled()

    const api = await apiAs(user)
    expect((await api.post("memories", { data: { title: "  ", content: "x" } })).status()).toBe(400)
    expect(await notes(api)).toHaveLength(0)
  })

  test("NOTE-003 Edit catatan @P0", async ({ page, user, apiAs }) => {
    const api = await apiAs(user)
    const note = await createNote(api, { title: "Alamat vendor", content: "Jl. Lama 1", tags: ["kerja"] })
    await page.goto("/catatan")
    await page.getByRole("button", { name: "Aksi: Alamat vendor" }).click()
    await page.getByRole("menuitem", { name: "Edit catatan" }).click()
    const dialog = page.getByRole("dialog", { name: "Edit catatan" })
    await dialog.getByRole("textbox", { name: "Judul" }).fill("Alamat vendor baru")
    await dialog.getByRole("textbox", { name: "Isi catatan" }).fill("Jl. Kenanga 77")
    await dialog.getByRole("textbox", { name: "Label (opsional)" }).fill("vendor")
    await dialog.getByRole("button", { name: "Simpan catatan" }).click()
    await expect(dialog).toBeHidden()

    const saved = (await notes(api)).find((n) => n.id === note.id)!
    expect(saved.title).toBe("Alamat vendor baru")
    expect(saved.content).toBe("Jl. Kenanga 77")
    expect(saved.tags).toEqual(["vendor"])
    expect(new Date(saved.updatedAt).getTime()).toBeGreaterThan(new Date(note.updatedAt).getTime())

    // Search finds it by the new words, not the old ones.
    await page.goto("/pencarian")
    await search(page, "Kenanga")
    await expect(page.getByRole("main")).toContainText("Jl. Kenanga 77")
  })

  test("NOTE-004 Hapus catatan @P0", async ({ page, user, apiAs }) => {
    const api = await apiAs(user)
    await createNote(api, { title: "Nomor rekening", content: "BCA 123456 rekening tabungan" })
    await page.goto("/catatan")
    const confirm = page.getByRole("alertdialog", { name: "Hapus catatan?" })

    await page.getByRole("button", { name: "Aksi: Nomor rekening" }).click()
    await page.getByRole("menuitem", { name: "Hapus catatan" }).click()
    await confirm.getByRole("button", { name: "Batal" }).click()
    await expect(confirm).toBeHidden()
    await expect(noteCard(page, "Nomor rekening")).toBeVisible()

    await page.getByRole("button", { name: "Aksi: Nomor rekening" }).click()
    await page.getByRole("menuitem", { name: "Hapus catatan" }).click()
    await confirm.getByRole("button", { name: "Hapus catatan" }).click()
    await expect(confirm).toBeHidden()
    await expect(noteCard(page, "Nomor rekening")).toHaveCount(0)
    await expect.poll(async () => (await notes(api)).length).toBe(0)

    await page.goto("/pencarian")
    await search(page, "rekening tabungan")
    await expect(page.getByText("Nggak ada yang cocok")).toBeVisible()
  })

  test("NOTE-005 Cari judul/isi/label @P1", async ({ page, user, apiAs }) => {
    const api = await apiAs(user)
    await createNote(api, { title: "Resep rendang", content: "santan dan cabai", tags: ["masak"] })
    await createNote(api, { title: "Ide konten", content: "video tentang rendang", tags: ["ide"] })
    await createNote(api, { title: "Plat nomor", content: "B 1234 XYZ", tags: ["fakta"] })
    await page.goto("/catatan")
    const titles = () => page.getByRole("region", { name: "Daftar catatan" }).getByRole("heading", { level: 2 }).allInnerTexts()
    const box = page.getByRole("textbox", { name: "Cari catatan atau label" })

    await box.fill("rendang")
    await expect.poll(async () => (await titles()).sort()).toEqual(["Ide konten", "Resep rendang"])
    await box.fill("XYZ")
    await expect.poll(titles).toEqual(["Plat nomor"])
    await box.fill("tidak-ada-yang-begini")
    await expect(page.getByText("Catatan tidak ditemukan")).toBeVisible()
    await box.fill("")
    await expect.poll(async () => (await titles()).length).toBe(3)

    const chips = page.getByRole("group", { name: "Saring menurut label" })
    await chips.getByRole("button", { name: /#masak/ }).click()
    await expect.poll(titles).toEqual(["Resep rendang"])
    await chips.getByRole("button", { name: /^Semua/ }).click()
    await expect.poll(async () => (await titles()).length).toBe(3)
  })

  test("NOTE-006 Pencarian memori @P0", async ({ page, user, apiAs }) => {
    test.info().annotations.push({
      type: "partial",
      description: "Embedding diganti tiruan deterministik (kata yang sama = dekat). Kualitas semantik model asli dicek manual.",
    })
    const api = await apiAs(user)
    await createNote(api, { title: "Wifi kantor", content: "Password wifi kantor adalah kopi123", tags: ["fakta"] })
    await createNote(api, { title: "Vendor katering", content: "Jatuh tempo pembayaran vendor katering tanggal 25" })
    await createNote(api, { title: "Hobi", content: "Main badminton tiap Sabtu" })

    await page.goto("/pencarian")
    await search(page, "password wifi kantor")
    const main = page.getByRole("main")
    await expect(main).toContainText("kopi123")
    // Shows where it came from, and does not dress up unrelated notes as answers.
    await expect(main).toContainText(/Catatan|catatan/)
    await expect(main).not.toContainText("badminton")

    await search(page, "jatuh tempo vendor")
    await expect(main).toContainText("tanggal 25")
  })

  test("NOTE-007 Query kosong @P2", async ({ page, user }) => {
    await page.goto("/pencarian")
    const requests: string[] = []
    page.on("request", (r) => {
      if (r.url().includes("/memories/search")) requests.push(r.url())
    })
    await search(page, "    ")
    await page.waitForTimeout(1000)
    expect(requests, "no search request for a blank query").toEqual([])
    await expect(page.getByText("Cari yang kamu titipkan")).toBeVisible()
  })

  test("NOTE-008 Tidak ada hasil @P1", async ({ page, user, apiAs }) => {
    await createNote(await apiAs(user), { title: "Belanja", content: "telur, susu, roti" })
    await page.goto("/pencarian")
    await search(page, "zqxjv kuantum")
    await expect(page.getByText("Nggak ada yang cocok")).toBeVisible()
    await expect(page.getByRole("main")).not.toContainText("telur")
  })

  test("NOTE-009 Isolasi tenant @P0", async ({ page, makeUser, signIn, apiAs }) => {
    const alice = await makeUser({ displayName: "Alice" })
    const bob = await makeUser({ displayName: "Bob" })
    await createNote(await apiAs(bob), { title: "Rahasia Bob", content: "PIN brankas bob 998877" })
    await createNote(await apiAs(alice), { title: "Punya Alice", content: "PIN sepeda alice 1111" })

    await signIn(alice)
    await page.goto("/catatan")
    await expect(page.getByRole("main")).toContainText("Punya Alice")
    await expect(page.getByRole("main")).not.toContainText("Rahasia Bob")
    await page.goto("/pencarian")
    await search(page, "PIN brankas bob")
    await expect(page.getByRole("main")).not.toContainText("998877")

    // And straight at the API, by id.
    const bobsNote = (await notes(await apiAs(bob)))[0]
    const aliceApi = await apiAs(alice)
    expect((await aliceApi.patch(`memories/${bobsNote.id}`, { data: { title: "diambil" } })).status()).toBe(404)
    expect((await aliceApi.delete(`memories/${bobsNote.id}`)).status()).toBe(404)
  })

  test("NOTE-010 Karakter khusus dan panjang @P2", async ({ page, user, apiAs }) => {
    const title = `Tes <img src=x onerror="window.__xss=1"> 🐿️ ñ`
    const content = `<script>window.__xss=2</script> **tebal** ñandú 🐿️ ${"panjang ".repeat(400)}akhir`
    await createNote(await apiAs(user), { title, content })
    let dialogs = 0
    page.on("dialog", (d) => {
      dialogs++
      void d.dismiss()
    })
    await page.goto("/catatan")
    await expect(page.getByRole("heading", { name: title })).toBeVisible()
    await expect(page.getByRole("main")).toContainText("<script>window.__xss=2</script>")
    expect(await page.evaluate(() => (window as unknown as { __xss?: number }).__xss)).toBeUndefined()
    expect(dialogs).toBe(0)

    await page.goto("/pencarian")
    await search(page, "panjang akhir")
    await expect(page.getByRole("main")).toContainText("🐿️")
    expect(await page.evaluate(() => (window as unknown as { __xss?: number }).__xss)).toBeUndefined()
  })
})
