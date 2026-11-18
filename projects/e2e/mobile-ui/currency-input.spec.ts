import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

for (const colorScheme of ["light", "dark"] as const) {
  test(`Rupiah create/edit forms format amounts and submit integers in ${colorScheme}`, async ({
    page,
    context,
  }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    const submissions: {
      path: string;
      amountIdr?: number;
      limitIdr?: number;
    }[] = [];
    const budget = {
      id: "00000000-0000-4000-8000-000000000050",
      category: "",
      cadence: "monthly",
      limitIdr: 2000000,
      spentIdr: 250000,
      periodStart: "2026-11-01",
      periodEnd: "2026-11-30",
      periodTimezone: "Asia/Jakarta",
    };
    await page.route(
      /\/api\/v1\/finance\/(transactions|budgets)(?:\/[0-9a-f-]+)?(?:\?|$)/,
      async (route) => {
        const request = route.request();
        const path = new URL(request.url()).pathname;
        if (["POST", "PATCH"].includes(request.method())) {
          const body = request.postDataJSON();
          submissions.push({ path, ...body });
          return route.fulfill({ json: { ...budget, ...body, id: budget.id } });
        }
        if (path.endsWith("/budgets")) return route.fulfill({ json: [budget] });
        return route.continue();
      },
    );
    for (const width of [390, 1280]) {
      await page.setViewportSize({ width, height: 844 });
      await page.goto("/keuangan/transaksi");
      await page
        .getByRole("button", { name: "Catat transaksi", exact: true })
        .click();
      const dialog = page.getByRole("dialog", {
        name: "Catat transaksi",
        exact: true,
      });
      const amount = dialog.getByRole("textbox", {
        name: "Nominal (Rp)",
        exact: true,
      });
      await amount.pressSequentially("35000");
      await expect(amount).toHaveValue("Rp 35.000");
      await amount.press("End");
      await amount.press("0");
      await expect(amount).toHaveValue("Rp 350.000");
      const count = submissions.length;
      for (const invalid of ["0", "-5000", "35,123", "2147483648"]) {
        await amount.fill(invalid);
        await dialog
          .getByRole("button", { name: "Simpan transaksi", exact: true })
          .click();
        await expect(dialog).toBeVisible();
        expect(submissions).toHaveLength(count);
      }
      await page.evaluate(() => navigator.clipboard.writeText("Rp 1.250.000"));
      await amount.focus();
      await amount.press("ControlOrMeta+A");
      await amount.press("ControlOrMeta+V");
      await expect(amount).toHaveValue("Rp 1.250.000");
      const audit = await new AxeBuilder({ page })
        .include('[role="dialog"]')
        .analyze();
      expect(
        audit.violations.map((v) => ({
          id: v.id,
          targets: v.nodes.map((n) => n.target),
        })),
      ).toEqual([]);
      await dialog
        .getByRole("button", { name: "Simpan transaksi", exact: true })
        .click();
      await expect(dialog).toHaveCount(0);
      expect(submissions.at(-1)?.amountIdr).toBe(1250000);
      await page
        .getByRole("button", { name: "Edit transaksi", exact: true })
        .first()
        .click();
      const edit = page.getByRole("dialog", {
        name: "Edit transaksi",
        exact: true,
      });
      await expect(
        edit.getByRole("textbox", { name: "Nominal (Rp)", exact: true }),
      ).toHaveValue("Rp 25.000");
      await edit
        .getByRole("textbox", { name: "Nominal (Rp)", exact: true })
        .fill("99000");
      await edit
        .getByRole("button", { name: "Simpan transaksi", exact: true })
        .click();
      await expect(edit).toHaveCount(0);
      expect(submissions.at(-1)?.amountIdr).toBe(99000);
      await page.goto("/keuangan/budget");
      await page
        .getByRole("button", { name: "Buat budget", exact: true })
        .click();
      const createBudget = page.getByRole("dialog", {
        name: "Buat budget",
        exact: true,
      });
      await createBudget
        .getByRole("textbox", { name: "Batas pengeluaran (Rp)", exact: true })
        .fill("1500000");
      await expect(
        createBudget.getByRole("textbox", {
          name: "Batas pengeluaran (Rp)",
          exact: true,
        }),
      ).toHaveValue("Rp 1.500.000");
      await createBudget
        .getByRole("button", { name: "Simpan budget", exact: true })
        .click();
      await expect(createBudget).toHaveCount(0);
      expect(submissions.at(-1)?.limitIdr).toBe(1500000);
      await page
        .getByRole("button", { name: "Edit budget", exact: true })
        .first()
        .click();
      const editBudget = page.getByRole("dialog", {
        name: "Edit budget",
        exact: true,
      });
      const limit = editBudget.getByRole("textbox", {
        name: "Batas pengeluaran (Rp)",
        exact: true,
      });
      await expect(limit).toHaveValue("Rp 2.000.000");
      await limit.fill("2147483647");
      await expect(limit).toHaveValue("Rp 2.147.483.647");
      await limit.clear();
      await expect(limit).toHaveValue("");
      await limit.fill("750000");
      await editBudget
        .getByRole("button", { name: "Simpan budget", exact: true })
        .click();
      await expect(editBudget).toHaveCount(0);
      expect(submissions.at(-1)?.limitIdr).toBe(750000);
    }
  });
}

test("Payment amount displays rupiah and copying preserves numeric amount and account leading zeros", async ({
  page,
  context,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: async (text: string) => {
          (window as unknown as { copied: string }).copied = text;
        },
      },
    });
  });
  await page.goto("/checkout/00000000-0000-4000-8000-000000000060");
  const amount = page
    .getByText("Jumlah transfer", { exact: true })
    .locator("..");
  await expect(amount).toContainText(/Rp\s*35\.000/);
  await page
    .getByRole("button", { name: "Salin jumlah transfer", exact: true })
    .click();
  expect(
    await page.evaluate(() => (window as unknown as { copied: string }).copied),
  ).toBe("35000");
  await page.getByRole("button", { name: /Salin nomor bri/i }).click();
  expect(
    await page.evaluate(() => (window as unknown as { copied: string }).copied),
  ).toBe("0008888123456");
});
