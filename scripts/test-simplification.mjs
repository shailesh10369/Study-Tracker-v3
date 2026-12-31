import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const browser = await chromium.launch({ channel: 'chrome' });
const base = 'http://127.0.0.1:' + (process.argv[2] || 4185) + '/#/';
try {
  for (const width of [360, 1366]) {
    const page = await browser.newPage({
      viewport: { width, height: 810 },
      isMobile: width < 500,
      hasTouch: width < 500,
    });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.setDefaultTimeout(18000);
    const shot = async (name) => {
      await page.waitForTimeout(450);
      await page.screenshot({ path: join(tmpdir(), 'study-' + name + '-' + width + '.png') });
    };
    const button = (name) => page.getByRole('button', { name, exact: true });
    await page.clock.setFixedTime(new Date('2026-12-31T09:06:00Z'));
    await page.goto(base);
    await page.locator('.daily-row [data-live-break]').waitFor({ timeout: 45000 });
    await page
      .locator('.daily-row [data-live-break]')
      .evaluate((el) => el.scrollIntoView({ block: 'center' }));
    const rest = page.locator('.daily-row [data-live-break]');
    await rest.scrollIntoViewIfNeeded();
    assert.ok(await rest.evaluate((n) => getComputedStyle(n).backgroundImage.includes('gradient')));
    await rest.screenshot({ path: join(tmpdir(), 'study-break-' + width + '.png') });
    await page
      .getByRole('link', { name: /Start mock/ })
      .first()
      .click();
    const setup = page.locator('.smock-setup');
    await setup.waitFor();
    const start = setup.getByRole('button', { name: 'Start mock', exact: true });
    await shot('setup');
    await start.click();
    const question = page.locator('.smock-expression');
    await question.waitFor();
    assert.equal(await page.locator('.smock-choices button').count(), 5);
    assert.equal(await page.locator('.smock-palette button').count(), 25);
    const expression = await question.innerText();
    await page.locator('.smock-choices button').first().click();
    await shot('mock');
    const palette = page.locator('.smock-palette button');
    assert.equal(await palette.first().getAttribute('data-status'), 'visited');
    assert.equal(await palette.nth(1).getAttribute('data-status'), 'new');
    await button('Full screen').click();
    await page.locator('dialog.smock-screen[open]').waitFor();
    await shot('immersive');
    if (width < 500) {
      await button('Question palette 0 / 25 saved').click();
      await palette.first().click();
      assert.equal(await page.locator('.smock-choices [aria-pressed=true]').count(), 1);
    }
    await button('Exit full screen').click();
    await button('Mark for review & next').click();
    assert.equal(await palette.first().getAttribute('data-status'), 'both');
    await page.getByText('Question 2 of 25').waitFor();
    await page.clock.setFixedTime(new Date('2026-12-31T09:07:00Z'));
    await page.reload();
    await page.getByText('14:00', { exact: true }).waitFor();
    await button('Previous').click();
    assert.equal(await question.innerText(), expression);
    await button('Clear answer').click();
    await page.locator('.smock-choices button').nth(1).click();
    await button('Save & next').click();
    assert.equal(await palette.first().getAttribute('data-status'), 'saved');
    await button('Mark for review & next').click();
    assert.equal(await palette.nth(1).getAttribute('data-status'), 'review');
    await button('Finish mock').click();
    await button('Keep working').click();
    await button('Finish mock').click();
    await button('Submit mock').click();
    await page.getByText('Mock results').waitFor();
    assert.match(await page.locator('.smock-score').innerText(), /24/);
    await page.waitForTimeout(900);
    for (const el of await page.locator('.math-panel:visible,.smock-score').all())
      assert.equal(await el.evaluate((n) => getComputedStyle(n).opacity), '1');
    await shot('review');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await button('New set').click();
    await setup.getByRole('button', { name: 'Mixed', exact: true }).click();
    await setup.getByRole('button', { name: '20', exact: true }).click();
    await setup.getByLabel('Approximation questions').fill('26');
    assert.ok(await start.isDisabled());
    await setup.getByLabel('Approximation questions').fill('3');
    await setup.getByLabel('Number series questions').fill('7');
    await setup.getByRole('button', { name: 'Hard', exact: true }).click();
    const duration = setup.getByLabel('Custom minutes');
    await duration.fill('0');
    assert.ok(await start.isDisabled());
    await duration.fill('7');
    await shot('mix');
    await start.click();
    await page.getByText('7:00', { exact: true }).waitFor();
    assert.equal(await page.locator('.smock-palette button').count(), 20);
    await page.reload();
    await page.getByText('7:00', { exact: true }).waitFor();
    assert.notEqual(await question.innerText(), expression);
    await page.clock.setFixedTime(new Date('2026-12-31T09:23:00Z'));
    await page.getByText('Mock results').waitFor();
    assert.match(await page.locator('.smock-allocation').innerText(), /0\/10 correct/);
    await button('New set').click();
    await setup.getByRole('button', { name: 'Simplification', exact: true }).click();
    await setup.getByRole('button', { name: '10', exact: true }).click();
    await setup.getByRole('button', { name: '5m', exact: true }).click();
    await start.click();
    await page.getByText('5:00', { exact: true }).waitFor();
    assert.equal(await page.locator('.smock-palette button').count(), 10);
    await button('Finish mock').click();
    await button('Submit mock').click();
    await page.getByText('Mock results').waitFor();
    await page.goto(base + 'subjects/maths-calculation');
    await page.locator('.math-tabs button[aria-pressed=true]').filter({ hasText: 'Tables' }).waitFor();
    await page.locator('.math-tabs').getByText('Simplification', { exact: true }).click();
    await page.getByText('Mock results').waitFor();
    for (const name of ['Approximation', 'Number series']) {
      await page.waitForTimeout(800);
      await button('New set').click();
      await setup.getByRole('button', { name, exact: true }).click();
      await start.click();
      await page.locator('.smock-expression').waitFor();
      assert.ok((await page.locator('.smock-question .smock-caption').first().innerText()).includes(name));
      await page.locator('.smock-choices button').first().click();
      await button('Finish mock').click();
      await button('Submit mock').click();
      await page.locator('.smock-solution').waitFor();
      assert.equal(await page.locator('.smock-solution li').count(), 2);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
      await shot(name.split(' ')[0]);
    }
    await page.locator('.math-tabs').getByText('History').click();
    await page
      .getByText(/Quant mock · /)
      .first()
      .waitFor();
    assert.deepEqual(errors, []);
    console.log(
      width,
      'break, task launch, answers, review, resume, scoring, timer expiry, maths and history OK',
    );
    await page.close();
  }
} finally {
  await browser.close();
}
