/** Local-only smoke test. Run after API build, with the app and API dev servers running.
 * node --env-file-if-exists=.env scripts/finance-browser-smoke.mjs
 * PLAYWRIGHT_MODULE may point at an existing Playwright installation.
 */
import 'reflect-metadata';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { JwtService } from '@nestjs/jwt';
import source from '../dist/database/data-source.js';
import { User } from '../dist/database/entities/index.js';
import { configuration } from '../dist/config/configuration.js';

const config = configuration();
assert.ok(['localhost', '127.0.0.1'].includes(new URL(config.database.url).hostname), 'Local database required');
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const output = await mkdtemp(join(tmpdir(), 'satsy-finance-smoke-'));
let user;
let browser;
let page;
await source.initialize();
try {
  const repo = source.getRepository(User);
  user = await repo.save(repo.create({ googleSub: `finance-smoke-${randomUUID()}`, email: 'finance-smoke@example.invalid', displayName: 'Finance Preview', timezone: 'Asia/Jakarta', locale: 'id-ID', onboardedAt: new Date() }));
  const token = new JwtService({ secret: config.session.secret }).sign({ typ: 'session', sub: user.id }, { expiresIn: '15m' });
  browser = await chromium.launch({ channel: 'chrome', headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, timezoneId: 'America/Los_Angeles' });
  await context.addCookies([{ name: 'satsy_session', value: token, domain: 'localhost', path: '/', httpOnly: true, sameSite: 'Lax' }]);
  page = await context.newPage();
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('response', (response) => { if (response.url().includes('/finance') && response.status() >= 400) console.log('Finance response', response.status(), new URL(response.url()).pathname); });
  await page.goto('http://localhost:3000/keuangan');
  await page.getByRole('heading', { name: 'Keuangan', exact: true }).waitFor();
  for (const title of ['Ringkasan', 'Transaksi', 'Budget']) await page.getByRole('heading', { name: title, exact: true }).waitFor();
  assert.equal(await page.getByRole('tab').count(), 0, 'Finance page has no tabs');
  assert.deepEqual(await page.locator('#finance-report, #finance-transactions, #finance-budgets').evaluateAll((sections) =>
    sections.map((section) => getComputedStyle(section).backgroundColor)), Array(3).fill('rgb(255, 255, 255)'));
  await page.getByText('Mulai dari satu transaksi').waitFor();
  await page.getByRole('button', { name: 'Catat transaksi', exact: true }).click();
  await page.getByLabel('Nominal (Rp)', { exact: true }).fill('35.000');
  await page.getByLabel('Merchant / judul', { exact: true }).fill('Makan siang smoke');
  assert.equal(await page.getByRole('dialog').locator('input[type="date"]').count(), 0);
  assert.equal(await page.locator('#finance-day').evaluate((trigger) => {
    const amount = document.querySelector('#finance-amount');
    return getComputedStyle(trigger).borderTopColor === getComputedStyle(amount).borderTopColor;
  }), true, 'Date picker border matches input');
  await page.locator('#finance-day').click();
  await page.locator('[data-slot="calendar"]').waitFor();
  await page.locator('[data-slot="calendar"] button[data-selected-single="true"]').click();
  await page.getByRole('button', { name: 'Simpan transaksi', exact: true }).click();
  await page.getByText('Transaksi tersimpan.', { exact: true }).waitFor();
  await page.getByText('Makan siang smoke', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Edit transaksi', exact: true }).click();
  await page.getByLabel('Nominal (Rp)', { exact: true }).fill('30.000');
  await page.getByRole('button', { name: 'Simpan transaksi', exact: true }).click();
  await page.getByText(/−Rp\s*30\.000/).waitFor();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Ekspor hasil filter', exact: true }).click();
  await (await download).saveAs(join(output, 'transactions.csv'));
  await page.getByRole('button', { name: 'Buat budget', exact: true }).click();
  await page.getByLabel('Batas pengeluaran (Rp)', { exact: true }).fill('1.000.000');
  assert.equal(await page.getByRole('dialog').locator('input[type="date"]').count(), 0);
  await page.getByRole('dialog').getByLabel('Siklus budget', { exact: true }).click();
  await page.getByRole('option', { name: 'Bulanan', exact: true }).click();
  await page.getByRole('button', { name: 'Simpan budget', exact: true }).click();
  await page.getByText('Bulanan · reset setiap tanggal 1', { exact: true }).waitFor();
  await page.locator('#finance-budgets').getByText(/Rp\s*970\.000/).waitFor();
  await page.screenshot({ path: join(output, 'desktop.png'), fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForFunction(() => document.documentElement.scrollWidth <= window.innerWidth);
  await page.waitForFunction(() => [...document.querySelectorAll('.apexcharts-canvas')].every((chart) => chart.getBoundingClientRect().width <= window.innerWidth));
  await page.screenshot({ path: join(output, 'mobile.png'), fullPage: true });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'Mobile horizontal overflow');
  await page.evaluate(() => { localStorage.setItem('theme', 'dark'); });
  await page.reload();
  await page.getByRole('heading', { name: 'Ringkasan', exact: true }).waitFor();
  await page.waitForFunction(() => document.documentElement.classList.contains('dark'));
  assert.deepEqual(await page.locator('#finance-report, #finance-transactions, #finance-budgets').evaluateAll((sections) =>
    sections.map((section) => getComputedStyle(section).backgroundColor)), Array(3).fill('rgb(41, 29, 24)'));
  await page.screenshot({ path: join(output, 'mobile-dark.png'), fullPage: true });
  await page.getByRole('button', { name: 'Buat budget', exact: true }).click();
  await page.getByLabel('Batas pengeluaran (Rp)', { exact: true }).fill('500.000');
  await page.getByRole('dialog').getByLabel('Siklus budget', { exact: true }).click();
  await page.getByRole('option', { name: 'Mingguan', exact: true }).click();
  await page.getByRole('button', { name: 'Simpan budget', exact: true }).click();
  await page.getByText('Mingguan · reset setiap Senin', { exact: true }).waitFor();
  await page.getByText(/Rp\s*470\.000/).waitFor();
  await page.screenshot({ path: join(output, 'weekly-budget.png'), fullPage: true });
  await page.getByRole('button', { name: 'Edit transaksi', exact: true }).click();
  const dialog = page.getByRole('dialog');
  assert.equal(await dialog.getByLabel('Status', { exact: true }).count(), 0);
  await dialog.getByLabel('Nominal (Rp)', { exact: true }).fill('30.000');
  await dialog.getByRole('button', { name: 'Simpan transaksi', exact: true }).click();
  await page.getByText(/Rp\s*30\.000/).first().waitFor();
  assert.equal(await page.locator('#finance-transactions').getByRole('button', { name: 'Periksa', exact: true }).count(), 0);
  await page.getByRole('button', { name: 'Hapus transaksi', exact: true }).click();
  await dialog.getByRole('button', { name: 'Hapus', exact: true }).click();
  await page.getByText('Tidak ada transaksi', { exact: true }).waitFor();
  assert.deepEqual(errors, [], 'Browser runtime errors');
  console.log(JSON.stringify({ passed: true, checks: ['create', 'edit', 'export', 'monthly budget', 'weekly budget without date inputs', 'automatic confirmation', 'delete', 'mobile overflow', 'runtime errors'], output }));
} catch (error) {
  if (page) {
    await page.screenshot({ path: join(output, 'failure.png'), fullPage: true });
    console.log('Failure view:', (await page.locator('body').innerText()).slice(-2200));
    console.log('Artifacts:', output);
  }
  throw error;
} finally {
  if (browser) await browser.close();
  // Only this synthetic fixture is removed, including its finance rows via FK cascade.
  if (user) await source.getRepository(User).delete({ id: user.id, googleSub: user.googleSub });
  await source.destroy();
}
