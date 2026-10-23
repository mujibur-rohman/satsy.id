import { test, expect, obsolete } from "../support/fixtures.ts"
import { redeemLinkCode } from "../support/backend.ts"
import { sql, userRow } from "../support/db.ts"
import { createItem, getItem } from "../support/seed.ts"
import { reminderJob } from "../support/queues.ts"
import { jakartaAt } from "../support/ui.ts"
import type { APIRequestContext, Page } from "@playwright/test"

/** Sheet "11 Settings & Channels". */

/** Links a chat account the way the bot would after the user sends the code. */
async function linkChannel(api: APIRequestContext, channel: "telegram" | "whatsapp", chatId: string) {
  const offer = await (await api.post(`channels/${channel}/link-code`)).json()
  const code = offer.code ?? new URL(offer.deepLink).searchParams.get("start")
  const result = redeemLinkCode(code, channel, chatId)
  if (!result.ok) throw new Error(`link ${channel}: ${result.error}`)
}

async function channels(api: APIRequestContext): Promise<{ id: string; channel: string; isActive?: boolean; linkedAt?: string }[]> {
  const body = await (await api.get("channels")).json()
  return Array.isArray(body) ? body : body.channels
}

/** The searchable selects in Settings are inputs: type, then pick. */
async function pickCombo(page: Page, name: string, typed: string, option: RegExp) {
  const box = page.getByRole("combobox", { name, exact: true })
  await box.click()
  await box.fill(typed)
  await page.getByRole("option", { name: option }).click()
}

/** Settings save in two steps: "Simpan perubahan" opens a review, "Ya, simpan" commits. */
async function saveSettings(page: Page) {
  await page.getByRole("button", { name: "Simpan perubahan" }).click()
  await page.getByRole("button", { name: "Ya, simpan" }).click()
}

test.describe("11 Settings & Channels", () => {
  test("SET-001 Ubah nama @P1", async ({ page, user }) => {
    await page.goto("/pengaturan/akun")
    const name = page.getByRole("textbox", { name: "Nama" })
    await name.fill("")
    await page.getByRole("button", { name: "Simpan nama" }).click().catch(() => {})
    await expect(page.getByText("Nama tidak boleh kosong.").or(page.getByRole("button", { name: "Simpan nama", disabled: true }))).toBeVisible()

    await name.fill("Rina Kartika")
    await page.getByRole("button", { name: "Simpan nama" }).click()
    await expect(page.getByText("Nama akun diperbarui")).toBeVisible()
    await expect(page.getByText("Rina Kartika").first()).toBeVisible()
    expect((await userRow(user.id)).display_name).toBe("Rina Kartika")
    await page.goto("/dashboard")
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Rina")
  })

  obsolete("SET-002", "Ganti persona", "Pilihan persona sudah tidak ada di Pengaturan > Preferensi; gaya bicara chat dicek di suite chat.")

  test("SET-003 Ganti timezone @P0", async ({ page, user, apiAs }) => {
    const api = await apiAs(user)
    const due = jakartaAt(2, 9, 0)
    const item = await createItem(api, { kind: "reminder", title: "Tetap di instant yang sama", dueAt: due.toISOString() })
    await page.goto("/pengaturan/preferensi")
    await pickCombo(page, "Zona waktu", "Makassar", /Asia\/Makassar/)
    await saveSettings(page)
    await expect.poll(async () => (await userRow(user.id)).timezone).toBe("Asia/Makassar")

    // By design (UserPreferencesService) an open reminder keeps its wall-clock
    // time: 09:00 WIB becomes 09:00 WITA, one hour earlier as an instant. The
    // delivery job has to move with it, or the reminder fires at the old time.
    const moved = new Date(due.getTime() - 3_600_000).toISOString()
    expect((await getItem(api, item.id))?.dueAt).toBe(moved)
    expect((await reminderJob(item.id))?.runsAt.toISOString(), "job pengiriman ikut pindah").toBe(moved)
    await page.goto("/pengingat")
    await expect(page.getByRole("tabpanel")).toContainText("09.00")
    await page.goto("/dashboard")
    await expect(page.getByRole("main")).toContainText("Asia/Makassar")
  })

  test("SET-004 Ganti bahasa aplikasi @P1", async ({ page, user }) => {
    await page.goto("/pengaturan/preferensi")
    await pickCombo(page, "Bahasa aplikasi", "English", /English/)
    await saveSettings(page)
    await expect.poll(async () => (await userRow(user.id)).locale).toBe("en-US")
    await page.reload()
    await expect(page.getByRole("combobox", { name: "App language" })).toBeVisible()
    await page.goto("/dashboard")
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(/^Good (morning|afternoon|evening),/)
    await expect(page.locator("html")).toHaveAttribute("lang", /en/)
  })

  test("SET-005 Ganti primary channel @P0", async ({ page, makeUser, signIn, apiAs }) => {
    const user = await makeUser({ plan: "pro" })
    await signIn(user)
    const api = await apiAs(user)
    await linkChannel(api, "telegram", `tg-${user.id.slice(0, 8)}`)
    await linkChannel(api, "whatsapp", `62811${Date.now() % 1e7}@c.us`)
    // Linking WhatsApp last made it active; switch back to Telegram from Settings.
    await page.goto("/pengaturan/koneksi")
    await pickCombo(page, "Kirim melalui", "Tele", /Telegram/)
    await saveSettings(page)
    await expect.poll(async () => (await userRow(user.id)).primary_channel).toBe("telegram")
    await page.reload()
    await expect(page.getByRole("combobox", { name: "Kirim melalui", exact: true })).toHaveValue(/Telegram/)
    test.info().annotations.push({ type: "chat", description: "Bahwa pengingat sungguh terkirim hanya ke kanal aktif dicek di suite chat." })
  })

  test("SET-006 Primary channel belum ter-link ditolak @P0", async ({ user, apiAs }) => {
    const api = await apiAs(user)
    await linkChannel(api, "telegram", `tg-${user.id.slice(0, 8)}`)
    const response = await api.patch("users/preferences", { data: { primaryChannel: "whatsapp" } })
    expect([400, 403]).toContain(response.status())
    expect((await userRow(user.id)).primary_channel).toBe("telegram")
  })

  test("SET-007 Reset draft preferensi @P2", async ({ page, user }) => {
    await page.goto("/pengaturan/preferensi")
    const mutations: string[] = []
    page.on("request", (r) => {
      if (r.method() === "PATCH") mutations.push(r.url())
    })
    await pickCombo(page, "Bahasa aplikasi", "English", /English/)
    await expect(page.getByRole("button", { name: "Batalkan" })).toBeEnabled()
    await page.getByRole("button", { name: "Batalkan" }).click()
    await expect(page.getByRole("combobox", { name: "Bahasa aplikasi" })).toHaveValue("Bahasa Indonesia")
    await expect(page.getByRole("button", { name: "Simpan perubahan" })).toBeDisabled()
    expect(mutations).toEqual([])
  })

  test("SET-008 Konfirmasi simpan preferensi @P1", async ({ page, user }) => {
    await page.goto("/pengaturan/preferensi")
    let patches = 0
    page.on("request", (r) => {
      if (r.method() === "PATCH" && r.url().includes("/users/preferences")) patches++
    })
    await pickCombo(page, "Zona waktu", "Jayapura", /Asia\/Jayapura/)

    await page.getByRole("button", { name: "Simpan perubahan" }).click()
    await page.getByRole("button", { name: "Periksa lagi" }).click()
    expect(patches).toBe(0)
    expect((await userRow(user.id)).timezone).toBe("Asia/Jakarta")

    await page.getByRole("button", { name: "Simpan perubahan" }).click()
    const yes = page.getByRole("button", { name: "Ya, simpan" })
    await yes.dblclick()
    await expect.poll(async () => (await userRow(user.id)).timezone).toBe("Asia/Jayapura")
    expect(patches, "klik ganda 'Ya, simpan' tidak boleh menyimpan dua kali").toBe(1)
  })

  test("SET-009 Hubungkan Telegram dari Settings @P0", async ({ page, user, apiAs }) => {
    await page.goto("/pengaturan/koneksi")
    await page.getByRole("button", { name: "Hubungkan Telegram" }).click()
    await expect(page.getByText("Kirim kode ini lewat chat:")).toBeVisible()
    const [offer] = await sql<{ code: string }>("select code from channel_link_codes where user_id = $1 and target_channel = 'telegram' and used_at is null", [user.id])
    await expect(page.getByText(offer.code)).toBeVisible()
    expect(redeemLinkCode(offer.code, "telegram", `tg-set-${user.id.slice(0, 6)}`).ok).toBe(true)

    await expect(page.getByText("Kanal berhasil terhubung.")).toBeVisible({ timeout: 15_000 })
    const telegram = page.getByRole("listitem").filter({ hasText: "Telegram" })
    await expect(telegram).toContainText(/Terhubung|Aktif/)
    expect(redeemLinkCode(offer.code, "telegram", `tg-other-${user.id.slice(0, 6)}`).ok).toBe(false)
  })

  test("SET-010 Hubungkan WhatsApp dari Settings @P0", async ({ page, makeUser, signIn }) => {
    const user = await makeUser({ plan: "pro" })
    await signIn(user)
    await page.goto("/pengaturan/koneksi")
    await page.getByRole("button", { name: "Hubungkan WhatsApp" }).click()
    await expect(page.getByText("Kirim kode ini lewat chat:")).toBeVisible()
    const [offer] = await sql<{ code: string; expires_at: Date }>("select code, expires_at from channel_link_codes where user_id = $1 and target_channel = 'whatsapp' and used_at is null", [user.id])
    await expect(page.getByText(offer.code)).toBeVisible()
    await expect(page.getByText(/Kode berlaku sampai/)).toBeVisible()
    const open = page.getByRole("link", { name: "Buka chat" })
    expect(await open.getAttribute("href")).toBe(`https://wa.me/6281100000000?text=${encodeURIComponent(offer.code)}`)

    expect(redeemLinkCode(offer.code, "whatsapp", "6281277770000@c.us").ok).toBe(true)
    await expect(page.getByText("Kanal berhasil terhubung.")).toBeVisible({ timeout: 15_000 })
    await expect(page.getByRole("listitem").filter({ hasText: "WhatsApp" })).toContainText(/Terhubung|Aktif/)
  })

  test("SET-011 Ganti akun kanal @P1", async ({ page, user, apiAs }) => {
    const api = await apiAs(user)
    await linkChannel(api, "telegram", "tg-akun-lama")
    await page.goto("/pengaturan/koneksi")
    await page.getByRole("listitem").filter({ hasText: "Telegram" }).getByRole("button", { name: "Ganti akun" }).click()
    await expect(page.getByText("Kirim kode ini lewat chat:")).toBeVisible()
    const [offer] = await sql<{ code: string }>("select code from channel_link_codes where user_id = $1 and target_channel = 'telegram' and used_at is null", [user.id])
    expect(redeemLinkCode(offer.code, "telegram", "tg-akun-baru").ok).toBe(true)

    await expect.poll(async () => (await sql<{ channel_user_id: string }>("select channel_user_id from channel_links where user_id = $1 and channel = 'telegram' and is_active", [user.id])).map((r) => r.channel_user_id)).toEqual(["tg-akun-baru"])
  })

  test("SET-012 Putus kanal non-primary @P1", async ({ page, makeUser, signIn, apiAs }) => {
    const user = await makeUser({ plan: "pro" })
    await signIn(user)
    const api = await apiAs(user)
    await linkChannel(api, "whatsapp", "6281200001111@c.us")
    await linkChannel(api, "telegram", `tg-${user.id.slice(0, 8)}`)
    expect((await userRow(user.id)).primary_channel).toBe("telegram")

    await page.goto("/pengaturan/koneksi")
    await page.getByRole("listitem").filter({ hasText: "WhatsApp" }).getByRole("button", { name: "Putuskan" }).click()
    await page.getByRole("dialog").or(page.getByRole("alertdialog")).getByRole("button", { name: "Putuskan" }).click()
    await expect.poll(async () => (await channels(api)).map((c) => c.channel)).toEqual(["telegram"])
    expect((await userRow(user.id)).primary_channel).toBe("telegram")
  })

  test("SET-013 Putus primary channel @P0", async ({ page, makeUser, signIn, apiAs }) => {
    const user = await makeUser({ plan: "pro" })
    await signIn(user)
    const api = await apiAs(user)
    await linkChannel(api, "whatsapp", "6281200002222@c.us")
    await linkChannel(api, "telegram", `tg-${user.id.slice(0, 8)}`)
    await page.goto("/pengaturan/koneksi")
    await page.getByRole("listitem").filter({ hasText: "Telegram" }).getByRole("button", { name: "Putuskan" }).click()
    await page.getByRole("dialog").or(page.getByRole("alertdialog")).getByRole("button", { name: "Putuskan" }).click()
    await page.waitForLoadState("networkidle")

    const left = (await channels(api)).map((c) => c.channel)
    const primary = (await userRow(user.id)).primary_channel
    // Never pointing reminders at a channel that is gone.
    if (left.includes("telegram")) {
      expect(primary).toBe("telegram")
    } else {
      expect(left, `kanal utama "${primary}" sudah diputus, tapi masih jadi tujuan pengingat`).toContain(primary)
    }
  })

  test("SET-014 WhatsApp menurut paket @P0", async ({ page, makeUser, signIn, apiAs }) => {
    const free = await makeUser()
    expect((await (await apiAs(free)).post("channels/whatsapp/link-code")).status()).toBe(403)
    await signIn(free)
    await page.goto("/pengaturan/koneksi")
    await page.getByRole("button", { name: "Hubungkan WhatsApp" }).click()
    await expect(page.getByRole("main")).toContainText(/Small|Pro|paket/i)
    expect(await sql("select 1 from channel_link_codes where user_id = $1 and target_channel = 'whatsapp'", [free.id])).toHaveLength(0)

    const pro = await makeUser({ plan: "pro" })
    expect((await (await apiAs(pro)).post("channels/whatsapp/link-code")).status()).toBeLessThan(300)
    const max = await makeUser({ plan: "max" })
    expect((await (await apiAs(max)).post("channels/whatsapp/link-code")).status()).toBeLessThan(300)
  })
})

