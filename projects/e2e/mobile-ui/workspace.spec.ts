import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const routes = [
  "/dashboard",
  "/tugas",
  "/pengingat",
  "/catatan",
  "/acara",
  "/keuangan",
  "/keuangan/transaksi",
  "/keuangan/budget",
  "/file",
  "/pengaturan/akun",
];

for (const colorScheme of ["light", "dark"] as const) {
  test(`Workspace follows ${colorScheme} theme and fits phones and desktop`, async ({
    page,
  }, testInfo) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    for (const width of [360, 390, 768, 1280]) {
      await page.setViewportSize({ width, height: 844 });
      for (const route of routes) {
        await page.goto(route);
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
        await expect(page.locator(".workspace-shell")).toBeVisible();
        await expect(page.locator(".workspace-shell")).toHaveCSS(
          "background-color",
          colorScheme === "dark" ? "rgb(27, 19, 16)" : "rgb(255, 255, 255)",
        );
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
          `${route} at ${width}px`,
        ).toBe(true);
        if (width === 1280 && ["/dashboard", "/tugas"].includes(route)) {
          await page.screenshot({
            path: testInfo.outputPath(`${route.slice(1)}-${colorScheme}.png`),
            fullPage: true,
          });
        }
        const nav = page.getByRole("navigation", { name: "Navigasi utama" });
        if (width < 768) await expect(nav).toBeVisible();
        else await expect(nav).toBeHidden();
        if (width === 390) {
          const audit = await new AxeBuilder({ page })
            .include(".workspace-shell")
            .analyze();
          expect
            .soft(
              audit.violations.map((v) => ({
                id: v.id,
                targets: v.nodes.map((n) => ({
                  target: n.target,
                  summary: n.failureSummary,
                })),
              })),
              `Accessibility on ${route}`,
            )
            .toEqual([]);
        }
      }
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/dashboard");
    const audit = await new AxeBuilder({ page })
      .include(".workspace-shell")
      .analyze();
    expect(
      audit.violations.map((v) => ({
        id: v.id,
        targets: v.nodes.map((n) => n.target),
      })),
    ).toEqual([]);
    expect(errors).toEqual([]);
  });
}

test("Bottom navigation and More menu keep the selected page clear", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/dashboard");
  const nav = page.getByRole("navigation", { name: "Navigasi utama" });
  for (const [name, route] of [
    ["Tugas", "/tugas"],
    ["Catatan", "/catatan"],
    ["Keuangan", "/keuangan"],
    ["Hari ini", "/dashboard"],
  ]) {
    await nav.getByRole("link", { name, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(route + "$"));
    await expect(nav.getByRole("link", { name, exact: true })).toHaveAttribute(
      "aria-current",
      "page",
    );
  }
  await nav.getByRole("button", { name: "Menu lainnya" }).click();
  const menu = page.getByRole("dialog");
  await expect(menu).toBeVisible();
  await menu.getByRole("link", { name: /^Pengingat(?:\s+\d+)?$/ }).click();
  await expect(menu).not.toBeVisible();
  await expect(page).toHaveURL(/\/pengingat$/);
  await nav.getByRole("button", { name: "Menu lainnya" }).click();
  await page.getByRole("button", { name: "Tutup navigasi" }).click();
  await expect(menu).not.toBeVisible();
});

test("Mobile task list keeps filters optional and supports creating a task", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/tugas");
  await expect(
    page.getByRole("tab", { name: "Daftar", exact: true }),
  ).toHaveAttribute("aria-selected", "true");
  const filter = page.getByRole("button", { name: "Filter & urutan" });
  await expect(filter).toHaveAttribute("aria-expanded", "false");
  await expect(page.locator(".workspace-filter-panel")).toBeHidden();
  await filter.click();
  await expect(page.locator(".workspace-filter-panel")).toBeVisible();
  await filter.click();
  const create = page
    .getByRole("button", { name: "Tambah tugas", exact: true })
    .first();
  await create.click();
  const dialog = page.getByRole("dialog", { name: "Tugas baru" });
  await expect(dialog).toBeVisible();
  await page.setViewportSize({ width: 390, height: 560 });
  await expect(
    dialog.getByRole("button", { name: "Simpan tugas" }),
  ).toBeInViewport({ ratio: 1 });
  await expect(
    dialog.getByRole("button", { name: "Batal", exact: true }),
  ).toBeInViewport({ ratio: 1 });
  const title = `Tugas mobile ${Date.now()}`;
  await dialog.getByRole("textbox", { name: "Nama tugas" }).fill(title);
  await dialog.getByRole("button", { name: "Simpan tugas" }).click();
  await expect(dialog).not.toBeVisible();
  await expect(
    page.getByRole("button", { name: title, exact: true }),
  ).toBeVisible();
});

test("Dashboard quick actions open usable mobile forms", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto("/dashboard");
  for (const [action, title] of [
    ["Tambah pengingat", "Pengingat baru"],
    ["Tambah tugas", "Tugas baru"],
    ["Tambah catatan", "Catatan baru"],
  ]) {
    await page
      .getByRole("button", { name: action, exact: true })
      .first()
      .click();
    const dialog = page.getByRole("dialog", { name: title });
    await expect(dialog).toBeVisible();
    await expect(
      dialog.getByRole("button", { name: "Batal", exact: true }),
    ).toBeInViewport({ ratio: 1 });
    await dialog.getByRole("button", { name: "Batal", exact: true }).click();
    await expect(dialog).not.toBeVisible();
  }
  await expect(
    page.getByRole("region", { name: "Ringkasan dashboard" }),
  ).toBeVisible();
});

test("Search can be closed and settings stay reachable without persona controls", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Buka pencarian" }).click();
  const dialog = page.getByRole("dialog", { name: "Cari di Satsy" });
  await expect(dialog).toBeVisible();
  await page.getByRole("button", { name: "Tutup pencarian" }).click();
  await expect(dialog).not.toBeVisible();
  await page.goto("/pengaturan/akun");
  const nav = page.getByRole("navigation", { name: "Bagian pengaturan" });
  await nav.getByRole("link", { name: "Preferensi", exact: true }).click();
  await expect(page).toHaveURL(/\/pengaturan\/preferensi$/);
  await expect(
    nav.getByRole("link", { name: "Preferensi", exact: true }),
  ).toHaveAttribute("aria-current", "page");
  await expect(page.getByText("Teman nongkrong", { exact: true })).toHaveCount(
    0,
  );
});

test("Reminder selection exposes bulk actions and retains the Satsy color", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 844 });
  await page.goto("/pengingat");
  const selectAll = page.getByRole("checkbox", {
    name: "Pilih semua pengingat di halaman ini",
  });
  await selectAll.check();
  await expect(selectAll).toBeChecked();
  await expect(selectAll).toHaveCSS("background-color", "rgb(249, 122, 61)");
  await expect(
    page.getByRole("button", { name: "Hapus", exact: true }),
  ).toBeVisible();
  await selectAll.uncheck();
  await expect(selectAll).not.toBeChecked();
});

test("Product theme toggle persists and styles dialogs consistently", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
  await page.setViewportSize({ width: 1280, height: 844 });
  await page.goto("/dashboard");
  await page
    .getByRole("button", { name: "Aktifkan mode gelap", exact: true })
    .click();
  await expect(page.locator("html")).toHaveAttribute(
    "data-mantine-color-scheme",
    "dark",
  );
  await expect(page.locator(".workspace-shell")).toHaveCSS(
    "background-color",
    "rgb(27, 19, 16)",
  );
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute(
    "data-mantine-color-scheme",
    "dark",
  );
  await page
    .getByRole("button", { name: "Tambah tugas", exact: true })
    .first()
    .click();
  const dialog = page.getByRole("dialog", { name: "Tugas baru" });
  await expect(dialog).toHaveCSS("background-color", "rgb(41, 29, 24)");
  await dialog
    .getByRole("textbox", { name: "Nama tugas" })
    .fill("Draft untuk uji tema");
  await expect(page.locator("html")).toHaveAttribute(
    "data-mantine-color-scheme",
    "dark",
  );
  await expect(dialog.getByRole("textbox", { name: "Nama tugas" })).toHaveCSS(
    "background-color",
    "rgb(41, 29, 24)",
  );
  await dialog.getByRole("button", { name: "Batal", exact: true }).click();
  await page
    .getByRole("button", { name: "Aktifkan mode terang", exact: true })
    .click();
  await expect(page.locator(".workspace-shell")).toHaveCSS(
    "background-color",
    "rgb(255, 255, 255)",
  );
});

test("Desktop density is compact and tabs have one baseline", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
  await page.setViewportSize({ width: 1280, height: 844 });
  await page.goto("/dashboard");
  await expect(page.getByRole("heading", { level: 1 })).toHaveCSS(
    "font-size",
    "24px",
  );
  const create = page
    .getByRole("button", { name: "Tambah tugas", exact: true })
    .first();
  expect((await create.boundingBox())!.height).toBeLessThanOrEqual(36);
  const tabs = page.getByRole("tablist").first();
  await expect(tabs).toHaveCSS("border-bottom-width", "1px");
  expect(
    await tabs.evaluate((el) => getComputedStyle(el, "::before").display),
  ).toBe("none");
  await create.click();
  const dialog = page.getByRole("dialog", { name: "Tugas baru" });
  await dialog
    .getByRole("textbox", { name: "Nama tugas" })
    .fill("Draft tombol");
  const save = dialog.getByRole("button", {
    name: "Simpan tugas",
    exact: true,
  });
  await expect(save).toHaveCSS("color", "rgb(255, 255, 255)");
  expect((await save.boundingBox())!.height).toBeLessThanOrEqual(36);
  await dialog.getByRole("button", { name: "Batal", exact: true }).click();
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`Secondary product pages follow ${colorScheme} theme`, async ({
    page,
  }) => {
    test.setTimeout(120000);
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    await page.setViewportSize({ width: 1280, height: 844 });
    for (const route of [
      "/pengaturan/preferensi",
      "/pengaturan/koneksi",
      "/pengaturan/energy",
      "/langganan",
      "/data-privasi",
      "/riwayat",
      "/file/sampah",
      "/pencarian",
    ]) {
      await page.goto(route);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expect(page.locator(".workspace-shell")).toHaveCSS(
        "background-color",
        colorScheme === "dark" ? "rgb(27, 19, 16)" : "rgb(255, 255, 255)",
      );
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        route,
      ).toBe(true);
      const audit = await new AxeBuilder({ page })
        .include(".workspace-shell")
        .analyze();
      expect
        .soft(
          audit.violations.map((v) => ({
            id: v.id,
            targets: v.nodes.map((n) => ({
              target: n.target,
              summary: n.failureSummary,
            })),
          })),
          route,
        )
        .toEqual([]);
    }
  });
}
