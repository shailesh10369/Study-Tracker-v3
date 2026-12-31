import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
const browser = await chromium.launch({ channel: 'chrome' });
try {
  for (const width of [375, 1366]) {
    const mobile = width < 600;
    const page = await browser.newPage({
      viewport: { width, height: 812 },
      isMobile: mobile,
      hasTouch: mobile,
    });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.setDefaultTimeout(6500);
    const now = new Date('2026-12-30T07:00:00Z');
    await page.clock.install({ time: now });
    await page.clock.pauseAt(new Date(now.getTime() + 60000));
    const url = 'http://127.0.0.1:' + (process.argv[2] || 4185) + '/sky-strike.html?from=games';
    await page.goto(url);
    const shot = (name) =>
      page.screenshot({
        path: join(tmpdir(), 'study-sky-' + width + '-' + name + '.png'),
      });
    const text = (id) => page.locator('#' + id).innerText();
    const click = (id) => page.locator('#' + id).click();
    const jump = async (ms) => {
      await page.clock.fastForward(ms);
      await page.clock.fastForward(20);
    };
    await jump(50);
    await shot('intro');
    await click('start');
    if (await page.evaluate(() => document.fullscreenEnabled)) {
      await page.waitForFunction(() => !!document.fullscreenElement, null, { polling: 50 });
    }
    await jump(4900);
    if (mobile) await page.setViewportSize({ width, height: 430 });
    await jump(180);
    await shot('play');
    assert.equal(await page.locator('input').count(), 1);
    assert.equal(await page.locator('#answer').getAttribute('inputmode'), 'numeric');
    const first = await text('question');
    await click('pause');
    await jump(40000);
    assert.equal(await text('question'), first);
    assert.equal(await text('hearts'), '♥♥♥');
    await click('resume');
    function solve(q) {
      const n = q.match(/[\d.]+/g).map(Number),
        [a, b, c] = n;
      if (q.includes('²')) return a * a;
      if (q.includes('√')) return Math.sqrt(a);
      if (q.includes('∛')) return Math.round(Math.cbrt(a));
      if (q.includes('%')) return (a * b) / 100;
      if (q.startsWith('(')) return (a + b) * c;
      if (q.includes('÷')) return a / b + (c || 0);
      if (q.includes('−')) return Math.round(a - b);
      if (q.includes('+')) return Math.round(a + b * (c || 1));
      return a * b;
    }
    for (let i = 1; i <= 25; i++) {
      await jump(1000);
      const q = await text('question');
      await page.locator('#answer').fill(String(solve(q)));
      assert.equal(await text('kills'), String(i), q);
      await jump(260);
      if (i % 5 === 0) assert.match(await text('message'), /Level up/);
      await jump(1800);
    }
    assert.equal(await text('level'), '6');
    assert.equal(await text('streak'), '25');
    if (mobile) await page.setViewportSize({ width, height: 812 });
    for (let i = 0; i < 3; i++) {
      const q = await text('question');
      await jump(34000);
      await jump(100);
      assert.ok((await text('message')).includes(String(solve(q))));
      await jump(3100);
    }
    await shot('results');
    assert.equal(await page.locator('#review li').count(), 3);
    assert.equal(await text('accuracy'), '89%');
    assert.notEqual(await text('average'), '—');
    const best = await text('record');
    assert.equal(await text('total'), best);
    await page.reload();
    assert.equal(await text('best'), best);
    await click('start');
    await click('pause');
    await click('end');
    assert.equal(await text('accuracy'), '—');
    await click('again');
    assert.equal(await text('hearts'), '♥♥♥');
    assert.deepEqual(errors, []);
    console.log(
      'Sky Strike',
      width,
      'five level-ups, pause, 3 misses, results, saved best and restart passed',
    );
    await page.close();
    const picker = await browser.newPage({
      viewport: { width, height: 812 },
      isMobile: mobile,
      hasTouch: mobile,
    });
    await picker.goto(url.split('sky-strike.html')[0] + '#/games');
    const link = picker.getByRole('link', { name: /Sky Strike/ });
    await link.waitFor();
    await picker.waitForTimeout(900);
    assert.equal(await picker.locator('.arcade-picker .game-tile').count(), 6);
    assert.ok(await link.locator('i').evaluate((n) => getComputedStyle(n).backgroundImage !== 'none'));
    assert.ok(await picker.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await picker.screenshot({ path: join(tmpdir(), 'study-arcade-' + width + '.png') });
    await link.click();
    await picker.waitForURL(url);
    await picker.close();
  }
} finally {
  await browser.close();
}
