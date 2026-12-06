// Admin UI exploratory helper: opens a Playwright (Edge) browser signed in through the admin login API
// (credentials from .env), runs one step, saves screenshots + the API calls the page made.
// Usage: node tools/admin-ui.js <step>
const { chromium } = require('../automation/node_modules/@playwright/test');
const fs = require('fs'); const path = require('path');
const { loadEnv, istNow, redact } = require('./evidence-http');
loadEnv();
const S = process.env.SITE_BASE_URL || 'https://automationintesting.online';
const OUT = path.join(__dirname, '..', 'evidence', 'admin-ui');
const step = process.argv[2];
const steps = { ...require('./admin-ui-steps'), ...require('./admin-ui-steps-more') };

(async () => {
  const browser = await chromium.launch({ channel: 'msedge' });
  const context = await browser.newContext({ viewport: { width: 1366, height: 800 }, baseURL: S });
  const login = await context.request.post('/api/auth/login', { data: { username: process.env.SITE_ADMIN_USERNAME, password: process.env.SITE_ADMIN_PASSWORD } });
  if (!login.ok()) throw new Error('admin login failed ' + login.status());
  const page = await context.newPage();
  const calls = [];
  page.on('response', async (r) => {
    if (!/\/(ui-)?api\//.test(r.url())) return;
    let body = ''; try { body = (await r.text()).slice(0, 400); } catch {}
    calls.push(`${istNow()}  ${r.request().method()} ${r.url().replace(S, '')} -> ${r.status()}  ${r.request().postData() ? 'req=' + r.request().postData().slice(0, 300) + '  ' : ''}resp=${body}`);
  });
  const shot = async (name, full = false) => { await page.screenshot({ path: path.join(OUT, name), fullPage: full }); return name; };
  const log = [`# Admin UI step "${step}"  started ${istNow()}  (Playwright ${require('../automation/node_modules/@playwright/test/package.json').version}, Microsoft Edge headless, Windows 11)`];
  try {
    await steps[step]({ page, context, shot, log, S });
  } catch (e) {
    log.push('ERROR: ' + e.message.split('\n')[0]);
    await shot(`${step}-error.png`).catch(() => {});
  }
  log.push('', '--- API calls made by the page ---', ...calls);
  const text = redact(log.join('\n')) + '\n';
  fs.writeFileSync(path.join(OUT, `${step}.txt`), text);
  console.log(text.slice(0, 6000));
  await browser.close();
})();
