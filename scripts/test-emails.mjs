// Render templates locally with dummy links. This test never sends email.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  const page = await browser.newPage();
  await page.route('**/*', route => route.request().url() === 'https://example.invalid/icons/icon-192.png'
    ? route.fulfill({ path: 'public/icons/icon-192.png' })
    : route.abort());
  for (const [template, type] of [['recovery', 'recovery'], ['confirmation', 'signup']]) {
    const source = await readFile('supabase/templates/' + template + '.html', 'utf8');
    const preview = source.replaceAll('{{ .SiteURL }}', 'https://example.invalid')
      .replaceAll('{{ .TokenHash }}', 'preview-only');
    await page.setContent(preview);
    const links = await page.getByRole('link').evaluateAll(nodes => nodes.map(n => n.href));
    assert.deepEqual(links, Array(2).fill('https://example.invalid/api/confirm/#' + type + '/preview-only'));
    assert.ok(await page.locator('img').evaluate(n => n.naturalWidth > 0));
    for (const width of [320, 640]) {
      await page.setViewportSize({width, height: 680});
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    }
    await page.screenshot({ path: 'docs/screenshots/email-' + template + '.png', fullPage: true });
    console.log('PASS', template, 'links, logo and responsive layout');
  }
} finally {
  await browser.close();
}
