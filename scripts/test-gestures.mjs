import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const url = 'http://127.0.0.1:' + (process.argv[2] || 4185) + '/#/';
const page = await browser.newPage({
  hasTouch: true,
  viewport: { width: 390, height: 850 },
});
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
    if (width < 768) {
      await swipe(190, main.y + 10, 135);
      await page.waitForTimeout(320);
      assert.equal(await page.locator('.section-drawer').count(), 0);
      const drag = (type, x) =>
        session.send('Input.dispatchTouchEvent', {
          type,
          touchPoints: type === 'touchEnd' ? [] : [{ x, y: 90 }],
        });
      await drag('touchStart', 336);
      for (let x = 313; x > 142; x -= 24) {
        await drag('touchMove', x);
        await page.waitForTimeout(20);
      }
      await drag('touchMove', 142);
      const preview = page.locator('[data-pane=preview]');
      await preview.locator('.focus-face').waitFor({ state: 'attached' });
      await page.waitForFunction(
        () => Math.abs(document.querySelector('[data-pane=preview]')?.getBoundingClientRect().x - 196) < 4,
      );
      const before = await preview.boundingBox();
      assert.ok(Math.abs(before.x - 196) < 4, 'Half-swipe reveals timer at ' + before.x);
      assert.ok(page.url().endsWith('#/'));
      await shot('half-swipe');
      for (let x = 163; x <= 330; x += 21) await drag('touchMove', x);
      await drag('touchMove', 330);
      await drag('touchEnd', 330);
      await preview.waitFor({ state: 'detached' });
      assert.ok(page.url().endsWith('#/'));
      await swipe(width - 52, main.y + 10, -width * 0.5);
      await page.waitForURL('**/#/timer');
      assert.equal(await page.locator('.section-drawer').count(), 0);
      await page.locator('.focus-face').waitFor();
      await page.waitForTimeout(850);
      await swipe(42, 105, 192);
      await page.waitForURL('**/#/');
      await page.locator('.task-hit').first().waitFor();
      await page.waitForTimeout(700);
      assert.equal(await page.locator('.section-drawer').count(), 0);
      await swipe(42, main.y + 10, 195);
      await page.locator('.section-drawer').waitFor();
      await swipe(90, 160, 180);
      await page.locator('.section-drawer').waitFor({ state: 'detached' });
      await swipe(42, main.y + 10, 195);
      await page.locator('.section-drawer a[href="#/timer"]').click();
    } else await swipe(width - 52, main.y + 10, -width * 0.5);
    await page.waitForURL('**/#/timer');
    await page.locator('.clock-contours').first().waitFor({ state: 'attached' });
    assert.equal(await page.locator('.timer-spiral canvas').count(), 0);
    const radius = await page.locator('.orbit-tip circle').evaluate((node) => {
      const box = node.getBoundingClientRect(),
        face = node.closest('.focus-face').getBoundingClientRect();
      return (
        Math.hypot(
          box.x + box.width / 2 - face.x - face.width / 2,
          box.y + box.height / 2 - face.y - face.height / 2,
        ) / face.width
      );
    });
    assert.ok(radius < 0.474);
    await shot('spiral-' + width);
    const face = await page.locator('.focus-face').boundingBox();
    await page.touchscreen.tap(face.x + 6, face.y + 8);
    await page.waitForTimeout(200);
    assert.ok(await page.getByRole('button', { name: 'Tap clock to start' }).isVisible());
    const modes = page.locator('.focus-modes');
    const left = () => modes.evaluate((el) => el.style.getPropertyValue('--pill-left'));
    const first = await left();
    await modes.getByText('Countdown').click();
    assert.notEqual(await left(), first);
    await modes.getByText('Stopwatch').click();
    await shot('mode-' + width);
    await modes.getByText('Pomodoro').click();
    await swipe(width * 0.45, main.y + 10, width * 0.4);
    await page.waitForURL('**/#/');
    await page.locator('.task-hit').first().waitFor();
    console.log('Swiped both ways', width);
  }
  await page.setViewportSize({ width: 390, height: 850 });
  await page.goto(url + 'study-plan');
  await page.getByRole('heading', { name: 'Study Plan', exact: true }).first().waitFor();
  for (const [target, x, dx] of [
    ['mocks', 295, -181],
    ['games', 295, -181],
    ['mocks', 105, 170],
    ['study-plan', 105, 170],
    ['timer', 105, 170],
  ]) {
    await page.waitForTimeout(850);
    await swipe(x, 360, dx);
    await page.waitForURL('**/#/' + target);
    console.log('Swiped to', target);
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
