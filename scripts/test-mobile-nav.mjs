import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const base = 'http://127.0.0.1:' + (process.argv[2] || 4185) + '/#/';
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const page = await browser.newPage({
  viewport: { width: 365, height: 812 },
  isMobile: true,
  hasTouch: true,
});
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const session = await page.context().newCDPSession(page);
async function swipe(x, y, dx) {
  for (let i = 0; i <= 9; i++) {
    await session.send('Input.dispatchTouchEvent', {
      type: i === 0 ? 'touchStart' : i === 9 ? 'touchEnd' : 'touchMove',
      touchPoints: i === 9 ? [] : [{ x: x + (dx * i) / 8, y }],
    });
    await page.waitForTimeout(19);
  }
  await page.waitForTimeout(650);
}
async function shot(name) {
  await page.screenshot({ path: join(tmpdir(), 'study-' + name + '.png') });
}
async function checkStrip(list) {
  await list.waitFor();
  const metrics = await list.evaluate((el) => ({
    tabs: new Set(Array.from(el.querySelectorAll(':scope > button')).map((t) => t.offsetTop)).size,
    overflow: el.scrollWidth - el.clientWidth,
    width: el.getBoundingClientRect().right,
  }));
  assert.equal(metrics.tabs, 1);
  assert.ok(metrics.width <= page.viewportSize().width, JSON.stringify(metrics));
  if (metrics.overflow > 8) {
    const box = await list.boundingBox();
    await swipe(box.x + box.width * 0.85, box.y + box.height / 2, -box.width * 0.62);
    assert.ok(await list.evaluate((el) => el.scrollLeft > 4), await list.getAttribute('class'));
  }
}
try {
  await page.goto(base + 'progress');
  const rail = page.locator('.section-rail');
  const offset = () => rail.evaluate((el) => el.scrollLeft / el.clientWidth);
  await page.locator('.report-stats').waitFor({ timeout: 60000 });
  await page.waitForTimeout(650);
  await shot('new-progress');
  await checkStrip(page.locator('[aria-label="Progress date range"]'));
  assert.equal(page.url(), base + 'progress');
  const dates = page.locator('[aria-label="Progress date range"]');
  async function centered(list, label) {
    const tab = list.getByRole('tab', { name: label, exact: true });
    await tab.tap();
    await page.waitForTimeout(850);
    const offset = await tab.evaluate((el) => {
      const parent = el.parentElement;
      const expected = Math.max(
        0,
        Math.min(
          parent.scrollWidth - parent.clientWidth,
          el.offsetLeft - (parent.clientWidth - el.offsetWidth) / 2,
        ),
      );
      return Math.abs(parent.scrollLeft - expected);
    });
    assert.ok(offset < 3, label + ' center offset ' + offset);
  }
  await centered(dates, 'Previous month');
  assert.ok(
    await dates.evaluate((el) => el.hasAttribute('data-fade-start') && el.hasAttribute('data-fade-end')),
  );
  await shot('centered');
  await centered(dates, 'Custom');
  assert.equal(await dates.getAttribute('data-fade-end'), null);
  const box = await rail.boundingBox();
  assert.equal(await offset(), 0);
  await swipe(300, box.y + 23, -245);
  assert.ok((await offset()) > 0.98);
  assert.equal(page.url(), base + 'progress');
  await swipe(60, box.y + 23, 232);
  assert.ok((await offset()) < 0.02);
  await swipe(59, 90, 218);
  await page.waitForURL('**/#/subjects/maths-calculation');
  await page.locator('.math-tabs').waitFor();
  await page.waitForTimeout(600);
  assert.ok((await offset()) > 0.98);
  assert.equal(await rail.locator('[aria-current=page]').innerText(), 'Maths');
  await shot('new-maths');
  await checkStrip(page.locator('.math-tabs'));
  await checkStrip(page.locator('.matrix-ranges'));
  await swipe(300, 90, -220);
  await page.waitForURL('**/#/progress');
  assert.ok((await offset()) < 0.02);
  console.log('Separate footer swipe, page-linked switch, progress and maths tabs passed');
  await page.getByRole('button', { name: 'Open settings' }).tap();
  const dialog = page.locator('.settings-frame');
  await dialog.waitFor();
  await page.waitForTimeout(600);
  const start = await dialog.boundingBox();
  await centered(page.locator('[data-glide-group="settings-tab-pill"]'), 'Study & alerts');
  await shot('alerts');
  await centered(page.locator('[data-glide-group="settings-tab-pill"]'), 'Timetable');
  await page.locator('.week-switcher').waitFor();
  await page.waitForTimeout(500);
  await shot('new-settings');
  assert.deepEqual(await dialog.boundingBox(), start);
  assert.ok(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth + 1));
  for (const id of ['settings-tab-pill', 'schedule-tab']) {
    await checkStrip(page.locator('[data-glide-group="' + id + '"]'));
  }
  await checkStrip(page.locator('.week-switcher'));
  await checkStrip(page.locator('.week-picker .template-actions'));
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'hidden' });
  console.log('Settings size and all three tab rows passed');
  const links = await rail.locator('a').evaluateAll((items) => items.map((a) => a.href));
  assert.equal(links.length, 11);
  for (const [width, height] of [
    [320, 720],
    [412, 860],
  ]) {
    await page.setViewportSize({ width, height });
    for (const href of links) {
      await page.goto(href);
      await page.waitForTimeout(700);
      // Wait for the footer to finish sliding after the viewport changes orientation.
      await page.waitForFunction(
        () => {
          const box = document.querySelector('.section-rail [aria-current=page]')?.getBoundingClientRect();
          return box && box.left >= 0 && box.right <= innerWidth + 1;
        },
        null,
        { timeout: 2500 },
      );
      const stats = await page.evaluate(() => {
        const pane = document.querySelector('[data-pane=current]');
        const rect = pane.getBoundingClientRect();
        const overflow = [...pane.querySelectorAll('*')]
          .filter(
            (n) =>
              n.getBoundingClientRect().right > innerWidth + 1 &&
              !n.closest('.math-tabs,[role=tablist],.study-pan'),
          )
          .slice(0, 3)
          .map((el) => el.className.toString().slice(0, 30));
        const link = document.querySelector('.section-rail [aria-current=page]');
        return [
          innerWidth,
          document.documentElement.scrollWidth,
          rect.left,
          rect.width,
          pane.scrollWidth,
          link?.innerText,
          link?.getBoundingClientRect().x,
          overflow,
        ];
      });
      if (stats[4] > stats[3] + 1) console.log('overflow', stats);
      assert.equal(stats[0], width);
      assert.equal(stats[1], width);
      assert.equal(stats[2], 13);
      assert.equal(stats[3], width - 26);
      assert.ok(stats[6] >= 0 && stats[6] < width, JSON.stringify(stats));
      if (href.endsWith('study-plan')) await checkStrip(page.locator('[data-glide-group=study-plan-tab]'));
    }
    console.log('11 panes aligned', width);
  }
  assert.deepEqual(errors, []);
} catch (e) {
  await shot('nav-failed');
  console.log('At', page.url(), errors);
  throw e;
} finally {
  await browser.close();
}
