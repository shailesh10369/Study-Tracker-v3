import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const app = 'http://127.0.0.1:' + (process.argv[2] || 4173) + '/#/';
try {
  for (const width of [1366, 360]) {
    const page = await browser.newPage({
      viewport: { width, height: 812 },
      isMobile: width < 500,
      hasTouch: width < 500,
    });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.setDefaultTimeout(14000);
    const shot = async (name) => {
      await page.waitForTimeout(700);
      await page.screenshot({
        path: join(tmpdir(), 'study-' + width + '-' + name + '.png'),
      });
    };
    const scroll = async (target) => {
      const [overflow, height, full, items] = await target.evaluate((el) => [
        getComputedStyle(el).overflowY,
        el.clientHeight,
        el.scrollHeight,
        el.children.length,
      ]);
      const catalogue = await target.evaluate((el) => el.classList.contains('topic-scroll'));
      assert.equal(overflow, catalogue ? 'auto' : 'visible');
      if (catalogue && items > 0) assert.ok(full > height);
      else assert.ok(full <= height + 2);
      assert.equal(await target.locator('select[aria-label^="Choose topic for"]').count(), 0);
    };
    const first = page.locator('.task-face').first();
    const checkbox = first.getByRole('checkbox');
    const dialog = page.getByRole('dialog', { name: 'Update status' });
    const dismiss = page.getByRole('button', { name: 'Dismiss', exact: true }).first();
    await page.goto(app, { timeout: 60000 });
    await first.waitFor({ timeout: 60000 });
    if (await dismiss.isVisible()) await dismiss.click();
    if (width < 500) {
      await first.getByRole('button', { name: /Edit activity/ }).tap();
      const editPanel = page.locator('[role=dialog]').last();
      await editPanel.waitFor();
      const noKeyboard = async () => {
        await page.waitForTimeout(350);
        assert.equal(
          await page.evaluate(() => document.activeElement.matches('textarea,input,[contenteditable=true]')),
          false,
        );
      };
      await noKeyboard();
      await editPanel.getByRole('button', { name: 'Open time picker' }).first().tap();
      await page.locator('.time-editor').first().waitFor();
      await noKeyboard();
      await page.keyboard.press('Escape');
      await page.waitForTimeout(320);
      await page.keyboard.press('Escape');
      await editPanel.waitFor({ state: 'detached' });
    }
    await checkbox.click();
    await first.locator('[aria-checked=true]').waitFor();
    assert.equal(await dialog.isVisible(), false);
    await first.locator('.task-hit').click();
    await dialog.waitFor();
    await dialog.getByRole('button', { name: 'Not started', exact: true }).click();
    await dialog.waitFor({ state: 'hidden' });
    await first.locator('[aria-checked=false]').waitFor();
    console.log('Checkbox and row status OK', width);
    const day = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Kolkata' })).getDay();
    const maths = [
      '',
      'Percentage',
      'Ratio and Proportion',
      'Average',
      'Profit and Loss',
      'Simple Interest + Compound Interest',
      '',
    ][day];
    if (maths) {
      const breaks = page.locator('.daily-row:has([data-rest])');
      assert.equal(await breaks.count(), 4);
      assert.equal(await breaks.locator('button,input,select,a').count(), 0);
      await page.getByRole('checkbox', { name: 'Walk' }).waitFor();
      const weekly = page.getByText('Weekly focus · ' + maths);
      await weekly.first().waitFor();
      assert.equal(await weekly.count(), 2);
      assert.equal(await page.locator('.daily-row select').count(), 0);
      const editor = page.getByRole('dialog', { name: 'Edit activity' });
      const choose = editor.getByLabel('Today’s topic');
      const openActivity = async (name) => {
        const edit = page
          .getByRole('button', {
            name: new RegExp('Edit activity ' + name, 'i'),
          })
          .first();
        await edit.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
        await edit.click();
        await editor.waitFor();
        await page.waitForTimeout(325);
        assert.equal(
          await editor.evaluate((el) => el.querySelector('input') === document.activeElement),
          false,
        );
        assert.ok(await editor.evaluate((el) => el.scrollWidth <= el.clientWidth + 1));
      };
      const save = async () => {
        await editor.getByRole('button', { name: 'Save activity' }).click();
        await editor.waitFor({ state: 'hidden' });
      };
      await openActivity('Maths Concept Learning');
      assert.equal(await choose.locator('optgroup option').count(), 22);
      await choose.selectOption({ label: 'Average' });
      await shot('before-topic');
      await save();
      const today = page.getByText('Today’s topic · Average', { exact: true });
      await today.first().waitFor();
      assert.equal(await today.count(), 2);
      assert.equal(await weekly.count(), 0);
      await openActivity('English Learning');
      await choose.selectOption({ label: 'Grammar' });
      await save();
      await page.getByText('Today’s topic · Grammar').waitFor();
      await openActivity('General Awareness');
      await choose.selectOption('custom');
      await editor.getByLabel('New topic name').fill('Banking headlines');
      await editor.getByLabel('Activity name').fill('General Awareness revision');
      await save();
      await page.getByText('Today’s topic · Banking headlines').waitFor();
      await page.reload({ timeout: 60000 });
      const selected = page.getByText('Today’s topic · Grammar');
      await selected.waitFor({ timeout: 45000 });
      await page.getByText('Today’s topic · Banking headlines').waitFor();
      assert.equal(await today.count(), 2);
      await selected.evaluate((el) => el.scrollIntoView({ block: 'center' }));
      await shot('topic');
      await openActivity('Maths Concept Learning');
      await choose.selectOption('');
      await save();
      await weekly.first().waitFor();
      assert.equal(await weekly.count(), 2);
      console.log('Breaks, rotation and saved topic OK', width);
    }
    await first.getByRole('button', { name: /Open focus timer/ }).click();
    const timer = page.locator('#focus-timer');
    await timer.getByText('Start countdown', { exact: true }).first().waitFor();
    assert.ok(
      (await timer.innerText()).includes('20:00') || (await timer.locator('[aria-label*="20:00"]').count()),
    );
    await shot('countdown');
    await timer.getByRole('button', { name: 'Start countdown', exact: true }).first().click();
    await page.waitForFunction(
      () => !!document.querySelector('.daily-row .task-face')?.closest('[data-live-task=true]'),
    );
    assert.equal(await first.evaluate((el) => !!el.closest('[data-live-task=true]')), true);
    console.log('Running timer highlighted', width);
    await timer.getByRole('button', { name: 'Pause', exact: true }).first().click();
    await timer.getByRole('button', { name: 'Finish', exact: true }).first().click();
    await page.goto(app + 'timer');
    await page
      .locator('.task-scroll .task-face')
      .nth(1)
      .getByRole('button', { name: /Open focus timer/ })
      .click();
    const consoleBox = page.locator('.focus-stage');
    await consoleBox.locator('input[value="25"]').waitFor();
    await page
      .locator('.task-scroll .task-face')
      .first()
      .getByRole('button', { name: /Open focus timer/ })
      .click();
    await consoleBox.locator('input[value="20"]').waitFor();
    await scroll(page.locator('ol.task-scroll').first());
    console.log('Clock presets and session scroll OK', width);
    await page.goto(app + 'study-plan');
    await page.getByRole('tab', { name: 'Weekly', exact: true }).waitFor();
    await page.locator('ol.task-scroll .task-hit').first().waitFor();
    await shot('plan-day');
    await scroll(page.locator('ol.task-scroll').first());
    await page.getByRole('tab', { name: 'Subjects', exact: true }).click();
    const topics = page.locator('.topic-scroll').first();
    const firstSubject = page.getByRole('button', { name: /Quantitative Aptitude.*completed/ }).first();
    await firstSubject.waitFor();
    assert.equal(await topics.count(), 0);
    await firstSubject.click();
    await topics.waitFor();
    await topics.evaluate((el) => el.parentElement.parentElement.scrollIntoView({ block: 'center' }));
    await shot('subjects');
    await scroll(topics);
    if (width > 1000) {
      const second = await page
        .getByRole('button', { name: /Calculation.*completed/ })
        .first()
        .boundingBox();
      assert.ok(second.height < 140);
    }
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true);
    assert.deepEqual(errors, []);
    console.log('Study plan OK', width);
    await page.close();
  }
} finally {
  await browser.close();
}
