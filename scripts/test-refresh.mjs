import assert from 'node:assert/strict';
import { chromium } from 'playwright';
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 910 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const base = 'http://127.0.0.1:4173/#/';
const wait = (ms) => page.waitForTimeout(ms);
const button = (name) => page.getByRole('button', { name, exact: true }).first();
const click = (name) => button(name).click();
const shot = async (name) => {
  await wait(650);
  await page.screenshot({ path: 'docs/screenshots/' + name + '.png' });
};
async function fit(width, selector) {
  await page.setViewportSize({ width, height: 880 });
  await wait(260);
  for (const sel of ['html', selector]) {
    const bad = await page
      .locator(sel)
      .evaluateAll((nodes) =>
        nodes
          .filter((el) => el.scrollWidth > el.clientWidth + 2)
          .map((el) => [el.className, el.scrollWidth, el.clientWidth]),
      );
    assert.deepEqual(bad, [], width + ' ' + JSON.stringify(bad));
  }
}
page.setDefaultTimeout(11500);
try {
  await page.addInitScript(() => localStorage.setItem('study.gloss', 'liquid'));
  await page.goto(base);
  await page.locator('.task-hit').first().waitFor({ timeout: 35000 });
  if (await button('Dismiss').isVisible()) await click('Dismiss');
  assert.equal(await page.locator('html').getAttribute('data-gloss'), 'on');
  assert.equal(await page.locator('.st-check,.st-sky,.st-reactor').count(), 0);
  await page.locator('.task-state button[aria-label^="Change status"] svg').first().waitFor();
  await click('Switch to light theme');
  await button('Switch to dark theme').waitFor();
  await wait(710);
  await click('Switch to dark theme');
  await wait(710);
  await shot('restored-home');
  await page.goto(base + 'timer');
  await click('Tap clock to start');
  await button('Pause').waitFor();
  await wait(1200);
  await click('Tap clock to pause');
  await button('Resume').waitFor();
  const primary = page.locator('.focus-primary');
  const checkFill = async () =>
    assert.notEqual(await primary.evaluate((el) => getComputedStyle(el).backgroundColor), 'rgba(0, 0, 0, 0)');
  await checkFill();
  await shot('timer-paused');
  await click('Switch to light theme');
  await wait(800);
  await checkFill();
  await shot('timer-light');
  await click('Switch to dark theme');
  await wait(770);
  await fit(320, '.focus-actions');
  await shot('timer-small');
  await click('Flip clock');
  await click('Full-screen focus');
  await page.locator('.bp-full-clock').waitFor();
  await fit(390, '.focus-face');
  await page.keyboard.press('Escape');
  await wait(450);
  await click('Resume');
  await button('Pause').waitFor();
  await click('Finish');
  await button('Start Pomodoro').waitFor();
  console.log('PASS previous theme and task controls, timer, flip and mobile');
  await fit(1440, '.focus-actions');
  await page.goto(base + 'subjects/maths-calculation');
  await click('Fractions & percentages');
  const facts = page.locator('.ratio-fact');
  await facts.first().waitFor();
  await page.evaluate(() => document.fonts.ready);
  assert.equal(await facts.count(), 20);
  assert.equal(await facts.first().locator('.mfrac').count(), 1);
  assert.equal(await page.locator('.piece-strip').count(), 0);
  const title = page.locator('.section-name .shiny-text');
  await title.hover();
  await wait(480);
  const x = await title.evaluate((el) => parseFloat(el.style.getPropertyValue('--shine-x')));
  assert.ok(x > 30 && x < 70, 'pointer ' + x);
  await shot('math-typeset');
  await facts.first().click();
  assert.equal(await page.getByLabel('Denominator', { exact: true }).inputValue(), '2');
  await page.getByText('How it works').click();
  await page.getByLabel('Denominator', { exact: true }).fill('0');
  await page.getByText(/nonzero denominator/).waitFor();
  for (let i = 0; i < 7; i++) {
    await page.getByLabel('Conversion', { exact: true }).selectOption(String((i + 1) % 7));
    assert.equal(await page.locator('.fraction-output .katex').count(), 2);
  }
  await page.evaluate(() => window.scrollTo(0, 0));
  for (const w of [320, 360, 375, 390, 430, 768, 1024, 1366]) {
    await fit(w, '.fraction-lab,.ratio-fact,.math-expression');
    if (w === 390) await shot('math-mobile');
  }
  await click('Decimals & reciprocals');
  await fit(375, '.ratio-fact,.math-expression');
  await click('Test yourself');
  assert.equal(await page.locator('.conversion-card').count(), 0);
  await page.getByLabel('Denominator family').selectOption('9');
  assert.equal(await facts.count(), 8);
  await facts.first().click();
  assert.match(await facts.first().getAttribute('aria-label'), /11.111111%/);
  await fit(1280, '.ratio-fact');
  await shot('fraction-recall');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(base + 'timer');
  await page.locator('.section-name .shiny-text').filter({ hasText: 'Focus Timer' }).waitFor();
  assert.equal(await title.evaluate((el) => getComputedStyle(el).backgroundImage), 'none');
  assert.deepEqual(errors, []);
  console.log(
    'PASS React Bits hover and reduced motion, conversion formulas, fraction practice, responsive layouts',
  );
} catch (e) {
  await page.screenshot({ path: 'refresh-check.png' });
  throw e;
} finally {
  await browser.close();
}
