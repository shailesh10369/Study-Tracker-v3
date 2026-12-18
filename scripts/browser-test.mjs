// Fresh, offline-capable local profile only. Does not connect to Supabase.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
const base = 'http://127.0.0.1:4173/';
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const ctx = await browser.newContext({
  viewport: { width: 1440, height: 920 },
  locale: 'en-IN',
  timezoneId: 'Asia/Kolkata',
});
const page = await ctx.newPage();
page.setDefaultTimeout(9500);
const errors = [];
page.on('requestfailed', (r) => console.log(r.url(), r.failure()));
page.on('console', (m) => {
  if (m.type() === 'error' || m.type() === 'warning') errors.push(m.text().slice(0, 250));
});
page.on('pageerror', (e) => errors.push(e.message));
const button = (name) => page.getByRole('button', { name, exact: true }).first();
const click = (name) => button(name).click();
const label = (name) => page.getByLabel(name, { exact: true }).first();
const shots = './docs/screenshots/';
const pause = (ms) => page.waitForTimeout(ms);
const go = async (path) => {
  await page.goto(base + '#/' + path);
  await pause(530);
};
const shot = async (name) => {
  await page.evaluate(() => window.scrollTo(0, 0));
  await pause(820);
  await page.screenshot({ path: shots + name + '.png', animations: 'disabled' });
  console.log('Captured', name);
};
const fill = async (name, value) =>
  page
    .locator('[name="' + name + '"]')
    .first()
    .fill(String(value));
const widths = [320, 360, 390, 412, 430, 768, 820, 1024, 1366, 1440, 1920];
let checks = 0;
async function fit(title) {
  const failures = [];
  for (const width of widths) {
    await page.setViewportSize({ width, height: width < 500 ? 844 : 920 });
    await pause(90);
    const bad = await page.evaluate(() => {
      const root = document.documentElement;
      if (root.scrollWidth <= innerWidth + 1) return;
      return {
        excess: root.scrollWidth - innerWidth,
        nodes: [...document.querySelectorAll('body *')]
          .filter(
            (el) =>
              el.getBoundingClientRect().right > innerWidth + 1 && el.getBoundingClientRect().left < innerWidth,
          )
          .slice(0, 5)
          .map((el) => el.tagName + '.' + String(el.className).slice(0, 30)),
      };
    });
    checks++;
    if (bad) failures.push([width, bad]);
  }
  await page.setViewportSize({ width: 844, height: 390 });
  await pause(120);
  checks++;
  if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)) failures.push('landscape');
  if (failures.length) errors.push([title, failures]);
  await page.setViewportSize({ width: 1440, height: 920 });
}
try {
  await fs.mkdir(shots, { recursive: true });
  await go('');
  await button('Local storage').waitFor({ timeout: 20000 });
  await page.waitForFunction(() => navigator.serviceWorker.controller != null, null, { timeout: 15000 });
  if (await button('Dismiss').isVisible()) await click('Dismiss');
  await page.locator('.task-face').first().waitFor({timeout:45000});await shot('dashboard-desktop');
  await page.setViewportSize({ width: 390, height: 844 });
  await shot('dashboard-mobile');
  await click('Open navigation');
  await page.getByRole('dialog').getByText('Reasoning').click();
  await page.locator('.nb-book, .nb-line').first().waitFor();
  await page.getByRole('link', { name: 'Home', exact: true }).click();
  await fit('dashboard');
  await click('Switch to light theme');
  await page.waitForSelector('html.light');
  await click('Switch to dark theme');
  await page.keyboard.press('Control+k');
  await label('Search Study Tracker').fill('maths');
  await label('Search Study Tracker').press('Enter');
  await label('Multiplication grid').waitFor();
  await shot('maths-calculation-desktop');
  await fit('matrix');
  await click('11–20');
  await click('Hide products');
  await click('17 times 8');
  await page.getByText('17 × 8 = 136', { exact: true }).waitFor();
  await shot('multiplication-matrix');
  await click('Formulas');
  await click('Save Percentage change');
  await shot('formula-library');
  await fit('formulas');
  await click('Speed drill');
  await label('Question type').selectOption('Tables');
  await click('Start round');
  for (let i = 0; i < 5; i++) {
    const prompt = await page.locator('.math-panel [role=status]').first().textContent();
    const [a, b] = prompt.match(/\d+/g).map(Number);
    await label('Answer').fill(String(i === 1 ? 0 : a * b));
    await label('Answer').press('Enter');
    await pause(260);
  }
  await shot('speed-drill');
  await click('Skip');
  await click('Finish');
  await shot('speed-drill-results');
  await fit('drill review');
  for (const name of ['Squares', 'Cubes', 'Roots', 'Fractions & percentages', 'Mental maths', 'History']) {
    await click(name);
    await pause(350);
    await fit(name);
  }
  await go('timer');
  await page.getByRole('timer').first().waitFor();
  await shot('timer-desktop');
  await go('study-plan');
  await button('Add activity').waitFor();
  await shot('study-plan');
  await go('');
  const second = page.getByRole('button', { name: /Change status for/ }).nth(1);
  await second.click();
  await click('Partially completed');
  await click('50%');
  await page
    .getByRole('button', { name: /Current status: Partially completed/ })
    .first()
    .waitFor();
  await page
    .getByRole('button', { name: /Show details for/ })
    .nth(1)
    .click();
  await label('Actual minutes').fill('12');
  await label('Actual minutes').blur();
  await pause(1400);
  await go('mocks');
  await click('Add mock result');
  await fill('name', 'Practice paper 01');
  await page.locator('[name=stage]').selectOption('full_length');
  await click('Detailed entry');
  for (let i = 0; i < 3; i++) {
    for (const [key, value] of Object.entries({
      total_questions: 30,
      correct_answers: 19 + i * 2,
      incorrect_answers: 4 - i,
      time_minutes: 20,
      max_marks: 30,
    }))
      await fill('sections.' + i + '.' + key, value);
  }
  await fill('max_marks', 90);
  await click('Use section scores as total');
  await click('Save mock test');
  await page.getByRole('dialog').waitFor({ state: 'hidden' });
  await page.getByText('Practice paper 01').first().waitFor();
  await pause(3800);
  await shot('mock-tests');
  await fit('mocks');
  await go('progress');
  await page.getByText('Daily completion', { exact: true }).first().waitFor();
  await shot('progress');
  await fit('progress');
  for (const route of ['data-interpretation', 'reasoning', 'general-awareness', 'english']) {
    await go('subjects/' + route);
    await fit(route);
  }
  await ctx.setOffline(true);
  await page.reload();
  await click('Add word');
  await fill('title', 'Prudent');
  await fill('detail', 'Careful about decisions');
  await click('Save word');
  await page.getByText('Prudent', { exact: true }).first().waitFor();
  await go('');
  const status = page.getByRole('button', { name: /Change status for/ }).first();
  await status.click();
  await click('Completed');
  await pause(1000);
  await page.reload();
  await page
    .getByRole('button', { name: /Current status: Completed/ })
    .first()
    .waitFor();
  await go('subjects/maths-calculation?tool=Formulas');
  assert.equal(await button('Save Percentage change').getAttribute('aria-pressed'), 'true');
  await ctx.setOffline(false);
  await click('Settings');
  await page.getByRole('tab', { name: 'Study & alerts' }).click();
  await label('Calculations per day').fill('40');
  await click('Save study preferences');
  await pause(500);
  await page.getByRole('tab', { name: 'Backup & data' }).click();
  const download = async (text) => {
    const response = page.waitForEvent('download');
    await page.getByText(text, { exact: true }).click();
    return fs.readFile(await (await response).path(), 'utf8');
  };
  const json = await download('Full backup (JSON)');
  const data = JSON.parse(json).data;
  assert.ok(data.tasks.some((t) => t.status === 'completed'));
  assert.ok(
    data.tasks.some((t) => t.status === 'partial' && t.actual_minutes === 12 && t.completion_percentage === 50),
  );
  assert.ok(data.mock_tests.some((m) => m.stage === 'full_length' && Number(m.total_score) === 60.75));
  for (const kind of ['preferences', 'round', 'vocabulary', 'stars'])
    assert.ok(
      data.study_records.some((r) => r.kind === kind),
      kind,
    );
  assert.ok((await download('Study data (CSV)')).length > 100);
  await page
    .locator('input[type=file]')
    .first()
    .setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(json) });
  await page.getByRole('button', { name: /Import backup/ }).click();
  await click('Yes, merge backup');
  await page
    .getByText(/Backup merged/)
    .first()
    .waitFor();
  await go('setup');
  await page.getByText('Connect Study Tracker to Supabase', { exact: true }).waitFor();
  await shot('setup-required');
  console.log('PASS browser journeys and', checks, 'viewport checks');
} catch (e) {
  console.log('Page', page.url(), (await page.locator('body').innerText()).slice(-1250));
  await page.screenshot({ path: 'failure.png' });
  throw e;
} finally {
  console.log('Console + layout issues', JSON.stringify(errors));
  await browser.close();
}
assert.deepEqual(errors, []);
