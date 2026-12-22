// Contract check. Use a separate local server, reserved test domain and intercepted requests only.
import { chromium } from 'playwright';
import { createServer } from 'vite';
import assert from 'node:assert/strict';
process.env.VITE_SUPABASE_URL = 'https://bankprep.invalid';
process.env.VITE_SUPABASE_PUBLISHABLE_KEY = 'testing-only';
process.env.VITE_BASE_PATH = '/';
const server = await createServer({
  envFile: false,
  server: { host: '127.0.0.1', port: 3984, strictPort: true },
  cacheDir: 'node_modules/.vite-test',
});
await server.listen();
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const context = await browser.newContext({ viewport: { width: 1366, height: 850 } });
const page = await context.newPage();
page.setDefaultTimeout(13000);
page.on('pageerror', (err) => console.log('Page error:', err.message));
let signins = 0,
  applied = 0,
  saves = 0;
const user_id = '10101010-1010-4010-8010-101010101010';
const user = {
  id: user_id,
  email: 'local@example.invalid',
  aud: 'authenticated',
  role: 'authenticated',
  app_metadata: {},
  user_metadata: {},
};
const date = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Kolkata' }).format(new Date());
const task = {
  user_id,
  id: '11111111-2222-4444-aaaa-111111111111',
  activity_name: 'Local practice',
  status: 'not_started',
  scheduled_date: date,
  scheduled_start: '13:00',
  scheduled_end: '13:30',
  actual_minutes: 0,
  planned_minutes: 30,
  completion_percentage: 0,
  attempted_questions: 0,
  version: 1,
  is_break: false,
};
const records = [];
const requests = [];
await page.routeWebSocket('wss://bankprep.invalid/**', () => {});
await page.route('https://bankprep.invalid/**', async (route) => {
  const url = new URL(route.request().url());
  const method = route.request().method();
  const api = url.pathname.split('/').at(-1);
  const send = (json, status = 200) => route.fulfill({ status, json });
  if (method === 'OPTIONS') return route.fulfill({ status: 204 });
  requests.push(api);
  switch (api) {
    case 'recover':
      assert.equal(route.request().postDataJSON().email, user.email);
      assert.equal(url.searchParams.get('redirect_to'), 'http://127.0.0.1:3984/#/reset-password');
      return send({});
    case 'signup':
      return send({ ...user, identities: [] });
    case 'delete-account': {
      const body = route.request().postDataJSON();
      assert.deepEqual(Object.keys(body).sort(), ['confirmation','email','password']);
      assert.equal(body.confirmation, 'DELETE');
      assert.equal(body.email, user.email);
      return body.password === 'fixture-only' ? send({code:'deleted'}) : send({code:'password'}, 403);
    }
    case 'resend':
      assert.equal(route.request().postDataJSON().type, 'signup');
      return send({});
    case 'verify':
    case 'token': {
      if (api === 'verify') {
        const { type, token_hash } = route.request().postDataJSON();
        assert.ok(['signup', 'recovery'].includes(type));
        if (token_hash === 'x'.repeat(64)) return send({code:'otp_expired', message:'Link expired'}, 403);
        assert.equal(token_hash, 'a'.repeat(64));
      }
      if (api === 'token') signins++;
      if (signins === 1)
        return send({ error: 'invalid_grant', error_description: 'Invalid login credentials' }, 400);
      const token =
        [
          { alg: 'HS256', typ: 'JWT' },
          { sub: user_id, exp: Math.floor(Date.now() / 1000) + 3600 },
        ]
          .map((t) => Buffer.from(JSON.stringify(t)).toString('base64url'))
          .join('.') + '.dGVzdA';
      return send({
        user,
        access_token: token,
        refresh_token: 'mock-only',
        expires_in: 3600,
        token_type: 'bearer',
      });
    }
    case 'logout':
      return route.fulfill({ status: 204 });
    case 'user':
      return send(user);
    case 'initialize_user':
      return send(true);
    case 'profiles':
      return send({ id: user_id, display_name: 'Test learner' });
    case 'user_settings':
      return send({ user_id, theme: 'dark', notifications_enabled: false });
    case 'daily_plans':
      return send({ user_id, plan_date: date, id: 'test-day', is_rest_day: false });
    case 'tasks':
      return send([task]);
    case 'timer_state':
      return send({ user_id, status: 'idle' });
    case 'get_study_streak':
      return send({ current: 0, longest: 0 });
    case 'ensure_daily_plan':
      return send('test-day');
    case 'study_records':
      return send(records);
    case 'sync_study_record': {
      const p = route.request().postDataJSON();
      const row = {
        id: crypto.randomUUID(),
        user_id,
        kind: p.p_kind,
        record_key: p.p_key,
        payload: p.p_payload,
        operation_id: p.p_operation,
        version: 1,
      };
      records.push(row);
      saves++;
      return send(row);
    }
    case 'apply_task_update': {
      const p = route.request().postDataJSON();
      assert.equal(p.p_task_id, task.id);
      assert.ok(p.p_operation_id);
      applied++;
      Object.assign(task, p.p_patch, { version: 2, completion_percentage: 100 });
      return send(task);
    }
    default:
      return send([]);
  }
});
const click = (name) => page.getByRole('button', { name, exact: true }).first().click();
try {
  await page.goto('http://127.0.0.1:3984/');
  await page.locator('#email').waitFor();
  await page.evaluate((id) => {
    localStorage.setItem('bp.formulas.' + id, JSON.stringify(['Percentage change']));
    localStorage.setItem(
      'bp.rounds.' + id,
      JSON.stringify([
        {
          at: 123000,
          mode: 'Tables',
          seconds: 60,
          right: 2,
          wrong: 0,
          skipped: 0,
          elapsed: 60,
          streak: 2,
          missed: [],
        },
      ]),
    );
  }, user_id);
  if (process.env.UPDATE_SCREENSHOTS) await page.screenshot({ path: 'docs/screenshots/login.png' });
  await page.goto('http://127.0.0.1:3984/#/reset-password');
  await page.getByText('This reset link cannot be used').waitFor();
  if (process.env.UPDATE_SCREENSHOTS) await page.screenshot({ path: 'docs/screenshots/reset-password-invalid.png' });
  await page.goto('http://127.0.0.1:3984/#/login');
  await page.locator('#email').waitFor();
  await click('Sign in');
  assert.equal(signins, 0);
  await page.locator('#email').fill(user.email);
  await page.locator('input[type=password]').fill('local-test-only');
  await Promise.all([page.waitForResponse((r) => r.url().includes('/token')), click('Sign in')]);
  await click('Sign in');
  await page
    .getByText(/Good .+, Test/)
    .first()
    .waitFor();
  // Dev mode has no service worker. Preload the lazy route before disabling HTTP.
  await click('Settings');
  await page.getByRole('tab', { name: 'Account' }).click();
  await click('Send reset link');
  await page.getByRole('button', { name: 'Link sent' }).waitFor();
  assert.equal(requests.filter(r=>r==='recover').length, 1);
  await page.keyboard.press('Escape');
  await context.setOffline(true);
  await page.getByRole('button', { name: /Change status for Local practice/ }).click();
  await click('Completed');
  await page.getByRole('button', { name: /Current status: Completed/ }).waitFor();
  assert.equal(applied, 0);
  await click('Settings');
  await page.getByRole('tab', { name: 'Study & alerts' }).click();
  await page.getByLabel('Calculations per day').fill('55');
  await click('Save study preferences');
  await page.waitForTimeout(850);
  assert.equal(saves, 0);
  await page.keyboard.press('Escape');
  await context.setOffline(false);
  await page.waitForTimeout(2200);
  assert.equal(applied, 1);
  assert.equal(saves, 1);
  assert.equal(records[0].payload.target, 55);
  assert.equal(task.status, 'completed');
  await page.reload();
  await page
    .getByRole('button', { name: /Current status: Completed/ })
    .first()
    .waitFor();
  await click('Settings');
  await page.getByRole('tab', { name: 'Backup & data' }).click();
  assert.equal(saves, 1);
  page.on('dialog', (d) => d.accept());
  await click('Import local practice');
  await page.waitForTimeout(1500);
  assert.equal(saves, 3);
  assert.equal(records.filter((r) => r.kind === 'round').length, 1);
  assert.deepEqual(records.find((r) => r.kind === 'stars').payload.value, ['Percentage change']);
  await click('Import local practice');
  await page.waitForTimeout(1100);
  assert.equal(saves, 3);
  assert.equal(
    await page.evaluate((id) => localStorage.getItem('bp.formulas.' + id), user_id),
    '["Percentage change"]',
  );
  await page.getByRole('tab', { name: 'Account' }).click();
  await click('Sign out');
  await page.locator('#email').waitFor();
  assert.equal(applied, 1);
  assert.equal(saves, 3);
  await click('Create an account');
  await page.locator('#email').fill(user.email);
  for (const password of await page.locator('input[type=password]').all()) await password.fill('local-test-only');
  await click('Create account');
  await click('Resend confirmation');
  await page.getByText(/If confirmation is pending/).waitFor();
  const callback = 'http://127.0.0.1:3984/api/confirm/#';
  await page.goto(callback + 'recovery/' + 'x'.repeat(64));
  await page.getByText(/This link is invalid/).waitFor();
  assert.ok(!page.url().includes('x'.repeat(64)));
  await page.goto(callback + 'signup/' + 'a'.repeat(64));
  await page.getByText(/Good .+, Test/).first().waitFor();
  assert.ok(page.url().endsWith('/#/'));
  await page.goto(callback + 'recovery/' + 'a'.repeat(64));
  await click('Continue with email link');
  await page.getByText(/Reset link accepted/).waitFor();
  assert.ok(page.url().endsWith('/#/reset-password'));
  assert.equal(requests.filter(r => r === 'verify').length, 3);
  const jwt = [{alg:'HS256',typ:'JWT'}, {sub:user_id,exp:Math.floor(Date.now()/1000)+3600}]
    .map(v=>Buffer.from(JSON.stringify(v)).toString('base64url')).join('.') + '.dGVzdA';
  await page.goto(callback + 'type=recovery&access_token=' + jwt + '&refresh_token=mock-only');
  await click('Continue with email link');
  await page.getByText(/Reset link accepted/).waitFor();
  assert.ok(page.url().endsWith('/#/reset-password'));
  await page.goto('http://127.0.0.1:3984/#/');
  await click('Settings');
  await click('Delete account');
  const finalDelete = page.getByRole('button', {name:'Delete permanently'});
  assert.equal(await finalDelete.isEnabled(), false);
  await page.getByLabel('Current password').fill('incorrect');
  await page.getByLabel('Type DELETE to confirm').fill('delete');
  assert.equal(await finalDelete.isEnabled(), false);
  await click('Cancel');
  assert.ok(!requests.includes('delete-account'));
  await click('Delete account');
  assert.equal(await page.getByLabel('Current password').inputValue(), '');
  await page.getByLabel('Current password').fill('incorrect');
  await page.getByLabel('Type DELETE to confirm').fill('DELETE');
  await finalDelete.click();
  await page.getByText(/Incorrect password/).waitFor();
  await page.evaluate(() => localStorage.setItem('bp.math.other-user', 'keep'));
  await page.getByLabel('Current password').fill('fixture-only');
  await finalDelete.click();
  await page.locator('#email').waitFor();
  await page.waitForFunction(id => !localStorage.getItem('bp.ready.' + id), user_id);
  assert.equal(await page.evaluate(() => localStorage.getItem('bp.math.other-user')), 'keep');
  assert.equal(requests.filter(r => r === 'delete-account').length, 2);
  console.log('PASS cancel, wrong password, explicit confirmation, logout and scoped cleanup using mock accounts');
  console.log('PASS resend, expired link, direct dashboard, existing session and password reset');
  console.log(
    'PASS legacy practice opt-in and repeat import, intercepted authentication, session restoration, offline task and settings writes, reconnect once, logout',
  );
} catch (e) {
  console.log(requests, (await page.locator('body').innerText()).slice(-1100));
  throw e;
} finally {
  await browser.close();
  await server.close();
}
