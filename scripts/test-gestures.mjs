import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const url = 'http://127.0.0.1:' + (process.argv[2] || 4185) + '/#/';
const page = await browser.newPage({ hasTouch: true, viewport: { width: 390, height: 850 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.setDefaultTimeout(18000);
const session = await page.context().newCDPSession(page);
async function swipe(x, y, dx) {
  for (let i = 0; i <= 8; i++) {
    await session.send('Input.dispatchTouchEvent', {
      type: i === 0 ? 'touchStart' : i === 8 ? 'touchEnd' : 'touchMove',
      touchPoints: i === 8 ? [] : [{ x: x + (dx * i) / 7, y }],
    });
  }
}
async function shot(key) {
  await page.waitForTimeout(650);
  await page.screenshot({ path: join(tmpdir(), 'study-' + key + '.png') });
}
try {
  await page.goto(url);
  await page.locator('.task-hit').first().waitFor();
  for (const width of [390, 1024]) {
    await page.setViewportSize({ width, height: 850 });
    const main = await page.locator('main').boundingBox();
    await page.waitForTimeout(350);
    await swipe(width - 52, main.y + 10, -width * 0.5);
    await page.waitForURL('**/#/timer');
    await page.locator('.timer-spiral canvas').first().waitFor({ state: 'attached' });
    await shot('spiral-' + width);
    await swipe(width * 0.45, main.y + 10, width * 0.4);
    await page.waitForURL('**/#/');
    await page.locator('.task-hit').first().waitFor();
    console.log('Swiped both ways', width);
  }
  await page.setViewportSize({ width: 1366, height: 850 });
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByRole('tab', { name: 'Study & alerts' }).click();
  const trigger = page.getByRole('button', { name: 'Open time picker' }).first();
  await trigger.click();
  const wheel = page.getByRole('spinbutton', { name: 'Minute', exact: true });
  const typed = page.getByRole('textbox', { name: 'Minute', exact: true });
  await wheel.waitFor();
  await shot('wheel');
  await typed.fill('18');
  await wheel.press('ArrowDown');
  assert.equal(await typed.inputValue(), '19');
  await page.getByRole('button', { name: 'Set time' }).click();
  await wheel.waitFor({ state: 'hidden' });
  await trigger.click();
  assert.equal(await typed.inputValue(), '19');
  console.log('TimeWheel typed, adjusted and reapplied');
  assert.deepEqual(errors, []);
} catch (e) {
  await shot('gesture-error');
  console.log(errors);
  throw e;
} finally {
  await browser.close();
}
