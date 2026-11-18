import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

for (const locale of ["id-ID", "en-US"] as const) {
  for (const colorScheme of ["light", "dark"] as const) {
    test(`Zero Free energy and hidden Calendar integration in ${locale}, ${colorScheme}`, async ({
      page,
      context,
    }) => {
      test.setTimeout(120000);
      await context.addCookies(
        [
          { name: "satsy_locale", value: locale, url: "http://localhost:3008" },
          { name: "ui_test_free", value: "1", url: "http://localhost:3008" },
        ].map((cookie) => ({
          ...cookie,
          url: process.env.MOBILE_UI_WEB_PORT
            ? `http://localhost:${process.env.MOBILE_UI_WEB_PORT}`
            : cookie.url,
        })),
      );
      await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
      const calendarRequests: string[] = [];
      page.on("request", (request) => {
        if (/\/api\/v1\/calendar/.test(request.url()))
          calendarRequests.push(request.url());
      });
      await page.route(
        /\/api\/v1\/(auth\/me|energy|billing|users\/preferences)(?:\?|$)/,
        async (route) => {
          const response = await route.fetch();
          const body = await response.json();
          const zero = (energy: Record<string, unknown>) => ({
            ...energy,
            tier: "free",
            limit: 0,
            purchased: 0,
            spent: 0,
            remaining: 0,
          });
          const path = new URL(route.request().url()).pathname;
          if (path.endsWith("/auth/me"))
            Object.assign(body, { plan: "free", planExpiresAt: null, locale });
          if (path.endsWith("/energy")) Object.assign(body, zero(body));
          if (path.endsWith("/billing"))
            Object.assign(body, {
              subscription: null,
              energy: zero(body.energy),
            });
          if (path.endsWith("/preferences")) Object.assign(body, { locale });
          await route.fulfill({ response, json: body });
        },
      );
      for (const width of [390, 1280]) {
        await page.setViewportSize({ width, height: 844 });
        for (const route of [
          "/",
          "/onboarding",
          "/langganan",
          "/pengaturan/energy",
          "/pengaturan/koneksi",
          "/acara",
          "/syarat-ketentuan",
          "/kebijakan-privasi",
        ]) {
          await page.goto(route);
          await expect(
            page.getByRole("heading", { level: 1 }).first(),
          ).toBeVisible();
          await expect(page.locator("body")).not.toContainText(
            /Google Calendar|20 energy (per bulan|a month)/i,
          );
          expect(
            await page.evaluate(
              () => document.documentElement.scrollWidth <= innerWidth,
            ),
            route,
          ).toBe(true);
          if (route === "/") {
            await expect(
              page.locator("#harga, #paket, #pricing").first(),
            ).toContainText(
              locale === "id-ID" ? "0 energy bulanan" : "0 monthly energy",
            );
            expect(
              await page
                .locator('meta[name="description"]')
                .getAttribute("content"),
            ).not.toContain("Google Calendar");
          }
          if (route === "/pengaturan/energy") {
            const meter = page.getByRole("region", {
              name:
                locale === "id-ID" ? "Energy bulan ini" : "Energy this month",
            });
            await expect(meter).toContainText(
              locale === "id-ID" ? "0 energy bulanan" : "0 monthly energy",
            );
            await expect(meter).not.toContainText(
              /Terisi penuh lagi|Refills on|stops replying until|berhenti membalas sampai/,
            );
            const audit = await new AxeBuilder({ page })
              .include(".workspace-shell")
              .analyze();
            expect(
              audit.violations.map((v) => ({
                id: v.id,
                targets: v.nodes.map((n) => n.target),
              })),
            ).toEqual([]);
          }
        }
      }
      expect(calendarRequests).toEqual([]);
    });
  }
}
