import assert from 'node:assert/strict';
import { chromium } from 'playwright';
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const base = 'http://127.0.0.1:4173/#/';
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const wait = (ms) => page.waitForTimeout(ms);
const button = (name) => page.getByRole('button', { name, exact: true }).first();
const click = (name) => button(name).click();
const shot = async (name) => {
  await wait(460);
  await page.screenshot({ path: 'docs/screenshots/' + name + '.png' });
};
const daily = page.locator('.daily-list [role=list]');
const grips = daily.locator('.task-grip');
const first = grips.first();
page.setDefaultTimeout(10000);
try {
  await page.goto(base);
  await first.waitFor({ timeout: 35000 });
  if (await button('Dismiss').isVisible()) await click('Dismiss');
  await page.locator('.subject-link').first().hover();
  await shot('subject-bento');
  assert.equal(await page.locator('.magic-bento__card').count(), 5);
  assert.equal(await page.locator('html').evaluate((el) => getComputedStyle(el).scrollbarWidth), 'none');
  await button('Quick navigation').hover();
  await wait(160);
  const w1 = (await button('Quick navigation').boundingBox()).width;
  await wait(620);
  const w2 = (await button('Quick navigation').boundingBox()).width;
  console.log('Search widths', w1, w2);
  assert.ok(w2 > w1 && w1 > 38);
  await page.mouse.move(0, 30);
  await wait(740);
  const id = await first.getAttribute('aria-label');
  const box = await first.boundingBox();
  const x = box.x + box.width / 2;
  await page.mouse.move(x, box.y + 10);
  await page.mouse.down();
  await page.mouse.move(x, 886, { steps: 12 });
  await wait(850);
  const list = await daily.boundingBox();
  await page.mouse.move(x, Math.min(894, list.y + list.height - 6));
  await wait(1350);
  const state = await daily.evaluate((el) => [el.scrollTop, el.scrollHeight - el.clientHeight]);
  console.log('Scrolled', state);
  await shot('drag-timeline');
  assert.ok(state[0] > 0 && Math.abs(state[1] - state[0]) < 3);
  await page.mouse.up();
  await page.getByText('Schedule updated', { exact: true }).first().waitFor();
  assert.equal(await grips.last().getAttribute('aria-label'), id);
  await page.reload();
  await first.waitFor({ timeout: 22000 });
  assert.equal(await grips.last().getAttribute('aria-label'), id);
  assert.equal(await daily.locator('[data-done=true]').count(), 0);
  await first.focus();
  const other = await first.getAttribute('aria-label');
  await first.press('ArrowDown');
  await page.getByText('Schedule updated', { exact: true }).first().waitFor();
  assert.equal(await grips.nth(1).getAttribute('aria-label'), other);
  await daily.focus();
  await daily.press('Home');
  await wait(350);
  await daily.press('Enter');
  await daily.locator('[data-done=true]').first().waitFor();
  console.log('PASS persistent drag, auto-scroll and keyboard');
  await page.setViewportSize({ width: 390, height: 820 });
  await wait(4700);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await shot('mobile-timeline');
  const meter = page.locator('.subject-meter').first();
  assert.ok(
    await meter.evaluate(
      (el) =>
        el.getBoundingClientRect().bottom < el.closest('.magic-bento__card').getBoundingClientRect().bottom,
    ),
  );
  // Use Chromium touch input to exercise the grip while retaining touch scrolling elsewhere.
  await daily.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  const touch = await page.context().newCDPSession(page);
  await touch.send('Emulation.setTouchEmulationEnabled', { enabled: true });
  const mobileGrip = await first.boundingBox();
  const touchId = await first.getAttribute('aria-label');
  const dragTo = (type, y) =>
    touch.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: type === 'touchEnd' ? [] : [{ x: mobileGrip.x + 14, y }],
    });
  await dragTo('touchStart', mobileGrip.y + 18);
  await dragTo('touchMove', mobileGrip.y + 50);
  const bottom = await daily.boundingBox();
  await dragTo('touchMove', bottom.y + bottom.height - 4);
  await wait(1700);
  await dragTo('touchEnd');
  await page.getByText('Schedule updated', { exact: true }).first().waitFor();
  assert.equal(await grips.last().getAttribute('aria-label'), touchId);
  assert.equal(await daily.locator('[data-done=true]').count(), 1);
  await touch.send('Emulation.setTouchEmulationEnabled', { enabled: false });
  await touch.detach();
  console.log('PASS touch drag and mobile subject progress');

  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.setViewportSize({ width: 1440, height: 900 });
  await wait(430);
  await click('Open calendar');
  const input = page.getByLabel('Type date');
  await input.fill('31/02/2027');
  await input.press('Enter');
  await page.getByText('Enter a valid date as DD/MM/YYYY.').waitFor();
  await input.fill('05/01/2027');
  await input.press('Enter');
  assert.equal(await page.locator('input[aria-label="Choose date"]').inputValue(), '2027-01-05');
  await click('Settings');
  await page.getByRole('tab', { name: 'Timetable', exact: true }).click();
  await page.getByRole('tab', { name: 'Study hours', exact: true }).click();
  await click('Open time picker');
  await page.getByRole('textbox', { name: 'Hour', exact: true }).fill('2');
  const period = page.getByRole('button', { name: 'Switch AM or PM' });
  if ((await period.textContent()) === 'AM') await period.click();
  await page.getByRole('textbox', { name: 'Minute', exact: true }).fill('55');
  await click('+15 min');
  await shot('time-entry');
  await page.getByRole('textbox', { name: 'Minute', exact: true }).press('Enter');
  assert.ok(
    (await page.locator('.settings-frame input[type=time]').first().inputValue()).startsWith('15:10'),
  );
  await wait(400);
  await click('Close dialog');
  await page.goto(base + 'subjects/data-interpretation');
  const select = page.locator('.nb-fields select').first();
  await select.waitFor();
  await wait(500);
  await select.click();
  const pickerStyle = () =>
    select.evaluate((el) => {
      const s = getComputedStyle(el, '::picker(select)');
      return [el.matches(':open'), s.opacity, s.transitionDuration, s.scrollbarWidth, s.appearance];
    });
  console.log('opening', await pickerStyle());
  await shot('topic-dropdown');
  const opened = await pickerStyle();
  assert.ok(opened[0] && opened[1] === '1' && opened[2] !== '0s' && opened[3] === 'none');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await wait(100);
  console.log('closing', await pickerStyle());
  await wait(400);
  assert.ok(await select.evaluate((el) => el.selectedIndex > 0));
  assert.deepEqual(errors, []);
  console.log('PASS typed dates, time, validation and topic dropdown');
} catch (e) {
  console.log(errors);
  await shot('error-interactions');
  throw e;
} finally {
  await browser.close();
}
