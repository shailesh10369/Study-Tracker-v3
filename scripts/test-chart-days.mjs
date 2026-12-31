import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

// Run against the local profile in an isolated browser. Leave the 27th empty.
const browser = await chromium.launch({ channel: 'chrome' });
const base = 'http://127.0.0.1:' + (process.argv[2] || 4185) + '/#/';
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
  });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.setDefaultTimeout(28000);
  for (const day of [26, 28, 29]) {
    await page.clock.setFixedTime(new Date('2026-12-' + day + 'T08:10:00Z'));
    if (day === 26) await page.goto(base);
    else await page.reload();
    await page.locator('.daily-row [role=checkbox]').first().waitFor();
    assert.ok((await page.locator('.day-head').innerText()).includes(String(day)));
    if (day === 28) {
      const first = page.locator('.daily-row [role=checkbox]').first();
      await first.click();
      await page.locator('.daily-row [aria-checked=true]').first().waitFor();
      await page.waitForTimeout(700);
      await page
        .locator('.daily-row')
        .first()
        .getByRole('button', { name: /Show details/ })
        .click();
      const actual = page.getByLabel('Actual minutes', { exact: true }).first();
      await actual.fill('19');
      await actual.blur();
      await page.locator('.daily-row').first().getByText('Saved', { exact: true }).waitFor();
    }
  }
  await page.evaluate(async () => {
    const { LOCAL_ID } = await import('/src/lib/localId.ts');
    const { saveRound } = await import('/src/features/subjects/drill.ts');
    for (let i = 0; i < 15; i++)
      saveRound(LOCAL_ID, {
        at: Date.now() - i * 3600000,
        mode: 'Squares',
        seconds: 60,
        elapsed: 60,
        right: i === 4 ? 0 : 4 + (i % 6),
        wrong: i === 4 ? 0 : 4 - (i % 4),
        skipped: i === 4 ? 2 : 0,
        streak: 3,
        missed: [],
      });
  });
  await page.goto(base + 'progress');
  const chart = page.locator('.ribbon-plot');
  await chart.waitFor();
  await page.getByRole('tab', { name: 'Last 30 days', exact: true }).click();
  await page.waitForFunction(() => document.querySelector('.study-pan > div')?.style.minWidth === '1990px');
  assert.equal(await chart.locator('.missing-day').count(), 0);
  assert.equal((await chart.locator('path').first().getAttribute('d')).split('M').length, 2);
  await chart.press('Home');
  const stamp = chart.locator('[data-stamp]');
  assert.match(await stamp.innerText(), /30 Nov.*0%/);
  await chart.press('End');
  await chart.press('ArrowLeft');
  await chart.press('ArrowLeft');
  assert.match(await stamp.innerText(), /27 Dec.*0%/);
  await chart.press('ArrowRight');
  assert.match(await stamp.innerText(), /28 Dec.*[AP]M.*10%/);
  assert.equal(await page.locator('.session-strip').count(), 0);
  assert.equal(await page.getByText('No plan', { exact: true }).count(), 0);
  await chart.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await page.waitForTimeout(700);
  const box = await chart.boundingBox();
  await page.mouse.move(box.x + box.width * (1 - 0.48 / 29), box.y + 20);
  assert.equal(await chart.evaluate((el) => getComputedStyle(el).cursor), 'crosshair');
  const label = await stamp.innerText();
  assert.match(label, /29 Dec.*[AP]M.*%/);
  await page.screenshot({ path: join(tmpdir(), 'study-chart-days.png') });
  console.log('Missing Dec 27, recorded Dec 28, time in estimate, 30 calendar days passed', label);
  await page
    .getByText('Practice and time patterns', { exact: true })
    .evaluate((el) => el.scrollIntoView({ block: 'start', behavior: 'instant' }));
  await page.getByRole('button', { name: /Attempts\/min/ }).click();
  await page.getByText('Questions attempted per minute in each round.').waitFor();
  await page
    .getByRole('button', { name: /Accuracy/ })
    .first()
    .click();
  await page.waitForTimeout(700);
  await page.locator('.practice-charts .recharts-bar').first().waitFor();
  await page.locator('.practice-charts .recharts-pie').first().waitFor();
  const trend = page.locator('.practice-charts .recharts-line-curve').first();
  await trend.waitFor();
  assert.equal((await trend.getAttribute('d')).split('M').length, 2);
  console.log('Practice charts populated, accuracy and pace toggle passed');
  await page.waitForTimeout(700);
  await page.screenshot({ path: join(tmpdir(), 'study-patterns.png') });
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
