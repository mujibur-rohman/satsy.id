import { readFileSync } from "node:fs"
import { test, expect, manual } from "../support/fixtures.ts"
import { sql } from "../support/db.ts"
import { URLS } from "../support/env.ts"
import { drag } from "../support/ui.ts"
import type { APIRequestContext, Page } from "@playwright/test"

/** Sheet "08 File Manager". */

interface Attachment {
  id: string
  filename: string
  mimeType: string
  sizeBytes: number
  folderId: string | null
  shareUrl?: string | null
  extractionStatus?: string
}

async function attachments(api: APIRequestContext, params: Record<string, string> = {}): Promise<Attachment[]> {
  return (await (await api.get("attachments", { params: { limit: "100", ...params } })).json()).attachments
}

async function trash(api: APIRequestContext): Promise<Attachment[]> {
  return (await (await api.get("attachments/trash")).json()).attachments
}

async function storageUsed(api: APIRequestContext): Promise<number> {
  return (await (await api.get("billing")).json()).storage.usedBytes
}

async function createFolder(api: APIRequestContext, name: string, parentId: string | null = null): Promise<{ id: string; name: string }> {
  const response = await api.post("folders", { data: { name, parentId } })
  if (!response.ok()) throw new Error(`POST /folders ${response.status()}: ${await response.text()}`)
  return response.json()
}

async function upload(page: Page, files: string[]) {
  const chooser = page.waitForEvent("filechooser")
  await page.getByRole("button", { name: "Unggah" }).click()
  await (await chooser).setFiles(files)
  await expect(page.getByRole("complementary", { name: "Progres unggahan" })).toContainText(`${files.length} file selesai`, { timeout: 30_000 })
}

const fileTile = (page: Page, name: string) => page.getByRole("button", { name: new RegExp(`^${name.replace(/\./g, "\\.")}, klik untuk memilih`) })

async function fileAction(page: Page, name: string, action: string) {
  await page.getByRole("button", { name: `Aksi untuk ${name}` }).click()
  await page.getByRole("menuitem", { name: action, exact: true }).click()
}

test.describe("08 File Manager", () => {
  test("FILE-001 Upload file @P0", async ({ page, user, apiAs }) => {
    const api = await apiAs(user)
    const before = await storageUsed(api)
    await page.goto("/file")
    await upload(page, ["fixtures/invoice.pdf", "fixtures/foto.png"])

    await expect(fileTile(page, "invoice.pdf")).toContainText("601 B")
    await expect(fileTile(page, "invoice.pdf")).toContainText("Dokumen")
    await expect(fileTile(page, "foto.png")).toContainText("156 B")
    await expect(page.getByRole("img", { name: "Pratinjau foto.png" })).toBeVisible()

    const files = await attachments(api)
    expect(files.map((f) => [f.filename, f.mimeType, f.sizeBytes]).sort()).toEqual([
      ["foto.png", "image/png", 156],
      ["invoice.pdf", "application/pdf", 601],
    ])
    await expect.poll(() => storageUsed(api)).toBe(before + 757)
  })

  test("FILE-002 Upload ke folder aktif @P1", async ({ page, user, apiAs }) => {
    const api = await apiAs(user)
    const folder = await createFolder(api, "Kontrak 2026")
    await page.goto(`/file/${folder.id}`)
    await expect(page.getByRole("navigation", { name: "Lokasi folder" })).toContainText("Kontrak 2026")
    await upload(page, ["fixtures/invoice.pdf"])
    await expect(page).toHaveURL(`${URLS.web}/file/${folder.id}`)
    const [file] = await attachments(api)
    expect(file.folderId).toBe(folder.id)
  })

  test("FILE-003 Storage penuh @P0", async ({ page, user, apiAs }) => {
    const api = await apiAs(user)
    // Fill the free plan's 50 MB with one big file that is already there.
    await sql(
      `insert into attachments (user_id, filename, mime_type, size_bytes, storage_key, extraction_status)
       values ($1, 'arsip-besar.zip', 'application/zip', 52428800, 'e2e/penuh', 'skipped')`,
      [user.id]
    )
    const before = await storageUsed(api)
    await page.goto("/file")
    const chooser = page.waitForEvent("filechooser")
    await page.getByRole("button", { name: "Unggah" }).click()
    await (await chooser).setFiles(["fixtures/invoice.pdf"])

    const panel = page.getByRole("complementary", { name: "Progres unggahan" })
    await expect(panel).toContainText("Gagal", { timeout: 20_000 })
    // Says what to do about it.
    await expect(panel).toContainText("Penyimpananmu penuh. Hapus file yang nggak kepakai dulu, atau upgrade paket.")
    expect((await attachments(api)).map((f) => f.filename)).toEqual(["arsip-besar.zip"])
    expect(await storageUsed(api)).toBe(before)
  })

  test("FILE-004 Buat folder root dan nested @P0", async ({ page, user, apiAs }) => {
    await page.goto("/file")
    await page.getByRole("button", { name: "Folder baru" }).click()
    let dialog = page.getByRole("dialog", { name: "Folder baru" })
    await dialog.getByRole("textbox", { name: "Nama folder" }).fill("Kontrak 2026")
    await dialog.getByRole("button", { name: "Buat folder" }).click()
    await expect(dialog).toBeHidden()

    await page.getByRole("button", { name: /^Kontrak 2026 / }).click()
    await expect(page).toHaveURL(/\/file\/[0-9a-f-]{36}$/)
    await page.getByRole("button", { name: "Folder baru" }).click()
    dialog = page.getByRole("dialog", { name: "Folder baru" })
    await dialog.getByRole("textbox", { name: "Nama folder" }).fill("Subfolder")
    await dialog.getByRole("button", { name: "Buat folder" }).click()
    await page.getByRole("button", { name: /^Subfolder / }).click()

    const crumbs = page.getByRole("navigation", { name: "Lokasi folder" })
    await expect(crumbs).toContainText(/Semua file.*Kontrak 2026.*Subfolder/)
    const subId = page.url().split("/").at(-1)!
    const path = await (await (await apiAs(user)).get(`folders/${subId}/path`)).json()
    const names = (path.folders as { name: string }[]).map((f) => f.name)
    expect(names).toEqual(["Kontrak 2026", "Subfolder"])
  })

  test("FILE-005 Validasi nama folder @P1", async ({ page, user, apiAs }) => {
    const api = await apiAs(user)
    await page.goto("/file")
    await page.getByRole("button", { name: "Folder baru" }).click()
    const dialog = page.getByRole("dialog", { name: "Folder baru" })
    await expect(dialog.getByRole("button", { name: "Buat folder" })).toBeDisabled()
    await dialog.getByRole("textbox", { name: "Nama folder" }).fill("   ")
    await expect(dialog.getByRole("button", { name: "Buat folder" })).toBeDisabled()
    await dialog.getByRole("button", { name: "Batal" }).click()

    expect((await api.post("folders", { data: { name: "x".repeat(300) } })).status()).toBe(400)
    await createFolder(api, "Dobel")
    const second = await api.post("folders", { data: { name: "Dobel" } })
    // Either refused, or kept apart; never a 500 and never a broken tree.
    expect(second.status()).toBeLessThan(500)
    const list = (await (await api.get("folders")).json()).folders as { name: string }[]
    expect(list.filter((f) => f.name.length > 255)).toHaveLength(0)
  })

  test("FILE-006 Rename file dan folder @P1", async ({ page, user, apiAs }) => {
    const api = await apiAs(user)
    await createFolder(api, "Lama")
    await page.goto("/file")
    await upload(page, ["fixtures/invoice.pdf"])

    await fileAction(page, "invoice.pdf", "Ganti nama")
    let dialog = page.getByRole("dialog", { name: "Ganti nama file" })
    await dialog.getByRole("textbox").fill("tagihan-oktober.pdf")
    await dialog.getByRole("button", { name: "Simpan" }).click()
    await expect(fileTile(page, "tagihan-oktober.pdf")).toBeVisible()

    await page.getByRole("button", { name: "Aksi untuk Lama" }).click()
    await page.getByRole("menuitem", { name: "Ganti nama" }).click()
    dialog = page.getByRole("dialog", { name: "Ganti nama folder" })
    await dialog.getByRole("textbox").fill("Baru")
    await dialog.getByRole("button", { name: "Simpan" }).click()
    await expect(page.getByRole("button", { name: /^Baru / })).toBeVisible()

    await page.reload()
    const [file] = await attachments(api)
    expect(file.filename).toBe("tagihan-oktober.pdf")
    expect(file.mimeType).toBe("application/pdf")
    expect(file.sizeBytes).toBe(601)
  })

  test("FILE-007 Pindahkan file tunggal @P0", async ({ page, user, apiAs }) => {
    const api = await apiAs(user)
    const root = await createFolder(api, "Arsip")
    const nested = await createFolder(api, "2026", root.id)
    await page.goto("/file")
    await upload(page, ["fixtures/invoice.pdf"])
    await fileAction(page, "invoice.pdf", "Pindahkan")
    const dialog = page.getByRole("dialog").filter({ hasText: "Pilih folder tujuannya." })
    await dialog.getByRole("button", { name: /Arsip/ }).click()
    await dialog.getByRole("button", { name: /2026/ }).click()
    await dialog.getByRole("button", { name: "Pindahkan", exact: true }).click()
    await expect(dialog).toBeHidden()

    const files = await attachments(api)
    expect(files).toHaveLength(1)
    expect(files[0].folderId).toBe(nested.id)
    await page.goto(`/file/${nested.id}`)
    await expect(fileTile(page, "invoice.pdf")).toBeVisible()
  })

  test("FILE-008 Multi-select dan pindahkan @P1", async ({ page, user, apiAs }) => {
    const api = await apiAs(user)
    const target = await createFolder(api, "Tujuan")
    await page.goto("/file")
    await upload(page, ["fixtures/invoice.pdf", "fixtures/foto.png"])
    await page.getByRole("button", { name: "Pilih", exact: true }).click()
    await fileTile(page, "invoice.pdf").click()
    await fileTile(page, "foto.png").click()
    await expect(page.getByText("2 item dipilih")).toBeVisible()
    await page.getByRole("button", { name: "Pindahkan", exact: true }).first().click()
    const dialog = page.getByRole("dialog").filter({ hasText: "Pilih folder tujuannya." })
    await dialog.getByRole("button", { name: /Tujuan/ }).click()
    await dialog.getByRole("button", { name: "Pindahkan", exact: true }).click()
    await expect(dialog).toBeHidden()

    await expect.poll(async () => (await attachments(api)).every((f) => f.folderId === target.id)).toBe(true)
    // Selection is cleared afterwards.
    await expect(page.getByText("2 item dipilih")).toHaveCount(0)
  })

  test("FILE-009 Drag-drop dan tolak pindah ke diri sendiri @P1", async ({ page, user, apiAs }) => {
    const api = await apiAs(user)
    const folder = await createFolder(api, "Tarik ke sini")
    const child = await createFolder(api, "Anak", folder.id)
    await page.goto("/file")
    await upload(page, ["fixtures/foto.png"])
    await expect(async () => {
      await drag(page, fileTile(page, "foto.png"), page.getByRole("button", { name: /^Tarik ke sini / }))
      await expect.poll(async () => (await attachments(api))[0].folderId, { timeout: 3_000 }).toBe(folder.id)
    }).toPass({ timeout: 20_000 })

    // A folder cannot go inside itself or its own child.
    expect((await api.patch(`folders/${folder.id}`, { data: { parentId: folder.id } })).status()).toBe(400)
    expect((await api.patch(`folders/${folder.id}`, { data: { parentId: child.id } })).status()).toBe(400)
  })

  test("FILE-010 Tampilan list/grid dan urutan @P2", async ({ page, user }) => {
    await page.goto("/file")
    await upload(page, ["fixtures/invoice.pdf", "fixtures/foto.png"])
    const views = page.getByRole("group", { name: "Pilih tampilan file" })
    await views.getByRole("button", { name: "Tampilan daftar" }).click()
    await expect(views.getByRole("button", { name: "Tampilan daftar" })).toHaveAttribute("aria-pressed", "true")
    await expect(page.getByRole("button", { name: "Aksi untuk invoice.pdf" })).toBeVisible()
    await page.reload()
    await expect(page.getByRole("group", { name: "Pilih tampilan file" }).getByRole("button", { name: "Tampilan daftar" })).toHaveAttribute("aria-pressed", "true")

    const sort = page.getByRole("combobox", { name: "Urutkan" })
    await sort.click()
    const options = await page.getByRole("option").allInnerTexts()
    await page.keyboard.press("Escape")
    expect(options.length).toBeGreaterThan(1)
    const names = () => page.getByRole("button", { name: /klik untuk memilih/ }).evaluateAll((els) => els.map((e) => e.getAttribute("aria-label")!.split(",")[0]))
    for (const option of options) {
      await sort.click()
      await page.getByRole("option", { name: option, exact: true }).click()
      // The list refetches after a sort change; wait for it to come back.
      await expect.poll(async () => (await names()).sort()).toEqual(["foto.png", "invoice.pdf"])
      if (/nama.*a.?z|a–z|a-z/i.test(option)) expect(await names()).toEqual(["foto.png", "invoice.pdf"])
      if (/terbesar|ukuran/i.test(option)) expect((await names())[0]).toBe("invoice.pdf")
    }
  })

  test("FILE-011 Cari dan muat lebih banyak @P1", async ({ page, user, apiAs }) => {
    await sql(
      `insert into attachments (user_id, filename, mime_type, size_bytes, storage_key, extraction_status, created_at)
       select $1, 'arsip-' || lpad(g::text, 2, '0') || '.txt', 'text/plain', 10, 'e2e/arsip-' || g, 'skipped', now() - (g || ' minutes')::interval
       from generate_series(1, 35) g`,
      [user.id]
    )
    await page.goto("/file")
    const tiles = page.getByRole("button", { name: /klik untuk memilih/ })
    await expect(tiles).toHaveCount(30)
    await page.getByRole("button", { name: "Muat lebih banyak" }).click()
    await expect(tiles).toHaveCount(35)
    const labels = await tiles.evaluateAll((els) => els.map((e) => e.getAttribute("aria-label")!.split(",")[0]))
    expect(new Set(labels).size).toBe(35)

    await page.getByRole("textbox", { name: "Cari file" }).fill("arsip-07")
    await expect(tiles).toHaveCount(1)
    await expect(fileTile(page, "arsip-07.txt")).toBeVisible()
  })

  test("FILE-012 Unduh file @P0", async ({ page, user, apiAs, makeUser }) => {
    await page.goto("/file")
    await upload(page, ["fixtures/invoice.pdf"])
    const downloading = page.waitForEvent("download")
    await fileAction(page, "invoice.pdf", "Unduh")
    const download = await downloading
    expect(download.suggestedFilename()).toBe("invoice.pdf")
    const bytes = readFileSync((await download.path())!)
    expect(bytes.equals(readFileSync("fixtures/invoice.pdf"))).toBe(true)

    const [file] = await attachments(await apiAs(user))
    const stranger = await apiAs(await makeUser())
    expect((await stranger.get(`attachments/${file.id}/url`)).status()).toBe(404)
  })

  test("FILE-013 Tautan publik @P0", async ({ page, user, browser }) => {
    await page.goto("/file")
    await upload(page, ["fixtures/invoice.pdf"])
    const [share] = await Promise.all([
      page.waitForResponse((r) => /\/attachments\/[0-9a-f-]+\/share$/.test(r.url()) && r.request().method() === "POST"),
      fileAction(page, "invoice.pdf", "Bagikan"),
    ])
    const body = await share.json()
    const url: string = body.url ?? body.shareUrl
    expect(url).toMatch(/\/f\/[\w-]+$/)

    // Someone with the link and no account.
    const stranger = await browser.newContext()
    const publicPage = await stranger.newPage()
    await publicPage.goto(new URL(url).pathname)
    await expect(publicPage.getByText("invoice.pdf")).toBeVisible()
    await expect(publicPage.getByText(user.email)).toHaveCount(0)
    await expect(publicPage.getByText(user.displayName)).toHaveCount(0)
    // The download keeps the file's own name instead of the storage key.
    const [fileRequest] = await Promise.all([
      publicPage.waitForRequest((r) => r.url().includes("/s3/")),
      publicPage.getByRole("button", { name: "Unduh file" }).click(),
    ])
    const disposition = new URL(fileRequest.url()).searchParams.get("response-content-disposition") ?? ""
    expect(disposition, "tautan publik harus mengunduh sebagai invoice.pdf, bukan membuka file bernama acak").toMatch(/attachment.*invoice\.pdf/)
    await stranger.close()
  })

  test("FILE-014 Cabut tautan @P0", async ({ page, user, apiAs, playwright }) => {
    const api = await apiAs(user)
    await page.goto("/file")
    await upload(page, ["fixtures/invoice.pdf"])
    const [file] = await attachments(api)
    const shared = await (await api.post(`attachments/${file.id}/share`)).json()
    const token = new URL(shared.url ?? shared.shareUrl).pathname.split("/").at(-1)!
    await page.reload()

    await fileAction(page, "invoice.pdf", "Cabut tautan")
    const anon = await playwright.request.newContext({ baseURL: `${URLS.api}/` })
    await expect.poll(async () => (await anon.get(`attachments/shared/${token}`)).status()).toBe(404)
    expect((await anon.get(`attachments/shared/${token}/url`)).status()).toBe(404)
    await anon.dispose()
  })

  test("FILE-015 Buang ke sampah @P0", async ({ page, user, apiAs }) => {
    const api = await apiAs(user)
    const folder = await createFolder(api, "Folder buang")
    await page.goto(`/file/${folder.id}`)
    await upload(page, ["fixtures/foto.png"])
    await page.goto("/file")
    await upload(page, ["fixtures/invoice.pdf"])

    await fileAction(page, "invoice.pdf", "Buang ke sampah")
    await page.getByRole("button", { name: "Aksi untuk Folder buang" }).click()
    await page.getByRole("menuitem", { name: /sampah/i }).click()
    const confirm = page.getByRole("alertdialog")
    if (await confirm.isVisible().catch(() => false)) await confirm.getByRole("button", { name: /sampah|Buang/i }).click()

    await expect(fileTile(page, "invoice.pdf")).toHaveCount(0)
    await expect(page.getByRole("button", { name: /^Folder buang / })).toHaveCount(0)
    expect(await attachments(api)).toHaveLength(0)
    await page.getByRole("button", { name: "Sampah" }).click()
    await expect(page).toHaveURL(/\/file\/sampah$/)
    await expect(page.getByRole("main")).toContainText("invoice.pdf")
    await expect(page.getByRole("main")).toContainText("Folder buang")
  })

  test("FILE-016 Pulihkan dari sampah @P0", async ({ page, user, apiAs }) => {
    const api = await apiAs(user)
    const folder = await createFolder(api, "Asal")
    await page.goto(`/file/${folder.id}`)
    await upload(page, ["fixtures/invoice.pdf"])
    const [file] = await attachments(api)
    await api.delete(`attachments/${file.id}`)

    await page.goto("/file/sampah")
    await fileAction(page, "invoice.pdf", "Pulihkan")
    await expect(page.getByText("Sampah kosong")).toBeVisible()
    const [restored] = await attachments(api)
    expect(restored.folderId).toBe(folder.id)
    expect((await api.get(`attachments/${restored.id}/url`)).status()).toBe(200)
  })

  test("FILE-017 Hapus permanen @P0", async ({ page, user, apiAs }) => {
    const api = await apiAs(user)
    await page.goto("/file")
    await upload(page, ["fixtures/invoice.pdf"])
    const [file] = await attachments(api)
    const objectUrl = (await (await api.get(`attachments/${file.id}/url`)).json()).url as string
    const shared = await (await api.post(`attachments/${file.id}/share`)).json()
    const token = new URL(shared.url ?? shared.shareUrl).pathname.split("/").at(-1)!
    const used = await storageUsed(api)
    await api.delete(`attachments/${file.id}`)

    await page.goto("/file/sampah")
    await fileAction(page, "invoice.pdf", "Hapus permanen")
    const confirm = page.getByRole("alertdialog")
    if (await confirm.isVisible().catch(() => false)) await confirm.getByRole("button", { name: "Hapus permanen" }).click()
    await expect(page.getByText("Sampah kosong")).toBeVisible()

    expect(await trash(api)).toHaveLength(0)
    await expect.poll(() => storageUsed(api)).toBe(used - 601)
    // The object itself is gone from storage, and the old links are dead.
    expect((await fetch(objectUrl)).status).toBe(404)
    expect((await fetch(`${URLS.api}/attachments/shared/${token}`)).status).toBe(404)
  })

  manual("FILE-018", "File content unreadable", "Upload dari web sengaja tidak dibaca isinya (extractionStatus 'skipped'); pembacaan isi hanya untuk file yang dikirim lewat chat, jadi masuk suite chat.")

  test("FILE-019 Isolasi dan traversal @P0", async ({ page, user, apiAs, makeUser }) => {
    const api = await apiAs(user)
    await page.goto("/file")
    await upload(page, ["fixtures/invoice.pdf"])
    const [mine] = await attachments(api)
    const folder = await createFolder(api, "Privat")

    const other = await apiAs(await makeUser())
    for (const [method, path] of [
      ["get", `attachments/${mine.id}/url`],
      ["patch", `attachments/${mine.id}`],
      ["delete", `attachments/${mine.id}`],
      ["post", `attachments/${mine.id}/share`],
      ["get", `folders/${folder.id}/path`],
      ["delete", `folders/${folder.id}`],
    ] as const) {
      const response = await other[method](path, method === "patch" ? { data: { filename: "x" } } : undefined)
      expect([403, 404], `${method.toUpperCase()} ${path}`).toContain(response.status())
    }
    expect((await other.get("attachments/..%2F..%2Fetc%2Fpasswd/url")).status()).toBeGreaterThanOrEqual(400)
    expect((await other.get("attachments/..%2F..%2Fetc%2Fpasswd/url")).status()).toBeLessThan(500)

    // A name with ../ is just a name.
    const odd = await createFolder(api, "../../etc")
    expect(odd.name).toBe("../../etc")
    expect(await attachments(other)).toHaveLength(0)
  })
})
