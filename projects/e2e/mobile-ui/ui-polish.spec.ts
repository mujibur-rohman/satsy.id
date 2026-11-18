import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const folders = [
  ...["finance", "audio", "image", "document", "link"].map(
    (systemKind, index) => ({
      id: `00000000-0000-4000-8000-00000000000${index + 1}`,
      name: systemKind,
      systemKind,
    }),
  ),
  {
    id: "00000000-0000-4000-8000-000000000006",
    name: "Proyek",
    systemKind: null,
  },
].map((folder) => ({
  ...folder,
  parentId: null,
  fileCount: 0,
  deletedAt: null,
  createdAt: "2026-11-18T00:00:00Z",
  updatedAt: "2026-11-18T00:00:00Z",
}));

for (const colorScheme of ["light", "dark"] as const) {
  test(`File controls stay usable at screenshot widths in ${colorScheme} mode`, async ({
    page,
  }, testInfo) => {
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    await page.route(/\/api\/v1\/folders(?:\?|$)/, (route) =>
      route.fulfill({ json: { folders } }),
    );
    for (const width of [337, 390, 768, 958, 1280, 1600]) {
      await page.setViewportSize({ width, height: 844 });
      await page.goto("/file");
      const search = page.getByRole("textbox", {
        name: "Cari file",
        exact: true,
      });
      await expect(search).toBeVisible();
      const searchBox = (await page
        .locator(".workspace-file-search")
        .boundingBox())!;
      const inputBox = (await search.boundingBox())!;
      expect(searchBox.width, `search width at ${width}`).toBeGreaterThan(200);
      expect(inputBox.y).toBeGreaterThanOrEqual(searchBox.y + 1);
      expect(inputBox.y + inputBox.height).toBeLessThanOrEqual(
        searchBox.y + searchBox.height - 1,
      );
      const grid = page.getByRole("radio", {
        name: "Tampilan grid",
        exact: true,
      });
      const list = page.getByRole("radio", {
        name: "Tampilan daftar",
        exact: true,
      });
      await expect(grid).toBeChecked();
      await page
        .locator(".workspace-file-view label")
        .filter({ hasText: "Tampilan daftar" })
        .click();
      await expect(list).toBeChecked();
      await page
        .locator(".workspace-file-view label")
        .filter({ hasText: "Tampilan grid" })
        .click();
      expect(
        (await page.locator(".workspace-file-view").boundingBox())!.width,
      ).toBeLessThan(120);
      await expect(
        page.getByRole("button", { name: "Unggah", exact: true }),
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Keuangan Kosong", exact: true }),
      ).toBeVisible();
      const audit = await new AxeBuilder({ page })
        .include(".workspace-shell")
        .analyze();
      expect(
        audit.violations.map((v) => ({
          id: v.id,
          nodes: v.nodes.map((n) => ({
            target: n.target,
            summary: n.failureSummary,
          })),
        })),
        `file at ${width}`,
      ).toEqual([]);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      if (width === 958 || width === 390)
        await page.screenshot({
          path: testInfo.outputPath(`files-${width}-${colorScheme}.png`),
          fullPage: true,
        });
    }
    await page.getByRole("button", { name: "Opsi file", exact: true }).click();
    await page.getByRole("menuitem", { name: "Sampah", exact: true }).click();
    await expect(page).toHaveURL(/\/file\/sampah$/);
  });

  test(`Folder destination distinguishes selection from hover in ${colorScheme} mode`, async ({
    page,
  }, testInfo) => {
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    await page.setViewportSize({ width: 958, height: 844 });
    await page.route(/\/api\/v1\/folders(?:\?|$)/, (route) =>
      route.fulfill({ json: { folders } }),
    );
    await page.goto("/file");
    await page
      .getByRole("button", { name: "Aksi untuk Proyek", exact: true })
      .click();
    await page
      .getByRole("menuitem", { name: "Pindahkan", exact: true })
      .click();
    const dialog = page.getByRole("dialog", {
      name: "Pindahkan Proyek",
      exact: true,
    });
    await expect(dialog).toBeVisible();
    await expect(
      dialog.getByRole("button", { name: "Pindahkan", exact: true }),
    ).toBeDisabled();
    await expect(
      dialog.getByText(
        "Pilihan sudah berada di folder ini. Pilih folder tujuan lain.",
      ),
    ).toBeVisible();
    const finance = dialog.getByRole("radio", {
      name: "Keuangan",
      exact: true,
    });
    const audio = dialog.getByRole("radio", { name: "Suara", exact: true });
    await finance.click();
    await expect(finance).toBeChecked();
    await expect(
      dialog.locator('[role="radio"][aria-checked="true"]'),
    ).toHaveCount(1);
    await audio.hover();
    expect(
      await audio.evaluate((el) => getComputedStyle(el).backgroundColor),
    ).not.toBe(
      await finance.evaluate((el) => getComputedStyle(el).backgroundColor),
    );
    await expect(
      dialog.getByRole("button", { name: "Pindahkan", exact: true }),
    ).toBeEnabled();
    await finance.focus();
    await page.keyboard.press("ArrowDown");
    await expect(audio).toBeChecked();
    await dialog.getByRole("radio", { name: "Tautan", exact: true }).focus();
    await page.keyboard.press("ArrowDown");
    await expect(
      dialog.getByRole("radio", { name: "Semua file", exact: true }),
    ).toBeChecked();
    await finance.click();
    await audio.hover();
    const audit = await new AxeBuilder({ page })
      .include('[role="dialog"]')
      .analyze();
    expect(
      audit.violations.map((v) => ({
        id: v.id,
        nodes: v.nodes.map((n) => ({
          target: n.target,
          summary: n.failureSummary,
        })),
      })),
    ).toEqual([]);
    await page.screenshot({
      path: testInfo.outputPath(`move-${colorScheme}.png`),
    });
    await dialog.getByRole("button", { name: "Batal", exact: true }).click();
  });

  test(`Empty mobile agenda is compact and supports creation in ${colorScheme} mode`, async ({
    page,
  }, testInfo) => {
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    await page.setViewportSize({ width: 337, height: 809 });
    await page.route(/\/api\/v1\/items(?:\?|$)/, (route) =>
      route.fulfill({ json: { items: [], total: 0, offset: 0, limit: 200 } }),
    );
    await page.goto("/acara");
    await expect(
      page.getByRole("radio", { name: "Agenda", exact: true }),
    ).toBeChecked();
    const calendar = page.getByRole("region", {
      name: "Kalender acara",
      exact: true,
    });
    await expect(
      calendar.getByText("Belum ada acara", { exact: true }),
    ).toBeVisible();
    expect((await calendar.boundingBox())!.height).toBeLessThan(320);
    await expect(
      calendar.getByRole("button", { name: "Buat acara", exact: true }),
    ).toBeInViewport({ ratio: 1 });
    expect(
      (await page.locator(".workspace-calendar-views").boundingBox())!.height,
    ).toBeLessThan(60);
    const audit = await new AxeBuilder({ page })
      .include(".workspace-shell")
      .analyze();
    expect(
      audit.violations.map((v) => ({
        id: v.id,
        nodes: v.nodes.map((n) => ({
          target: n.target,
          summary: n.failureSummary,
        })),
      })),
    ).toEqual([]);
    await page.screenshot({
      path: testInfo.outputPath(`agenda-empty-${colorScheme}.png`),
      fullPage: true,
    });
    await calendar
      .getByRole("button", { name: "Buat acara", exact: true })
      .click();
    await expect(
      page.getByRole("dialog", { name: "Acara baru", exact: true }),
    ).toBeVisible();
  });

  test(`Landing primary buttons have readable white labels in ${colorScheme} mode`, async ({
    page,
  }, testInfo) => {
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    await page.setViewportSize({ width: 1280, height: 844 });
    await page.goto("/");
    const ctas = page.locator(
      '.landing-page .satsy-sign-in[data-cta-variant="filled"]',
    );
    await expect(ctas.first()).toBeVisible();
    for (const cta of await ctas.all()) {
      await expect(cta).toHaveCSS("color", "rgb(255, 255, 255)");
      await expect(cta).toHaveCSS("background-color", "rgb(196, 81, 23)");
    }
    await ctas.first().hover();
    await expect(ctas.first()).toHaveCSS("color", "rgb(255, 255, 255)");
    await expect(ctas.first()).toHaveCSS(
      "background-color",
      "rgb(178, 74, 22)",
    );
    await page.screenshot({
      path: testInfo.outputPath(`landing-${colorScheme}.png`),
    });
  });
}

test.describe("Touch interface", () => {
  test.use({ hasTouch: true, viewport: { width: 337, height: 809 } });
  test("Mobile calendar keeps compact toggles and touch-sized actions", async ({
    page,
  }, testInfo) => {
    await page.route(/\/api\/v1\/items(?:\?|$)/, (route) =>
      route.fulfill({ json: { items: [], total: 0, offset: 0, limit: 200 } }),
    );
    await page.goto("/acara");
    const create = page.getByRole("button", {
      name: "Tambah acara",
      exact: true,
    });
    await expect(create).toBeVisible();
    expect((await create.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    expect(
      (await page.locator(".workspace-calendar-views").boundingBox())!.height,
    ).toBeLessThan(60);
    await page.screenshot({
      path: testInfo.outputPath("agenda-touch.png"),
      fullPage: true,
    });
  });
});
