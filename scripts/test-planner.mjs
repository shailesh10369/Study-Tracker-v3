// Playwright against a local, unconfigured tracker. Never operates in a signed-in profile.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const base = 'http://127.0.0.1:' + (process.argv[2] || '3000') + '/#/';
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const page = await browser.newPage({ viewport: { width: 1366, height: 820 } });
const failures = [];
page.setDefaultTimeout(12000);
page.on('pageerror', (e) => {
  failures.push(e.message);
  console.error(e.message);
});
page.on('console', (m) => {
  if (m.type() === 'error') console.error(m.text().slice(0, 300));
});
const button = (name) => page.getByRole('button', { name, exact: true });
const tab = (name) => page.getByRole('tab', { name, exact: true });
const firstStatus = () =>
  page.getByRole('button', { name: /Change status for Calculation|Change status for Basic calculation/ }).first();
async function fit() {
  for (const width of [320, 360, 390, 412, 430, 768, 820, 1024, 1366, 1440, 1920]) {
    await page.setViewportSize({ width, height: 820 });
    await page.waitForTimeout(60);
    const offenders = await page.evaluate(() =>
      document.documentElement.scrollWidth <= innerWidth
        ? []
        : [...document.querySelectorAll('body *')]
            .filter((node) => node.getBoundingClientRect().right > innerWidth + 1)
            .slice(0, 8)
            .map((n) => [n.tagName, n.getBoundingClientRect().right, n.getAttribute('class')]),
    );
    assert.deepEqual(offenders, [], 'Overflow at ' + width + 'px ' + JSON.stringify(offenders));
  }
}
try {
  await page.goto(base + 'study-plan');
  await button('Add activity').waitFor({timeout:45000});
  await firstStatus().click();
  await button('Partially completed').click();
  await button('50%').click();
  await button('50%').waitFor({ state: 'hidden' });
  await page
    .getByRole('button', { name: /Current status: Partially completed/ })
    .first()
    .waitFor();
  await firstStatus().click();
  await button('Distracted').click();
  await page.getByLabel('Lost minutes (optional)').fill('12');
  await button('Save').click();
  await page.getByLabel('Lost minutes (optional)').waitFor({ state: 'hidden' });
  await button('Add activity').click();
  await page.getByLabel('Activity name').fill('Revision test');
  await button('Save activity').click();
  await button('Edit Revision test').waitFor();
  await button('Edit Revision test').click();
  await page.getByLabel('Duration (min)').fill('16');
  await button('Save activity').click();
  await page
    .getByText(/ · 16m/)
    .first()
    .waitFor();
  await fit();
  await tab('Calendar').click();
  await button('Next month').waitFor();
  await fit();
  await tab('Weekly').click();
  await button('Add activity').waitFor();
  await fit();
  console.log('✓ Partial and distracted statuses, lost time, single-date schedules and planner widths');
  await page.goto(base + 'timer');
  await page.waitForTimeout(400);
  await button('Countdown').click();
  await button('120 minutes').click();
  await page.getByRole('timer').filter({ hasText: '2:00:00' }).waitFor();
  await button('Flip clock').click();
  await fit();
  await button('Ring clock').click();
  await page.locator('.focus-config select').selectOption({ index: 1 });
  await button('Start Countdown').click();
  await button('Pause').waitFor();
  await page.waitForTimeout(1400);
  await button('Pause').click();
  await button('Resume').waitFor();
  const paused = await page.getByRole('timer').textContent();
  await page.reload();
  await button('Resume').waitFor();
  assert.equal(await page.getByRole('timer').textContent(), paused);
  await button('Resume').click();
  await button('Pause').waitFor();
  await page.waitForTimeout(1100);
  assert.notEqual(await page.getByRole('timer').textContent(), paused);
  await button('Finish').click();
  await page.getByText('Focus session saved', { exact: true }).waitFor();
  await page.waitForTimeout(400);
  await fit();
  assert.deepEqual(failures, []);
  console.log('✓ Timer presets, timed focus, pause, refresh recovery, resume, save and viewport widths');
} catch (e) {
  console.log((await page.locator('body').innerText()).slice(0, 1800));
  throw e;
} finally {
  await browser.close();
}
