import { chromium } from 'playwright';
import assert from 'node:assert/strict';
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 950 } });
page.setDefaultTimeout(7500);
const base = 'http://127.0.0.1:' + (process.argv[2] || 4173) + '/#/';
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text().slice(0, 200));
});
const button = (name) => page.getByRole('button', { name, exact: true }).first();
const click = (name) => button(name).click();
const input = (name) => page.getByLabel(name, { exact: true }).first();
const wait = (n) => page.waitForTimeout(n);
const shot = async (name) => {
  await wait(370);
  await page.screenshot({ path: 'docs/screenshots/' + name + '.png' });
};
let checks = 0;
async function fit() {
  for (const width of [320, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: width < 500 ? 844 : 950 });
    await wait(130);
    assert.ok(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1),
      'Overflow ' + width,
    );
    checks++;
  }
}
const answer = async (correct = true) => {
  const q = await page.locator('.arcade-question').innerText();
  const [a, b] = q.match(/\d+/g).map(Number);
  await input('Answer').fill(correct ? String(a * b) : '0');
  await input('Answer').press('Enter');
  await wait(110);
};
try {
  await page.goto(base + 'subjects/maths-calculation?tool=Speed+drill');
  await button('Orbit guard').waitFor({ timeout: 20000 });
  if (await button('Dismiss').isVisible()) await click('Dismiss');
  await click('Orbit guard');
  await input('Question type').selectOption('Tables');
  await fit();
  await wait(3100);
  await shot('arcade-picker');
  await click('Start round');
  await answer();
  await click('Pause game');
  await click('Resume game');
  await page.getByText('1 hit', { exact: true }).waitFor();
  await fit();
  await click('Full screen speed drill');
  await page.locator('[data-expanded=true]').waitFor();
  await wait(1400);
  await shot('orbit-guard');
  await answer(false);
  await click('Skip');
  await click('Exit full screen');
  await click('Skip');
  await page.getByText(/Shields depleted/).waitFor();
  await click('Save as favourite');
  await button('Remove favourite').waitFor();
  await click('Change settings');
  await click('Neon rally');
  await click('10 Q');
  await click('Full screen');
  await page.locator('[data-expanded=true]').waitFor();
  await button('Start round').waitFor();
  assert.equal(await page.locator('.drill-run').count(), 0);
  await click('Start round');
  await answer();
  await answer();
  await fit();
  await shot('neon-rally');
  await page.setViewportSize({ width: 390, height: 844 });
  await shot('rally-mobile');
  await page.setViewportSize({ width: 1440, height: 950 });
  for (let i = 0; i < 6; i++) await answer();
  await page.getByText(/Race won/).waitFor();
  await click('Exit full screen');
  console.log('PASS shield loss, correct hit, race victory, favourite, fullscreen and inline games');
  for (const tool of ['Squares', 'Cubes']) {
    await click(tool);
    await page.locator('.power-columns').waitFor();
    const cells = await page
      .locator('.power-columns .power-cell')
      .evaluateAll((nodes) => nodes.map((n) => [n.offsetLeft, n.offsetTop]));
    assert.equal(cells[0][0], cells[9][0]);
    assert.equal(cells[0][1], cells[10][1]);
    assert.ok(cells[10][0] > cells[0][0]);
    await fit();
    await shot(tool.toLowerCase() + '-columns');
  }
  console.log('PASS column order');
  await page.goto(base + 'study-plan?tab=timetable');
  const select = input('Weekly template');
  await select.waitFor();
  assert.equal(await select.inputValue(), 'Bank exam');
  await click('New template');
  await input('Template name').fill('Science week');
  await click('Create template');
  await page.waitForFunction(
    () => document.querySelector('[aria-label="Weekly template"]')?.value === 'Science week',
  );
  await click('Add activity');
  await input('Activity name').fill('Kinematics');
  await input('New subject name').fill('Physics');
  await click('Add subject');
  await page.waitForFunction(
    () => document.querySelector('select[name=subject_id]')?.selectedOptions[0]?.textContent === 'Physics',
  );
  await page.getByRole('dialog').getByRole('button', { name: 'Add activity' }).click();
  await button('Edit Kinematics').waitFor();
  await click('Copy day');
  await page.getByRole('dialog').getByRole('checkbox').first().check();
  await click('Copy to selected days');
  await page
    .getByText(/2 scheduled days/)
    .first()
    .waitFor();
  await click('Make default');
  await click('Use this week');
  await page.getByText('Default for new dates', { exact: true }).waitFor();
  await page.reload();
  await button('Edit Kinematics').waitFor({ timeout: 15000 });
  await fit();
  await wait(3000);
  await shot('weekly-template');
  page.once('dialog', (d) => d.accept());
  await click('Apply template to this date');
  await page.getByText('Temporary timetable applied', { exact: true }).waitFor();
  await page.goto(base);
  await page
    .getByRole('link', { name: /Physics/ })
    .first()
    .click();
  await page.getByPlaceholder(/Add a custom Physics topic/).waitFor();
  await page.goto(base + 'study-plan?tab=timetable');
  await button('Edit Kinematics').waitFor();
  console.log('PASS one-day override and custom subject shortcut');
  await click('Duplicate');
  await click('Create copy');
  await page.waitForFunction(
    () => document.querySelector('[aria-label="Weekly template"]')?.value === 'Science week copy',
  );
  await button('Edit Kinematics').waitFor();
  await click('Manage templates');
  const hold = button('Hold to archive template');
  await hold.waitFor();
  await hold.click({ delay: 100 });
  assert.equal(await select.inputValue(), 'Science week copy');
  await hold.click({ delay: 1050 });
  await page.waitForFunction(
    () => document.querySelector('[aria-label="Weekly template"]')?.value === 'Science week',
  );
  await select.selectOption('Bank exam');
  await click('Make default');
  await click('Use this week');
  await page.getByText('Default for new dates', { exact: true }).waitFor();
  assert.ok((await page.getByRole('button', { name: /Edit / }).count()) > 1);
  console.log(
    'PASS blank week, custom subject, copy, archive, activation, original bank week and',
    checks,
    'width checks',
  );
  assert.deepEqual(errors, []);
} catch (e) {
  console.log(errors, page.url(), (await page.locator('body').innerText()).slice(-930));
  throw e;
} finally {
  await browser.close();
}
