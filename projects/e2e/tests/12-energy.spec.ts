import { test, expect, manual } from "../support/fixtures.ts"
import { sql } from "../support/db.ts"
import { settleLatestPayment } from "../support/payments.ts"
import { createItem } from "../support/seed.ts"
import { loose } from "../support/ui.ts"
import type { APIRequestContext } from "@playwright/test"

/** Sheet "12 Energy". */

interface Energy {
  tier: string
  period: string
  refillsOn: string
  limit: number
  purchased: number
  spent: number
  remaining: number
}

const energy = async (api: APIRequestContext): Promise<Energy> => (await api.get("energy")).json()

/** Marks `spent` energy as used in the current cycle, as chat replies would. */
async function spend(api: APIRequestContext, userId: string, spent: number) {
  const { period } = await energy(api)
  await sql(
    `insert into energy_usage (user_id, period, spent) values ($1, $2, $3)
     on conflict (user_id, period) do update set spent = excluded.spent`,
    [userId, period, spent]
  )
}

test.describe("12 Energy", () => {
  test("ENG-001 Tampilan saldo @P0", async ({ page, user, apiAs }) => {
    const api = await apiAs(user)
    const e = await energy(api)
    expect(e).toMatchObject({ tier: "free", limit: 0, spent: 0, remaining: 0 })
    await page.goto("/pengaturan/energy")
    const meter = page.getByRole("region", { name: "Energy bulan ini" })
    await expect(meter).toContainText(loose("0 dari 0 energy tersisa"))
    await expect(meter).toContainText("Paket Gratis mendapat 0 energy bulanan")
    await expect(meter).not.toContainText("Terisi penuh lagi")
    await expect(page.getByRole("link", { name: /Energy Sisa 0\/0/ })).toBeVisible()
  })

  manual("ENG-002", "Satu balasan chat memakai satu energy", "Dicek di suite chat.")
  manual("ENG-003", "Voice/file memakai satu energy", "Dicek di suite chat.")

  test("ENG-004 Dashboard tidak memakai energy @P0", async ({ page, user, apiAs }) => {
    const api = await apiAs(user)
    const before = await energy(api)
    const item = await createItem(api, { kind: "task", title: "Tidak bayar energy" })
    await api.patch(`items/${item.id}`, { data: { title: "Masih gratis" } })
    await api.post(`items/${item.id}/complete`)
    await api.delete(`items/${item.id}`)
    await api.post("memories", { data: { title: "Catatan", content: "gratis" } })
    await api.post("finance/transactions", { data: { type: "expense", amountIdr: 1000, occurredAt: new Date().toISOString() } })
    await page.goto("/dashboard")
    await page.getByRole("button", { name: "Tambah tugas" }).click()
    await page.getByRole("dialog").getByRole("textbox", { name: "Nama tugas" }).fill("Dari UI")
    await page.getByRole("dialog").getByRole("button", { name: "Simpan tugas" }).click()
    await expect(page.getByRole("dialog")).toBeHidden()
    expect((await energy(api)).spent).toBe(before.spent)
  })

  manual("ENG-005", "Reminder delivery tidak memakai energy", "Pengiriman pesan pengingat dicek di suite chat.")

  test("ENG-006 Saldo rendah @P1", async ({ page, user, apiAs }) => {
    // Small: 100 a month, low means 10 left.
    await sql("update users set plan = 'small', plan_expires_at = now() + interval '1 month' where id = $1", [user.id])
    await spend(await apiAs(user), user.id, 90)
    await page.goto("/pengaturan/energy")
    await expect(page.getByRole("region", { name: "Energy bulan ini" })).toContainText("Hampir habis")
    await expect(page.getByRole("link", { name: /Energy Sisa 10\/100/ })).toBeVisible()
  })

  test("ENG-007 Energy habis @P0", async ({ page, user, apiAs }) => {
    const api = await apiAs(user)
    await spend(api, user.id, 0)
    const e = await energy(api)
    await page.goto("/pengaturan/energy")
    await expect(page.getByRole("region", { name: "Energy bulan ini" })).toContainText("Habis")
    await expect(page.getByRole("link", { name: /Energy/ }).filter({ hasText: /0 energy bulanan/ })).toBeVisible()
    // A way out: buy more, or upgrade.
    await expect(page.getByRole("button", { name: "Lanjut ke pembayaran" })).toBeVisible()
    expect(e.refillsOn).toMatch(/^\d{4}-\d{2}-\d{2}$/)

    // The dashboard keeps working without energy.
    await page.goto("/tugas")
    await page.getByRole("button", { name: "Tambah tugas" }).first().click()
    await page.getByRole("dialog").getByRole("textbox", { name: "Nama tugas" }).fill("Tetap bisa")
    await page.getByRole("dialog").getByRole("button", { name: "Simpan tugas" }).click()
    await expect(page.getByRole("heading", { name: "Tetap bisa" })).toBeVisible()
    test.info().annotations.push({ type: "chat", description: "Penolakan pesan chat saat energy habis dicek di suite chat." })
  })

  test("ENG-008 Refill bulanan @P0", async ({ makeUser, apiAs }) => {
    // Free stays at zero even after a new monthly cycle.
    const user = await makeUser()
    await sql("update users set energy_anchor_at = now() - interval '31 days' where id = $1", [user.id])
    const api = await apiAs(user)
    const current = await energy(api)
    await sql("insert into energy_usage (user_id, period, spent) values ($1, ($2::date - interval '1 month')::date, 20)", [user.id, current.period])

    const after = await energy(api)
    expect(after.remaining).toBe(0)
    expect(after.spent).toBe(0)
    expect(new Date(after.refillsOn).getTime()).toBeGreaterThan(Date.now())
    const days = (new Date(after.refillsOn).getTime() - new Date(after.period).getTime()) / 86_400_000
    expect(days).toBeGreaterThanOrEqual(28)
    expect(days).toBeLessThanOrEqual(31)
  })

  test("ENG-009 Upgrade plan di tengah siklus @P0", async ({ page, user, apiAs }) => {
    const api = await apiAs(user)
    await spend(api, user.id, 15)
    await page.goto("/checkout?plan=pro&period=monthly")
    await page.getByRole("button", { name: /^Bayar/ }).click()
    await expect(page.getByText("Menunggu bayar")).toBeVisible()
    await settleLatestPayment(user.id, "PAID")
    await expect(page.getByText("Menunggu bayar")).toBeHidden({ timeout: 20_000 })

    const e = await energy(api)
    expect(e.tier).toBe("pro")
    expect(e.limit).toBe(300)
    // The UI catches up straight away.
    await page.goto("/pengaturan/energy")
    await expect(page.getByRole("region", { name: "Energy bulan ini" })).toContainText(loose(`${e.remaining} dari ${e.limit} energy tersisa`))
    await expect(page.getByLabel("Paket Pro")).toBeVisible()
  })
})
