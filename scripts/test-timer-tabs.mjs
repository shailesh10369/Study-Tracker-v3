// Real one-minute countdown in two tabs, sharing a clean on-device profile.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const base = 'http://127.0.0.1:' + (process.argv[2] || '3000') + '/#/';
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const context = await browser.newContext({ viewport: { width: 390, height: 800 } });
const first = await context.newPage(),
  second = await context.newPage();
const button = (page, name) => page.getByRole('button', { name, exact: true });
const failures = [];
for (const tab of [first, second]) {
  tab.setDefaultTimeout(12000);
  tab.on('pageerror', (error) => failures.push(error.message));
  tab.on('console', (msg) => {
    if (msg.type() === 'error') failures.push(msg.text().slice(0, 200));
  });
}

try {
  await first.goto(base + 'timer');
  await button(first, 'Local storage').waitFor({ state: 'attached' });
  await button(first, 'Countdown').click();
  await first.getByRole('spinbutton', { name: 'Minutes' }).fill('1');
  await second.goto(base + 'timer');
  await button(second, 'Start Pomodoro').waitFor();
  await button(first, 'Start Countdown').click();
  await button(second, 'Pause').waitFor();
  await button(second, 'Pause').click();
  await button(first, 'Resume').waitFor();
  await first.reload();
  await button(first, 'Resume').click();
  await button(second, 'Pause').waitFor();
  console.log('✓ Shared timer, pause, reload and resume');
  await first.goto(base + 'study-plan');
  await second.goto(base + 'study-plan');
  await Promise.race(
    [first, second].map((p) => p.getByText('Focus block complete', { exact: true }).waitFor({ timeout: 75000 })),
  );
  await second.goto(base + 'timer');
  await button(second, 'Start Pomodoro').waitFor();
  const history = second.locator('section').filter({ has: second.getByText('Focus history', { exact: true }) });
  await history.getByText('01:00', { exact: true }).waitFor();
  assert.equal(await history.locator('li').count(), 1);
  assert.deepEqual(failures, []);
  console.log('✓ Automatic expiry outside the timer page with exactly one 60-second history entry');
} catch (error) {
  console.log(failures, (await second.locator('body').innerText()).slice(-1100));
  throw error;
} finally {
  await browser.close();
}
