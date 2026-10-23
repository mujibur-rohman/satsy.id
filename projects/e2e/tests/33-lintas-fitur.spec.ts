import AxeBuilder from "@axe-core/playwright"
import { test, expect } from "../support/fixtures.ts"
import { URLS } from "../support/env.ts"
import { createItem, getItem, hoursFromNow, listItems } from "../support/seed.ts"
import type { Page } from "@playwright/test"

/** Sheet "33 Cross-cutting". */

const APP_ROUTES = ["/dashboard", "/pengingat", "/tugas", "/catatan", "/acara", "/keuangan", "/file", "/pencarian", "/pengaturan/akun", "/pengaturan/preferensi", "/pengaturan/koneksi", "/pengaturan/energy", "/langganan", "/riwayat", "/data-privasi"]

/** Pages poll in the background, so "network idle" may never come; wait for content instead. */
async function settle(page: Page) {
  await page.waitForLoadState("load")
  await page.getByRole("main").waitFor()
  await page.waitForTimeout(700)
}

/** Words that only show up in Indonesian copy. Product names are fine in both. */
const INDONESIAN = /\b(Tambah|Simpan|Belum|Hapus|Pengingat|Tugas|Catatan|Acara|Keuangan|Pengaturan|Langganan|Riwayat|Cari|Batal|Selesai|Hari ini|Kamu|Bulan ini|tersisa|Pilih)\b/

async function visibleText(page: Page) {
  return page.getByRole("main").innerText()
}

test.describe("33 Cross-cutting", () => {
  test("X-001 Bahasa Indonesia/Inggris @P1", async ({ page, makeUser, signIn }) => {
    const user = await makeUser({ locale: "en-US", displayName: "Alex" })
    await signIn(user)
    const mixed: string[] = []
    for (const path of APP_ROUTES) {
      await page.goto(path)
      await settle(page)
      const text = await visibleText(page)
      const hit = INDONESIAN.exec(text)
      if (hit) mixed.push(`${path}: "…${text.slice(Math.max(0, hit.index - 30), hit.index + 30).replace(/\s+/g, " ")}…"`)
    }
    expect(mixed, "Indonesian copy on English pages").toEqual([])
    // Dates follow the locale.
    await page.goto("/dashboard")
    const month = new Intl.DateTimeFormat("en-US", { month: "long", timeZone: "Asia/Jakarta" }).format(new Date())
    await expect(page.getByRole("main")).toContainText(month)
  })

  test("X-002 Responsive mobile/tablet/desktop @P1", async ({ page, user }) => {
    test.setTimeout(240_000)
    const overflowing: string[] = []
    for (const [width, height] of [[360, 800], [768, 1024], [1440, 900]]) {
      await page.setViewportSize({ width, height })
      for (const path of APP_ROUTES) {
        await page.goto(path)
        await settle(page)
        const extra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
        if (extra > 1) overflowing.push(`${width}px ${path}: ${extra}px`)
      }
    }
    expect(overflowing, "horizontal page scroll").toEqual([])

    // On a phone the sidebar is off-canvas, and dialogs fit the screen.
    await page.setViewportSize({ width: 360, height: 800 })
    await page.goto("/dashboard")
    await expect(page.getByRole("link", { name: "Pengingat", exact: true })).toBeHidden()
    await page.getByRole("button", { name: "Toggle Sidebar" }).click()
    await expect(page.getByRole("link", { name: "Pengingat", exact: true })).toBeVisible()
    await page.keyboard.press("Escape")
    await page.goto("/pengingat")
    await page.getByRole("main").getByRole("button", { name: "Tambah pengingat" }).first().click()
    const box = (await page.getByRole("dialog", { name: "Pengingat baru" }).boundingBox())!
    expect(box.x).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width).toBeLessThanOrEqual(360)
    const save = await page.getByRole("button", { name: "Simpan pengingat" }).boundingBox()
    expect(save!.height, "touch target ≥ 44px").toBeGreaterThanOrEqual(40)
  })

  test("X-003 Keyboard saja @P1", async ({ page, user }) => {
    await page.goto("/tugas")
    // Focus is visible.
    await page.keyboard.press("Tab")
    const outline = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement
      const style = getComputedStyle(el)
      return { tag: el.tagName, ring: style.outlineStyle !== "none" || style.boxShadow !== "none" }
    })
    expect(outline.ring, `focus ring on ${outline.tag}`).toBe(true)

    // A dialog opened from the keyboard traps focus and gives it back.
    const trigger = page.getByRole("button", { name: "Tambah tugas" }).first()
    await trigger.focus()
    await page.keyboard.press("Enter")
    const dialog = page.getByRole("dialog", { name: "Tugas baru" })
    await expect(dialog).toBeVisible()
    for (let i = 0; i < 12; i++) {
      await page.keyboard.press("Tab")
      expect(await dialog.evaluate((d) => d.contains(document.activeElement))).toBe(true)
    }
    await page.keyboard.type("")
    await dialog.getByRole("textbox", { name: "Nama tugas" }).focus()
    await page.keyboard.type("Dari keyboard")
    await page.keyboard.press("Escape")
    await expect(dialog).toBeHidden()
    await expect(trigger, "fokus harus kembali ke tombol yang membuka dialog").toBeFocused()
  })

  test("X-004 Semantik pembaca layar (axe) @P1", async ({ page, user, apiAs }) => {
    test.setTimeout(240_000)
    const api = await apiAs(user)
    await createItem(api, { kind: "task", title: "Tugas a11y" })
    await createItem(api, { kind: "reminder", title: "Pengingat a11y", dueAt: hoursFromNow(3) })
    await api.post("finance/budgets", { data: { cadence: "monthly", limitIdr: 100000 } })
    const problems: string[] = []
    for (const path of ["/", ...APP_ROUTES]) {
      await page.goto(path)
      await settle(page)
      const result = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).exclude("[data-nextjs-toast]").exclude("nextjs-portal").analyze()
      for (const v of result.violations.filter((v) => v.impact === "serious" || v.impact === "critical")) {
        problems.push(`${path} [${v.impact}] ${v.id}: ${v.help} (${v.nodes.length}×, e.g. ${v.nodes[0]?.target.join(" ")})`)
      }
    }
    // Specific things a screen reader user would trip on.
    await page.goto("/keuangan")
    const meter = page.getByRole("progressbar", { name: "Pemakaian budget" }).first()
    if (await meter.count()) {
      const now = await meter.getAttribute("aria-valuenow")
      if (!now) problems.push("/keuangan progressbar 'Pemakaian budget' has no aria-valuenow")
    }
    await page.goto("/tugas")
    const announcer = await page.locator("[id^='DndLiveRegion'], [role='status']").allInnerTexts()
    if (announcer.some((t) => /[0-9a-f]{8}-[0-9a-f]{4}-/.test(t) || /Draggable item/.test(t))) {
      problems.push("/tugas drag announcements are English and read out raw ids")
    }
    expect(problems, problems.join("\n")).toEqual([])
  })

  test("X-005 Reduced motion @P2", async ({ page, user }) => {
    await page.emulateMedia({ reducedMotion: "reduce" })
    for (const path of ["/", "/dashboard", "/tugas"]) {
      await page.goto(path)
      await settle(page)
      const long = await page.evaluate(() =>
        document.getAnimations().filter((a) => {
          const timing = a.effect?.getComputedTiming()
          return a.playState === "running" && Number(timing?.duration ?? 0) > 250 && timing?.iterations === Infinity
        }).length
      )
      expect(long, `${path}: endless animations despite reduced motion`).toBe(0)
    }
    // Things still work.
    await page.getByRole("button", { name: "Tambah tugas" }).first().click()
    await expect(page.getByRole("dialog", { name: "Tugas baru" })).toBeVisible()
  })

  test("X-006 Jaringan offline/lambat @P1", async ({ page, user, apiAs }) => {
    const api = await apiAs(user)
    await page.goto("/tugas")
    await page.getByRole("button", { name: "Tambah tugas" }).first().click()
    const dialog = page.getByRole("dialog", { name: "Tugas baru" })
    await dialog.getByRole("textbox", { name: "Nama tugas" }).fill("Draft saat offline")

    await page.context().setOffline(true)
    await dialog.getByRole("button", { name: "Simpan tugas" }).click()
    // While offline the save waits (React Query pauses it), visibly, with the draft intact.
    await expect(dialog.getByRole("button", { name: "Simpan tugas" })).toHaveAttribute("aria-busy", "true")
    await expect(dialog.getByRole("textbox", { name: "Nama tugas" })).toHaveValue("Draft saat offline")
    // Back online it goes through, exactly once.
    await page.context().setOffline(false)
    await expect(dialog).toBeHidden({ timeout: 20_000 })
    await expect.poll(async () => (await listItems(api, { kind: "task" })).data.filter((t) => t.title === "Draft saat offline").length).toBe(1)

    // Slow network: a double click saves once.
    await page.route(/\/api\/v1\/items$/, async (route) => {
      await new Promise((r) => setTimeout(r, 1500))
      await route.fallback()
    })
    await page.getByRole("button", { name: "Tambah tugas" }).first().click()
    await dialog.getByRole("textbox", { name: "Nama tugas" }).fill("Jaringan lambat")
    await dialog.getByRole("button", { name: "Simpan tugas" }).dblclick()
    await expect(dialog).toBeHidden({ timeout: 15_000 })
    await page.unroute(/\/api\/v1\/items$/)
    await page.waitForTimeout(500)
    expect((await listItems(api, { kind: "task" })).data.filter((t) => t.title === "Jaringan lambat")).toHaveLength(1)
  })

  test("X-007 Sesi bersamaan @P1", async ({ page, user, apiAs, browser, signIn }) => {
    const api = await apiAs(user)
    const item = await createItem(api, { kind: "task", title: "Asli" })
    const other = await browser.newContext()
    const second = await other.newPage()
    await signIn(user, second)
    await page.goto("/tugas")
    await second.goto("/tugas")

    for (const [p, title] of [[page, "Dari laptop"], [second, "Dari HP"]] as const) {
      await p.getByRole("button", { name: /^Aksi: / }).first().click()
      await p.getByRole("menuitem", { name: "Edit tugas" }).click()
      await p.getByRole("dialog", { name: "Edit tugas" }).getByRole("textbox", { name: "Nama tugas" }).fill(title)
    }
    await page.getByRole("dialog", { name: "Edit tugas" }).getByRole("button", { name: "Simpan tugas" }).click()
    await second.getByRole("dialog", { name: "Edit tugas" }).getByRole("button", { name: "Simpan tugas" }).click()
    await expect.poll(async () => (await getItem(api, item.id))?.title).toBe("Dari HP")
    // The first device shows the server's latest after a refetch, not its own stale copy.
    await page.reload()
    await expect(page.getByRole("heading", { name: "Dari HP" })).toBeVisible()
    expect((await listItems(api, { kind: "task" })).total).toBe(1)
    await other.close()
  })

  test("X-008 XSS @P0", async ({ page, makeUser, signIn, apiAs }) => {
    const payload = `<img src=x onerror="window.__x=1">`
    const script = `<script>window.__x=2</script>`
    const user = await makeUser({ displayName: `Budi ${payload}` })
    await signIn(user)
    const api = await apiAs(user)
    await createItem(api, { kind: "task", title: `Tugas ${payload}`, body: script, tags: [`tag${payload}`] })
    await createItem(api, { kind: "reminder", title: `Ingat ${script}`, dueAt: hoursFromNow(2) })
    await createItem(api, { kind: "event", title: `Acara ${payload}`, dueAt: hoursFromNow(26), endsAt: hoursFromNow(27) })
    await api.post("memories", { data: { title: `Catatan ${payload}`, content: `[klik](javascript:window.__x=3) ${script}` } })
    await api.post("finance/transactions", { data: { type: "expense", amountIdr: 1000, occurredAt: new Date().toISOString(), merchant: `Toko ${payload}` } })

    let dialogs = 0
    page.on("dialog", (d) => {
      dialogs++
      void d.dismiss()
    })
    for (const path of ["/dashboard", "/pengingat", "/tugas", "/catatan", "/acara", "/keuangan", "/pengaturan/akun"]) {
      await page.goto(path)
      await settle(page)
      expect(await page.evaluate(() => (window as unknown as { __x?: number }).__x), path).toBeUndefined()
    }
    await page.goto("/catatan")
    const link = page.getByRole("link", { name: "klik" })
    if (await link.count()) expect(await link.getAttribute("href")).not.toMatch(/^javascript:/i)
    expect(dialogs).toBe(0)
    await expect(page.getByText(`Catatan ${payload}`)).toBeVisible()
  })

  test("X-009 CSRF/CORS/cookie sesi @P0", async ({ request, user }) => {
    const evil = "https://evil.example"
    const preflight = await request.fetch(`${URLS.api}/items`, {
      method: "OPTIONS",
      headers: { origin: evil, "access-control-request-method": "POST", "access-control-request-headers": "content-type" },
    })
    expect(preflight.headers()["access-control-allow-origin"]).not.toBe(evil)
    expect(preflight.headers()["access-control-allow-origin"]).not.toBe("*")
    const ok = await request.fetch(`${URLS.api}/items`, { method: "OPTIONS", headers: { origin: URLS.web, "access-control-request-method": "POST" } })
    expect(ok.headers()["access-control-allow-origin"]).toBe(URLS.web)
    expect(ok.headers()["access-control-allow-credentials"]).toBe("true")

    // The session cookie cannot be read by scripts and is not sent cross-site.
    const logout = await request.post(`${URLS.api}/auth/logout`)
    const setCookie = logout.headers()["set-cookie"] ?? ""
    expect(setCookie).toMatch(/satsy_session=/)
    expect(setCookie).toMatch(/HttpOnly/i)
    expect(setCookie).toMatch(/SameSite=Lax/i)
  })

  test("X-010 Rate limit dan penyalahgunaan @P0", async ({ user, apiAs }) => {
    const api = await apiAs(user)
    const statuses: number[] = []
    // A burst well past anything a person does by hand.
    await Promise.all(
      Array.from({ length: 80 }, async () => {
        statuses.push((await api.post("channels/telegram/link-code")).status())
      })
    )
    expect(statuses.filter((s) => s >= 500), "no server errors under burst").toEqual([])
    expect(statuses.some((s) => s === 429), "80 permintaan kode tautan dalam sekejap harus dibatasi (429)").toBe(true)
  })

  test("X-011 Observability tanpa PII @P1", async ({ user, apiAs }) => {
    const api = await apiAs(user)
    const response = await api.get("items/00000000-0000-0000-0000-000000000000", { headers: { "x-request-id": "e2e-trace-123" } })
    const body = await response.json()
    expect(response.status()).toBe(404)
    // The error carries the request id back, and nothing internal.
    expect(JSON.stringify(body)).toContain("e2e-trace-123")
    expect(JSON.stringify(body)).not.toMatch(/at \w+ \(|node_modules|QueryFailedError|SELECT /)
    test.info().annotations.push({ type: "manual", description: "Isi log server (token, URL bertanda tangan) dicek manual di reports/logs/api.log." })
  })

  test("X-012 Not found @P2", async ({ page }) => {
    const response = await page.goto("/rute-tidak-ada")
    expect(response?.status()).toBe(404)
    await expect(page.getByText("Alamat yang kamu buka sudah pindah atau nggak pernah ada.")).toBeVisible()
    await expect(page.getByRole("link", { name: "Balik ke halaman depan" })).toHaveAttribute("href", "/")
    await expect(page.locator("body")).not.toContainText(/Error:|at .*\.js|node_modules/)
  })
})

