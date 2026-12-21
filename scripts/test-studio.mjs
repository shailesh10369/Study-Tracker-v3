import assert from 'node:assert/strict';
import { chromium } from 'playwright';
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const page = await browser.newPage({ viewport: { width: 1220, height: 860 } });
const base = 'http://127.0.0.1:4173/#/';
const failures = [];
page.on('pageerror', (e) => {
  console.log(e.message);
  failures.push(e.message);
});
page.on('console', (e) => {
  if (['error', 'warning'].includes(e.type())) console.log(e.text().slice(0, 130));
});
page.setDefaultTimeout(8500);
const wait = (ms) => page.waitForTimeout(ms);
const button = (name) => page.getByRole('button', { name, exact: true }).first();
const click = (name) => button(name).click();
const tab = (name) => page.getByRole('tab', { name, exact: true }).first().click();
const shot = async (name) => {
  await wait(600);
  await page.screenshot({ path: 'docs/screenshots/' + name + '.png' });
};
async function fit() {
  for (const width of [320, 390, 768, 1024, 1220]) {
    await page.setViewportSize({ width, height: 860 });
    await wait(160);
    const sizes = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
    assert.ok(sizes[0] <= sizes[1] + 1, sizes.join('>'));
  }
}
async function goto(route) {
  await page.goto(base + route);
  await wait(670);
}
try {
  await goto('');
  await page.locator('.task-hit').first().waitFor({ timeout: 25000 });
  if (await button('Dismiss').isVisible()) await click('Dismiss');
  await page.locator('.task-hit').first().click();
  await button('In progress').waitFor();
  assert.equal(await page.locator('.task-face').first().getAttribute('data-done'), 'false');
  await click('Completed');
  await page.locator('.task-face[data-done=true]').first().waitFor();
  await page.locator('.task-hit').first().click();
  await click('Not started');
  await page.locator('.task-face[data-done=true]').first().waitFor({ state: 'hidden' });
  await click('Open calendar');
  await page.locator('.rdp-root').waitFor();
  await shot('calendar-studio');
  await page.locator('.rdp-day_button').filter({ hasText: /^12$/ }).first().click();
  await page
    .getByLabel('Choose date', { exact: true })
    .first()
    .evaluate((el) => {
      if (!el.value.endsWith('-12')) throw Error('date did not change');
    });
  await click('Go to today');
  await page.getByRole('button', { name: /Color theme/ }).click();
  await page.getByRole('switch', { name: 'Glossy finish' }).click();
  assert.equal(await page.locator('html').getAttribute('data-gloss'), 'off');
  await page.getByRole('switch', { name: 'Glossy finish' }).click();
  await page.keyboard.press('Escape');
  console.log('PASS task and calendar and theme');
  await click('Settings');
  await tab('Timetable');
  await page.getByLabel('Weekly template', { exact: true }).waitFor();
  await shot('settings-week');
  await page.locator('.settings-frame').getByRole('button', { name: 'Add activity', exact: true }).click();
  await page.getByLabel('Activity name', { exact: true }).waitFor();
  await page.keyboard.press('Escape');
  await wait(420);
  await tab('Study hours');
  await click('Open time picker');
  await page.getByLabel('Minute', { exact: true }).fill('15');
  await click('Set time');
  assert.ok((await page.locator('.settings-frame input[type=time]').first().inputValue()).endsWith(':15'));
  await click('Save study hours');
  await page.getByText('Study hours saved').first().waitFor();
  await tab('Day');
  await button('Add activity').waitFor();
  await tab('Study & alerts');
  await shot('preferences-studio');
  await click('Close dialog');
  console.log('PASS settings');
  await goto('timer');
  await shot('pomodoro');
  await click('Tap clock to start');
  await button('Pause').waitFor();
  await click('Tap clock to pause');
  await button('Resume').waitFor();
  await click('Tap clock to resume');
  await button('Pause').waitFor();
  await click('Finish');
  await button('Start Pomodoro').waitFor();
  console.log('PASS clock');
  await goto('games');
  await button('Crystal rush').waitFor();
  await button('Crystal rush').waitFor();
  await wait(1600);
  await shot('games');
  await fit();
  for (const game of ['Crystal rush', 'Circuit check']) {
    await click(game);
    await click('10 Q');
    await click('Start round');
    await page.locator('.tap-question').waitFor();
    await shot(game.split(' ')[0]);
    await fit();
    for (let i = 0; i < 10; i++) {
      await page.keyboard.press('1');
      await wait(85);
    }
    await page.locator('.victory-panel').waitFor();
    await shot('arcade-results');
    await click('Change settings');
  }
  console.log('PASS new arcade games');
  await goto('subjects/maths-calculation');
  await page.locator('.matrix-scroll').waitFor();
  await page.mouse.move(650, 460);
  await page.mouse.wheel(0, 340);
  await wait(350);
  assert.ok(await page.evaluate(() => window.scrollY > 10));
  await click('Fractions & percentages');
  await page.locator('.ratio-fact').first().waitFor();
  await shot('fractions');
  await fit();
  await click('Formulas');
  await page
    .locator('select')
    .filter({ hasText: 'Profit and loss' })
    .first()
    .selectOption({ label: 'Profit and loss' });
  await page.getByText('Step-by-step example & calculator').first().click();
  await page.locator('.worked-steps').first().scrollIntoViewIfNeeded();
  await page
    .locator('.worked-steps')
    .first()
    .evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await shot('profit');
  assert.match(await page.locator('.worked-steps').first().innerText(), /20%/);
  console.log('PASS scroll, fractions, CP and SP', failures);
  assert.deepEqual(failures, []);
} catch (e) {
  console.error((await page.locator('body').innerText()).slice(-430));
  await page.screenshot({ path: 'study-test-failure.png' });
  throw e;
} finally {
  await browser.close();
}
