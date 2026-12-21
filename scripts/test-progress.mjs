import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { preview } from 'vite';

const server = await preview({ preview: { host: '127.0.0.1', port: 4196 } });
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const page = await browser.newPage({ serviceWorkers: 'block', viewport: { width: 1440, height: 940 } });
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
const chart = page.getByRole('region', { name: 'Study time chart' });
try {
  await page.goto(server.resolvedUrls.local[0] + '#/progress');
  await chart.waitFor({ timeout: 60000 });
  await page.getByRole('button', { name: /Open theme picker/ }).click();
  await page.getByText('Magic Bento', { exact: true }).first().click();
  await page.keyboard.press('Escape');
  await page.locator('html[data-palette=bento]').waitFor();
  await chart.hover({ position: { x: 22, y: 24 } });
  await page.locator('[aria-label="Study time chart"][data-lit]').waitFor({ timeout: 3000 });
  assert.equal(await page.locator('.report-stat').count(), 4);
  assert.equal(await chart.locator('.recharts-bar').count(), 2);
  for (const width of [1440, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 940 });
    await page.waitForTimeout(900);
    const layout = await page.evaluate(() => ({
      screen: document.documentElement.scrollWidth,
      clipped: Array.from(document.querySelectorAll('.report-stat, .report-stats .magic-bento__card'))
        .filter((el) => el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1)
        .map((el) => el.textContent),
    }));
    console.log(width, layout);
    if (process.env.CAPTURE) await page.screenshot({ path: 'progress-' + width + '.png' });
    assert.equal(layout.screen, width);
    assert.deepEqual(layout.clipped, []);
  }
  await page.getByText('Today', { exact: true }).first().click();
  await page.getByText('Last 30 days', { exact: true }).click();
  await page.reload();
  await chart.waitFor();
  assert.equal(await page.locator('html').getAttribute('data-palette'), 'bento');
  assert.deepEqual(errors, []);
  console.log('PASS Progress cards, responsive charts, light effect and palette persistence');
} finally {
  await browser.close();
  server.httpServer.close();
}
