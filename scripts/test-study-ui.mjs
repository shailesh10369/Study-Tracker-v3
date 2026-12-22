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
  page.setDefaultTimeout(8500);
  const btn = (name) => page.getByRole('button', { name, exact: true }).first();
  const click = (name) => btn(name).click();
  const shot = async (name) => {
    await page.waitForTimeout(470);
    await page.screenshot({ path: join(tmpdir(), 'study-' + width + '-' + name + '.png') });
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
    const modal = page.getByRole('dialog', { name: 'Update status' });
    if (width === 1366) {
      await page.getByRole('button', { name: /Open theme picker/ }).click();
      await page.getByText('Live Aurora', { exact: true }).first().click();
      await page.keyboard.press('Escape');
      await page.locator('.live-aurora canvas').waitFor({ state: 'attached' });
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
    await page.goto(base + 'games');
    await btn('Orbit guard').waitFor();
    await shot('games');
    await fit();
    for (const game of ['Orbit guard', 'Neon rally', 'Classic', 'Crystal rush', 'Circuit check']) {
      await click(game);
      await click('Start round');
      await btn('Finish').waitFor();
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
      await fit();
      if (game === 'Orbit guard') await shot('results');
      await click('Change settings');
      console.log('Passed', width, game);
    }
  } catch (e) {
    await shot('error');
    console.log(width, page.url(), e.message.slice(0, 400));
    throw e;
  } finally {
    await page.close();
  }
}
try {
  for (const r of await Promise.allSettled(
    [
      [375, 812],
      [1366, 850],
      [320, 640],
    ].map(([w, h]) => test(w, h)),
  ))
    if (r.status === 'rejected') errors.push(r.reason.message.slice(0, 240));
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
