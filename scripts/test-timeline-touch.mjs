import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
const base = 'http://127.0.0.1:' + (process.argv[2] || 4185) + '/#/';
const browser = await chromium.launch({ channel: 'chrome' });
try {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  const cdp = await page.context().newCDPSession(page);
  page.setDefaultTimeout(18000);
  await page.clock.setFixedTime(new Date('2026-12-31T09:06:00Z'));
  await page.goto(base);
  await page.locator('.daily-list').waitFor();
  await page.waitForTimeout(800);
  const coords = () =>
    page.evaluate(() => {
      const card = document.querySelector('.timeline');
      const list = document.querySelector('.daily-list [role=list]');
      return {
        page: scrollY,
        top: card.getBoundingClientRect().top,
        h: card.offsetHeight,
        inner: list.scrollTop,
        scrollable: list.scrollHeight - list.clientHeight,
      };
    });
  async function fling(start, end) {
    for (let i = 0; i <= 8; i++) {
      await cdp.send('Input.dispatchTouchEvent', {
        type: i === 8 ? 'touchEnd' : i === 0 ? 'touchStart' : 'touchMove',
        touchPoints: i === 8 ? [] : [{ x: 199, y: start + ((end - start) * i) / 7 }],
      });
      await page.waitForTimeout(15);
    }
    await page.waitForTimeout(1100);
  }
  console.log('start', await coords());
  await fling(470, 80);
  console.log('fling', await coords());
  await page.screenshot({ path: join(tmpdir(), 'study-fling.png') });
  assert.ok((await coords()).top >= 40 && (await coords()).top < 175);
  await fling(530, 295);
  console.log('inner', await coords());
  assert.ok((await coords()).inner > 0 && (await coords()).top >= 40);
  for (const subject of ['maths-calculation', 'reasoning', 'english']) {
    await page.goto(base + 'subjects/' + subject);
    const tracker = page.locator('.topic-tracker');
    await tracker.waitFor();
    await page.waitForTimeout(400);
    assert.equal(await tracker.evaluate((n) => n.open), false);
    await tracker.locator('summary').click();
    const body = tracker.locator('.topic-tracker-body');
    await body.waitFor();
    assert.ok(await body.evaluate((n) => n.clientHeight <= 0.53 * innerHeight));
    console.log(subject, await body.evaluate((n) => [n.clientHeight, n.scrollHeight]));
  }
} finally {
  await browser.close();
}
