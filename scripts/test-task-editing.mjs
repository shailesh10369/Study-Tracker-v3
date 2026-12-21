// Browser-only database, fresh profile and a separate Vite server. Never connect to a real account.
import { chromium } from 'playwright';
import { createServer } from 'vite';
import assert from 'node:assert/strict';

process.env.VITE_SUPABASE_URL = '';
process.env.VITE_BASE_PATH = '/';
const port = Number(process.argv[2] ?? 3987);
assert.ok(Number.isInteger(port) && port > 0 && port < 65536);
const server = process.argv[2]
  ? null
  : await createServer({
      envFile: false,
      server: { host: '127.0.0.1', port: 3987, strictPort: true, hmr: false },
      cacheDir: 'node_modules/.vite-task-test',
    });
await server?.listen();
let browser, page;
try {
  browser = await chromium.launch({ channel: 'chrome', headless: true });
  page = await browser.newPage({ viewport: { width: 1366, height: 900 } });
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url());
    return ['localhost', '127.0.0.1'].includes(url.hostname) || ['blob:', 'data:'].includes(url.protocol)
      ? route.continue()
      : route.abort();
  });
  const failures = [];
  page.on('pageerror', (error) => failures.push(error.message));
  page.setDefaultTimeout(18000);
  page.setDefaultNavigationTimeout(60000);
  const app = 'http://127.0.0.1:' + port + '/#/';
  const button = (name) => page.getByRole('button', { name, exact: true }).first();
  const row = page.locator('.daily-list .task-face').first();
  const hit = row.locator('.task-hit');
  const dialog = page.getByRole('dialog');
  await page.goto(app);
  await hit.waitFor({ timeout: 60000 });
  if (await button('Dismiss').isVisible()) await button('Dismiss').click();
  console.log('Dashboard loaded');
  await hit.click();
  await button('In progress').waitFor();
  assert.equal(await row.getAttribute('data-done'), 'false');
  await page.keyboard.press('Escape');
  await button('In progress').waitFor({ state: 'hidden' });
  assert.match(
    await row.locator('button[aria-label^="Change status"]').getAttribute('aria-label'),
    /Not started/,
  );
  await row.getByRole('button', { name: /Edit activity/ }).click();
  await dialog.getByLabel('Activity name').fill('Dashboard revision');
  await button('Save activity').click();
  await row.getByText('Dashboard revision').waitFor();
  await page.goto(app + 'study-plan');
  await page.getByRole('tab', { name: 'Weekly', exact: true }).waitFor();
  await page.locator('.daily-list').waitFor({ state: 'hidden' });
  await page
    .getByRole('button', { name: /Change status for Dashboard revision/ })
    .first()
    .waitFor();
  assert.equal(await page.locator('main .task-hit').count(), 0);
  await page.goto(app);
  await page.getByRole('link', { name: 'Edit timetable' }).click();
  console.log('Dashboard edit passed');
  await button('Edit weekly topics').click();
  const day = new Intl.DateTimeFormat('en-US', { weekday: 'long', timeZone: 'Asia/Kolkata' }).format(
    new Date(),
  );
  await dialog.getByLabel(day).fill('Weekly revision');
  await button('Save topics').click();
  await page.getByText('Weekly focus · Weekly revision').first().waitFor();
  await page.goto(app);
  await page.reload();
  await row.getByText('Weekly focus · Weekly revision').waitFor({ timeout: 30000 });
  await page.setViewportSize({ width: 360, height: 780 });
  await hit.click();
  await button('In progress').click();
  await row.locator('button[aria-label*="Current status: In progress"]').waitFor();
  await page.goto(app + 'subjects/data-interpretation');
  await button('Edit weekly topics').click();
  await dialog.getByLabel('Monday').fill('Table practice');
  assert.equal(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth + 1), true);
  await button('Save topics').click();
  await page
    .locator('details[aria-label="Weekly topic rotation"] li')
    .filter({ hasText: 'Table practice' })
    .waitFor();
  await button('Edit weekly topics').click();
  await button('Restore defaults').click();
  await button('Save topics').click();
  await page
    .locator('details[aria-label="Weekly topic rotation"] li')
    .filter({ hasText: 'Table practice' })
    .waitFor({ state: 'hidden' });
  assert.deepEqual(failures, []);
  console.log('PASS task status, dashboard editing, weekly topics, reload, mobile and reset');
} catch (error) {
  console.error((await page?.locator('body').innerText())?.slice(0, 550));
  throw error;
} finally {
  await browser?.close();
  await server?.close();
}
