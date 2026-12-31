// Local browser profile only. Compare idle rendering work on a touch viewport.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  const page = await browser.newPage({
    viewport: { width: 375, height: 812 },
    hasTouch: true,
    isMobile: true,
    deviceScaleFactor: 2,
  });
  const base = 'http://127.0.0.1:' + (process.argv[2] || 4185) + '/#/';
  const session = await page.context().newCDPSession(page);
  await session.send('Performance.enable');
  await session.send('Network.enable');
  let bytes = 0;
  session.on('Network.loadingFinished', (e) => (bytes += e.encodedDataLength));
  await page.addInitScript(() => {
    window.layoutShift = 0;
    new PerformanceObserver((l) => {
      for (const e of l.getEntries()) if (!e.hadRecentInput) window.layoutShift += e.value;
    }).observe({ type: 'layout-shift', buffered: true });
    new PerformanceObserver((l) => {
      window.lcp = l.getEntries().at(-1)?.startTime;
    }).observe({ type: 'largest-contentful-paint', buffered: true });
  });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const metrics = async () =>
    Object.fromEntries(
      (await session.send('Performance.getMetrics')).metrics.map(({ name, value }) => [name, value]),
    );
  const probe = async (name) => {
    await page.waitForTimeout(1400);
    const first = await metrics();
    const results = await page.evaluate(async () => {
      const start = performance.now();
      let frames = 0;
      await new Promise((resolve) => {
        function frame(t) {
          frames++;
          if (t < start + 1800) requestAnimationFrame(frame);
          else resolve();
        }
        requestAnimationFrame(frame);
      });
      return {
        canvas: document.querySelectorAll('canvas').length,
        infinite: document
          .getAnimations()
          .filter((a) => a.playState === 'running' && a.effect?.getTiming().iterations === Infinity).length,
        frames,
      };
    });
    const last = await metrics();
    // Keep a limited budget for visible button borders and the timer spiral only.
    const budget = name === 'Dashboard' ? 2 : name === 'timer' ? 1 : 0;
    assert.ok(results.canvas <= budget, name + ' canvas count ' + results.canvas);
    if (name === 'Dashboard') assert.ok((await page.locator('.summit-actions canvas').count()) > 0);
    if (name === 'timer') assert.equal(await page.locator('.timer-spiral canvas').count(), 1);
    assert.equal(await page.locator('.mobile-sky canvas,.racing-track canvas').count(), 0);
    console.log(
      name,
      results,
      'main thread ms/s',
      Math.round((1000 * (last.TaskDuration - first.TaskDuration)) / (last.Timestamp - first.Timestamp)),
      'layouts',
      last.LayoutCount - first.LayoutCount,
      'network KB',
      Math.round(bytes / 1024),
    );
    bytes = 0;
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  };
  await page.goto(base, { timeout: 90000 });
  await page.locator('.task-hit').first().waitFor({ timeout: 65000 });
  const close = page.getByRole('button', { name: 'Dismiss', exact: true }).first();
  if (await close.isVisible()) await close.click();
  await probe('Dashboard');
  console.log(
    'Local document',
    await page.evaluate(() => [window.lcp, window.layoutShift]),
    'accessible controls',
    (await page.getByRole('main').ariaSnapshot()).split('\n').filter((l) => l.includes('button')).length,
  );
  const list = page.locator('.daily-list [role=list]');
  await list.evaluate((el) =>
    el.closest('.timeline').scrollIntoView({ block: 'center', behavior: 'instant' }),
  );
  await page.waitForTimeout(600);
  await page.screenshot({ path: join(tmpdir(), 'study-budget-tasks.png') });
  const row = list.locator('.task-face').first();
  const positions = await row
    .locator('.task-tools button')
    .evaluateAll((buttons) => buttons.map((b) => b.getBoundingClientRect().y));
  assert.ok(positions.length >= 2 && Math.max(...positions) - Math.min(...positions) < 1);
  const rowHeight = (await row.boundingBox()).height;
  assert.ok(rowHeight < 110);
  console.log('Task row height', rowHeight);
  const rect = await list.boundingBox();
  let paints = 0,
    js = 0;
  session.on('Tracing.dataCollected', ({ value }) => {
    for (const e of value) {
      if (e.name === 'Paint') paints++;
      if (e.name === 'FunctionCall') js++;
    }
  });
  await session.send('Tracing.start', { categories: 'devtools.timeline', transferMode: 'ReportEvents' });
  await page.evaluate(() => {
    window.scrollFrames = [];
    const sample = (t) => {
      window.scrollFrames.push(t);
      window.scrollProbe = requestAnimationFrame(sample);
    };
    window.scrollProbe = requestAnimationFrame(sample);
  });
  const x = Math.floor(rect.x + rect.width / 2),
    y = Math.floor(rect.y + rect.height * 0.74);
  for (let i = 0; i < 2; i++) {
    for (let j = 0; j < 18; j++) {
      await session.send('Input.dispatchTouchEvent', {
        type: j ? 'touchMove' : 'touchStart',
        touchPoints: [{ x, y: y - j * 12 }],
      });
      await page.waitForTimeout(16);
    }
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForTimeout(240);
  }
  const callbackRate = await page.evaluate(() => {
    cancelAnimationFrame(window.scrollProbe);
    const frames = window.scrollFrames;
    return Math.round((1000 * (frames.length - 1)) / (frames.at(-1) - frames[0]));
  });
  await page.waitForTimeout(450);
  const finished = new Promise((r) => session.once('Tracing.tracingComplete', r));
  await session.send('Tracing.end');
  await finished;
  assert.ok(await list.evaluate((el) => el.scrollTop > 0));
  console.log('Scroll trace', {
    callbackRate,
    paints,
    js,
    scroll: await list.evaluate((el) => el.scrollTop),
  });
  for (const [path, selector] of [
    ['timer', '.focus-stage'],
    ['study-plan', 'ol.task-scroll'],
    ['mocks', 'main h1'],
    ['progress', '.report-fill'],
    ['subjects/maths-calculation', '.math-lab'],
    ['games', '.games-intro'],
  ]) {
    await page.goto(base + path);
    await page.locator(selector).first().waitFor({ state: 'attached', timeout: 30000 });
    await probe(path);
    if (path === 'timer') await page.screenshot({ path: join(tmpdir(), 'study-budget-timer.png') });
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
