import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

for (const colorScheme of ["light", "dark"] as const) {
  test(`Forms, checkout and energy choices remain clear in ${colorScheme}`, async ({ page }, testInfo) => {
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/tugas");
    await page.getByRole("button", { name: "Tambah tugas", exact: true }).first().click();
    const dialog = page.getByRole("dialog", { name: "Tugas baru" });
    await expect(dialog.locator(".mantine-SegmentedControl-label[data-active]")).toHaveCSS("color", "rgb(255, 255, 255)");
    await dialog.locator(".mantine-SegmentedControl-label").filter({ hasText: "Tinggi" }).click();
    await expect(dialog.getByRole("radio", { name: "Tinggi", exact: true })).toBeChecked();
    await dialog.getByRole("button", { name: "Batal", exact: true }).click();
    await page.goto("/catatan");
    await page.getByRole("button", { name: "Tambah catatan", exact: true }).first().click();
    const note = page.getByRole("dialog", { name: "Catatan baru" });
    const body = note.getByRole("textbox", { name: "Isi catatan" });
    await expect(body).toBeVisible();
    const bodyBox = (await body.boundingBox())!;
    const labels = (await note.getByRole("textbox", { name: "Label (opsional)" }).boundingBox())!;
    expect(labels.y - bodyBox.y - bodyBox.height).toBeLessThan(90);
    await note.getByRole("button", { name: "Batal", exact: true }).click();
    for (const route of ["/pengaturan/energy", "/checkout?plan=pro"]) {
      await page.goto(route);
      await expect(page.getByRole("radio", { name: /QRIS/ })).toBeChecked();
      await page.getByRole("radio", { name: /Virtual account/ }).click();
      await expect(page.getByRole("radio", { name: "BRI", exact: true })).toBeChecked();
      await page.getByRole("radio", { name: "BNI", exact: true }).click();
      await expect(page.getByRole("radio", { name: "BNI", exact: true })).toBeChecked();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      const audit = await new AxeBuilder({ page }).analyze();
      expect(audit.violations.map(v => ({ id:v.id, targets:v.nodes.map(n=>n.target) }))).toEqual([]);
      await page.screenshot({ path: testInfo.outputPath(`${route.includes("energy") ? "energy" : "checkout"}-${colorScheme}.png`), fullPage: true });
    }
  });
}

test("Finance sections separate existing tools and keep nested mobile navigation active", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/keuangan");
  const sections = page.getByRole("navigation", { name: "Bagian keuangan" });
  await expect(page.locator("#finance-report")).toBeVisible();
  await expect(page.locator("#finance-transactions")).toHaveCount(0);
  await expect(page.locator("#finance-budgets")).toHaveCount(0);
  await sections.getByRole("link", { name: "Transaksi", exact:true }).click();
  await expect(page).toHaveURL(/keuangan\/transaksi$/);
  await expect(page.locator("#finance-transactions")).toBeVisible();
  await expect(page.locator("#finance-report")).toHaveCount(0);
  await expect(page.getByRole("navigation", { name: "Navigasi utama" }).getByRole("link", { name: "Keuangan", exact:true })).toHaveAttribute("aria-current", "page");
  await sections.getByRole("link", { name: "Budget", exact:true }).click();
  await expect(page.locator("#finance-budgets")).toBeVisible();
  await expect(page.locator("#finance-transactions")).toHaveCount(0);
  await page.setViewportSize({ width:1280,height:844 });
  await page.goto("/pengaturan/akun");
  await expect(page.locator(".workspace-sidebar-content").getByRole("link", { name:"Energy",exact:true })).toBeVisible();
});

test("Top progress indicator follows a pending route and disappears after arrival", async ({ page }) => {
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  await page.route(/\/keuangan\/transaksi\?_rsc=/, async route => {
    await gate;
    await route.continue();
  });
  await page.goto("/keuangan");
  await page.getByRole("navigation", { name:"Bagian keuangan" }).getByRole("link", { name:"Transaksi",exact:true }).click({ noWaitAfter: true });
  try { await expect(page.getByRole("progressbar", { name:"Memuat halaman" })).toBeVisible(); }
  finally { release(); }
  await expect(page).toHaveURL(/keuangan\/transaksi$/);
  await expect(page.getByRole("progressbar", { name:"Memuat halaman" })).toHaveCount(0);
});


test("Checkout plan descriptions and prices stay separate on desktop", async ({ page }, testInfo) => {
  for (const width of [768, 958, 1280, 1600]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/checkout?plan=pro");
    const cards = page.locator(".workspace-choice-card").filter({ has: page.locator(".workspace-choice-aside") });
    await expect(cards).toHaveCount(3);
    await expect.poll(() => cards.evaluateAll(elements => elements.every(card => {
      const content = card.querySelector(".workspace-choice-content")!;
      const copy = [...content.children].find(child => child.querySelector("p"))!;
      const price = card.querySelector(".workspace-choice-aside")!;
      const textBox = copy.getBoundingClientRect();
      const priceBox = price.getBoundingClientRect();
      return textBox.width > 0 && priceBox.width > 0 && textBox.right <= priceBox.left;
    }))).toBe(true);
    if (width === 958) await page.screenshot({ path: testInfo.outputPath("checkout-desktop.png"), fullPage: true });
  }
});
