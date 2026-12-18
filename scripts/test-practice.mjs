import { chromium } from 'playwright';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  const page = await browser.newPage();
  page.setDefaultTimeout(6500);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.context().setOffline(true);
  await page.goto(pathToFileURL('Study-Tracker-Practice.html').href);
  const click = (name) => page.getByRole('button', { name, exact: true }).first().click();
  let count = 0;
  for (const name of [
    'Tables',
    'Squares',
    'Cubes',
    'Roots',
    'Fractions & percentages',
    'Mental maths',
    'Formulas',
    'Speed drill',
    'History',
  ]) {
    await click(name);
    await page.waitForTimeout(200);
    for (const width of [320, 390, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 820 });
      await page.waitForTimeout(80);
      assert.ok(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
        name + ' ' + width,
      );
      count++;
    }
  }
  await click('Speed drill');
  for (const name of ['Orbit guard', 'Neon rally']) {
    await click(name);
    await click('Start round');
    const answer = page.getByLabel('Answer', { exact: true });
    await answer.fill('0');
    await answer.press('Enter');
    await click('Finish');
    await click('Change settings');
  }
  assert.deepEqual(errors, []);
  console.log('PASS offline games and', count, 'width checks');
} finally {
  await browser.close();
}
