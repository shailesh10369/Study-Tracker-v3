import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const base = 'http://127.0.0.1:' + (process.argv[2] || 4173) + '/#/';
const errors = [];
async function test(width, height) {
  const page = await browser.newPage({
    viewport: { width, height },
    hasTouch: width < 600,
    isMobile: width < 600,
  });
  page.setDefaultTimeout(18000);
  const btn = (name) => page.getByRole('button', { name, exact: true }).first();
  const click = (name) => btn(name).click();
  const shot = async (name) => {
    await page.waitForTimeout(470);
    await page.screenshot({
      path: join(tmpdir(), 'study-' + width + '-' + name + '.png'),
    });
  };
  const fit = async () =>
    assert.ok(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
      'overflow at ' + width + ' ' + page.url(),
    );
  page.on('pageerror', (err) => errors.push(err.message));
  try {
    await page.goto(base, { timeout: 55000 });
    const hit = page.locator('.task-hit').first();
    await hit.waitFor({ timeout: 45000 });
    if (await btn('Dismiss').isVisible()) await click('Dismiss');
    const dial = page.getByRole('meter', { name: 'Day complete' });
    await dial.waitFor();
    const original = await dial.getAttribute('aria-valuenow');
    if (width < 600) {
      await dial.tap();
      assert.ok(await dial.evaluate((el) => el.getAnimations({ subtree: true }).length > 0));
    } else await dial.hover();
    assert.equal(await dial.getAttribute('aria-valuenow'), original);
    assert.equal(await page.locator('.dial [role=slider]').count(), 0);
    if (width < 600) {
      const motion = await page
        .locator('.mobile-sky')
        .evaluate((el) => getComputedStyle(el, '::before').animationName);
      assert.equal(motion, 'drift-light');
    }
    console.log('Read-only gauge', width);
    const modal = page.getByRole('dialog', { name: 'Update status' });
    if (width === 1366) {
      await page.locator('.magic-rings canvas').waitFor({ state: 'attached' });
      await page.locator('.summit-actions canvas').first().waitFor({ state: 'attached' });
      await page.mouse.move(258, 110);
      assert.ok(
        await page
          .locator('.daily-row button')
          .first()
          .evaluate((el) => getComputedStyle(el).cursor.includes('data:image/svg+xml')),
      );
      const pointer = page.locator('.study-pointer:not([hidden])');
      await pointer.waitFor({ state: 'attached' });
      assert.equal(await pointer.evaluate((el) => getComputedStyle(el, '::before').width), '26px');
      const edge = async (delta) =>
        page.locator('main').evaluate((main, delta) => {
          main.dispatchEvent(new WheelEvent('wheel', { deltaY: delta }));
          return main.getAnimations().some((a) => a.effect.getKeyframes().some((f) => f.translate));
        }, delta);
      await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
      assert.equal(await edge(-90), false);
      assert.equal(
        await page.evaluate(() => getComputedStyle(document.documentElement).scrollbarWidth),
        'none',
      );
      await page.waitForTimeout(560);
      await page.evaluate(() => scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }));
      assert.equal(await edge(90), false);
      assert.equal((await page.locator('.bp-side').boundingBox()).y, 0);
      await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
      const tasks = page.getByRole('list', { name: 'Daily tasks' });
      assert.equal(await tasks.evaluate((el) => getComputedStyle(el).overflowY), 'auto');
      const bounds = await tasks.boundingBox();
      await page.mouse.move(bounds.x + 120, Math.min(800, bounds.y + 34));
      await page.mouse.wheel(0, 95);
      await page.waitForFunction(() => {
        const r = document.querySelector('.timeline').getBoundingClientRect();
        return Math.abs(r.y + r.height / 2 - innerHeight / 2 - 28) < 12;
      });
      const box = await page.locator('.timeline').boundingBox();
      assert.ok(Math.abs(box.y + box.height / 2 - height / 2 - 28) < 15);
      assert.equal(await tasks.evaluate((el) => el.scrollTop), 0);
      // Keep the pointer in place, as with a two-finger trackpad scroll.
      await page.waitForTimeout(150);
      await page.mouse.wheel(0, 110);
      await page.waitForFunction(() => document.querySelector('.daily-list [role=list]').scrollTop > 0);
      await tasks.evaluate((el) => {
        el.scrollTop = 0;
        window.scrollTo({ top: 0, behavior: 'instant' });
      });
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.locator('.magic-rings').waitFor({ state: 'detached' });
      assert.equal(await edge(-90), false);
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      console.log('Cursor, fixed sidebar, no bounce and reduced motion passed');

      await page.getByRole('button', { name: /Open theme picker/ }).click();
      await page.getByText('Live Aurora', { exact: true }).first().click();
      await page.keyboard.press('Escape');
      await page.locator('.live-aurora canvas').nth(1).waitFor({ state: 'attached' });
      await page.mouse.move(680, 310);
      await shot('live');
      await page.getByRole('button', { name: /Open theme picker/ }).click();
      await page.getByText('Magic Bento', { exact: true }).first().click();
      await page.keyboard.press('Escape');
    }
    await hit.click();
    await modal.waitFor();
    await shot('status');
    const rect = await modal.boundingBox();
    assert.ok(Math.abs(rect.y + rect.height / 2 - height / 2) < 5);
    for (const name of ['Skipped', 'Slept', 'Pending', 'Completed']) {
      if (!(await modal.isVisible())) await hit.click();
      await modal.getByRole('button', { name, exact: true }).click();
      await modal.waitFor({ state: 'hidden' });
      if (name === 'Skipped') {
        await hit.click();
        await modal.getByRole('button', { name: 'Reason: Tired' }).click();
        await modal.waitFor({ state: 'hidden' });
      }
    }
    console.log('Task status passed', width);
    await page.goto(base + 'progress');
    const chart = page.getByRole('slider', { name: 'Daily completion' });
    await chart.waitFor({ timeout: 30000 });
    await fit();
    await shot('progress');
    await chart.scrollIntoViewIfNeeded();
    await chart.hover();
    await shot('ribbon');
    const inside = await chart.evaluate((el) => {
      const b = el.getBoundingClientRect(),
        p = el.closest('section').getBoundingClientRect();
      return b.left >= p.left && b.right <= p.right && p.right <= innerWidth;
    });
    assert.ok(inside, 'Plot must fit its card');
    assert.equal(
      await page
        .locator('.report-fill')
        .evaluateAll((els) => new Set(els.map((el) => getComputedStyle(el).backgroundImage)).size),
      4,
    );
    assert.equal(
      await chart.evaluate((el) => getComputedStyle(el).cursor.includes('data:image/svg+xml')),
      width === 1366,
    );

    assert.equal(await page.locator('[aria-label="Day by day"] [role=img]').count(), 7);
    assert.ok((await page.locator('.water-meter').count()) >= 1);
    assert.equal(await page.locator('.session-strip').count(), 0);
    await chart.press('End');
    await page.getByTitle(/Change in percentage points/).waitFor();
    for (const [name, days] of [
      ['This week', 7],
      ['Last 30 days', 30],
      ['Last 7 days', 7],
      ['Today', 1],
    ]) {
      await page.getByRole('tab', { name, exact: true }).click();
      if (name !== 'This week')
        await page.waitForFunction(
          (n) =>
            document.querySelectorAll('.study-pan .recharts-bar').length > 0 &&
            document.querySelector('.study-pan > div').style.minWidth === n * 66 + 10 + 'px',
          days,
        );
      // This profile only has today's scheduled sessions, even in a 30-day range.
      assert.equal(
        Number(await chart.getAttribute('aria-valuemax')),
        [0, 6].includes(new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Kolkata' })).getDay())
          ? 5
          : 10,
      );
      assert.equal(await chart.locator('.day-dot').count(), 0);
      assert.ok((await chart.locator('[data-tick]').count()) <= 3);
      if (days === 30) {
        if (width === 1366) {
          await chart.evaluate((el) => el.scrollIntoView({ behavior: 'instant', block: 'center' }));
          await page.waitForTimeout(450);
          const rect = await chart.boundingBox();
          const readPosition = async (x) => {
            await page.mouse.move(rect.x + x * rect.width, rect.y + 55);
            return chart.evaluate((el) => [
              parseFloat(el.style.getPropertyValue('--ac-x')),
              el.getAttribute('aria-valuenow'),
            ]);
          };
          const [left, day] = await readPosition(0.37);
          const [right, next] = await readPosition(0.38);
          assert.equal(day, next);
          assert.ok(right > left);
          await readPosition(0.05);
          const stamp = await chart.locator('[data-stamp]').innerText();
          assert.match(stamp, /[AP]M · [\d.]+%/);
          const halfway = parseFloat(stamp.split(' · ').at(-1));
          await chart.press('End');
          assert.equal((await chart.boundingBox()).y, rect.y);
          const last = parseFloat((await chart.locator('[data-stamp]').innerText()).split(' · ').at(-1));
          assert.ok(halfway > 0 && halfway < last, 'Cursor should follow the curve between daily totals');
        }
        const earlier = page.getByRole('button', {
          name: 'Earlier study days',
        });
        await earlier.waitFor();
        const strip = page.locator('.study-pan');
        await strip.click({ position: { x: 50, y: 70 } });
        assert.equal(
          await strip.evaluate((el) =>
            [el, ...el.querySelectorAll(':focus')].every(
              (node) => getComputedStyle(node).outlineStyle === 'none',
            ),
          ),
          true,
        );
        const before = await strip.evaluate((el) => el.scrollLeft);
        assert.ok(before > 0);
        await earlier.click();
        await page.waitForFunction(
          (before) => document.querySelector('.study-pan').scrollLeft < before,
          before,
        );
        await page.getByRole('button', { name: 'Later study days' }).click();
        await chart.press('End');
        await shot('thirty');
      }
    }
    for (const name of ['Today', 'Last 7 days', 'Custom']) {
      await page.getByRole('tab', { name, exact: true }).click();
      await chart.waitFor();
    }
    await chart.press('Home');
    await chart.press('ArrowRight');
    assert.equal(await chart.getAttribute('aria-valuenow'), '1');
    const cell = page.locator('[aria-label^="Daily study heatmap"] button').first();
    await cell.scrollIntoViewIfNeeded();
    await shot('heat');
    const size = await cell.boundingBox();
    assert.ok(Math.abs(size.width - size.height) < 1, 'heat cells ' + JSON.stringify(size));
    console.log('Progress passed', width);
    await page.goto(base + 'subjects/maths-calculation');
    await click('Fractions & percentages');
    const chips = page.getByRole('region', { name: 'Handy multiples' }).locator('button');
    await chips.first().waitFor({ timeout: 20000 });
    assert.equal(await chips.count(), 12);
    await chips.first().click();
    await fit();
    await shot('math');
    console.log('Fractions passed', width);
    await click('Formulas');
    const example = page.locator('.open-solution').first();
    await example.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
    await example.click();
    await page
      .locator(width < 768 ? '.solution-sheet .exam-question' : '.formula-dropdown .exam-question')
      .waitFor();
    await shot('solution');
    await click('Close solution');
    await click('Bank exam practice');
    await page.locator('.solution-sheet summary').click();
    await click('Next question');
    await click('Close solution');
    await fit();
    await page.goto(base + 'games');
    await btn('Orbit guard').waitFor();
    const track = page.locator('.games-intro .racing-track');
    if (width < 600) {
      assert.equal(await track.locator('canvas').count(), 0);
      await track.locator('.retro-road').waitFor();
    } else await track.locator('canvas').waitFor({ state: 'attached', timeout: 20000 });
    await track.hover({ position: { x: 100, y: 98 } });
    await page.mouse.down();
    await page.waitForSelector('.games-intro [data-boost=true]');
    await page.mouse.up();
    await page.waitForSelector('.games-intro [data-boost=false]');
    await shot('games');
    const start = await btn('Start round').boundingBox();
    assert.ok(start.y + start.height < height - 54, 'Start round is visible above navigation');
    await click('Full screen');
    await btn('Exit full screen').waitFor();
    if (width < 600) {
      assert.ok(await page.evaluate(() => !document.fullscreenElement));
      const frame = await page.locator('.revision-frame[data-expanded=true]').boundingBox();
      assert.ok(Math.abs(frame.y) < 2 && Math.abs(frame.height - height) < 2, JSON.stringify(frame));
    }
    assert.ok(await btn('Start round').isVisible());
    assert.equal(await page.locator('.drill-run').count(), 0);
    await click('Exit full screen');
    await btn('Full screen').waitFor();
    await fit();
    for (const game of ['Orbit guard', 'Neon rally', 'Classic', 'Crystal rush', 'Circuit check']) {
      await click(game);
      await click('Start round');
      await btn('Finish').waitFor();
      if (width < 600) assert.equal(await page.locator('.in-round-stats').isVisible(), false);
      const typing = !['Crystal rush', 'Circuit check'].includes(game);
      if (typing && width < 600) {
        const field = page.getByLabel('Answer', { exact: true });
        assert.equal(await field.getAttribute('readonly'), '');
        await page.locator('.drill-pad').getByRole('button', { name: '7', exact: true }).click();
        assert.equal(await field.inputValue(), '7');
        assert.ok(await field.evaluate((el) => el !== document.activeElement));
        await shot(game.split(' ')[0]);
        await fit();
        if (width === 375 && game === 'Neon rally') {
          await page.setViewportSize({ width: 812, height: 375 });
          await shot('landscape');
          await fit();
          await page.setViewportSize({ width, height });
        }
        await page.locator('.pad-submit').click();
      } else if (!typing) {
        await page.locator('.tap-options button').first().click();
        await shot(game.split(' ')[0]);
      } else {
        await page.getByLabel('Answer', { exact: true }).fill('2');
        await page.getByLabel('Answer', { exact: true }).press('Enter');
      }
      await click('Finish');
      await btn('Change settings').waitFor();
      await page.locator('.round-results .drill-metrics').first().waitFor();
      await fit();
      if (game === 'Orbit guard') await shot('results');
      await click('Change settings');
      console.log('Passed', width, game);
    }
  } catch (e) {
    await shot('error');
    console.log(width, page.url(), e.message.slice(0, 1300));
    throw e;
  } finally {
    await page.close();
  }
}
try {
  // Each page boots a local database and GPU effects. Run sequentially so
  // a slower mobile layout can be tested without three competing renderers.
  for (const [width, height] of [
    [375, 812],
    [320, 640],
    [1366, 850],
  ]) {
    if (!process.argv[3] || Number(process.argv[3]) === width) await test(width, height);
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
