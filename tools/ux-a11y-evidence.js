// Evidence for BUG-12 (booking form errors) and BUG-13 (accessibility scan). Run: node tools/ux-a11y-evidence.js
const { chromium } = require('../automation/node_modules/@playwright/test');
const fs = require('fs');
(async () => {
  const browser = await chromium.launch({ channel: 'msedge' });
  const page = await browser.newPage({ viewport: { width: 1366, height: 900 } });
  const ua = await page.evaluate(() => navigator.userAgent);
  const at = () => new Date(Date.now() + 5.5 * 3600e3).toISOString().replace('T', ' ').slice(0, 19) + ' IST';
  // BUG-12: submit the empty booking form
  await page.goto('https://automationintesting.online/reservation/1?checkin=2029-05-01&checkout=2029-05-03', { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Reserve Now' }).click();
  const [resp] = await Promise.all([
    page.waitForResponse((r) => r.url().endsWith('/ui-api/booking') && r.request().method() === 'POST'),
    page.getByRole('button', { name: 'Reserve Now' }).click(),
  ]);
  const alert = page.getByRole('alert').filter({ hasText: 'blank' });
  await alert.scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'evidence/web/WEB-08-BUG-12-booking-errors-without-field-names.png' });
  fs.writeFileSync('evidence/web/WEB-08-BUG-12-booking-errors.txt', [
    '# BUG-12 Booking form: empty submit', `Time: ${at()}`, `Browser: ${ua}`, '',
    'POST /ui-api/booking request body:', resp.request().postData(), '',
    `Response: HTTP ${resp.status()}`, await resp.text(), '',
    'Text shown on the page:', await alert.innerText(), ''].join('\n'));
  // BUG-13: accessibility scan of the home page
  await page.goto('https://automationintesting.online/', { waitUntil: 'networkidle' });
  const scan = await page.evaluate(() => {
    const cards = [...document.querySelectorAll('.room-card')].map((c) => `card "${c.querySelector('.card-title').innerText}" -> image alt "${c.querySelector('img').alt}"`);
    const unlabeled = [...document.querySelectorAll('input,textarea,select')].filter((e) => !(e.labels && e.labels.length) && !e.getAttribute('aria-label') && !e.getAttribute('aria-labelledby'))
      .map((e) => `${e.tagName.toLowerCase()}${e.id ? '#' + e.id : ''} (visible label nearby, not linked: "${(() => { let a = e.parentElement; for (let i = 0; i < 4 && a; i++, a = a.parentElement) { const l = a.querySelector('label'); if (l) return l.innerText; } return 'none'; })()}")`);
    const noName = [...document.querySelectorAll('button,a')].filter((b) => !(b.innerText || '').trim() && !b.getAttribute('aria-label') && !b.title)
      .map((b) => `${b.tagName.toLowerCase()} class="${b.className}" (icon ${b.querySelector('i,span')?.className || 'none'})`);
    const headings = [...document.querySelectorAll('h1,h2,h3,h4,h5,h6')].map((h) => `${h.tagName} ${h.innerText.slice(0, 40)}`);
    return { title: document.title, lang: document.documentElement.lang, cards, unlabeled, noName, headings };
  });
  fs.writeFileSync('evidence/web/WEB-09-BUG-13-accessibility-scan.txt', [
    '# BUG-13 Accessibility scan of https://automationintesting.online/ (DOM checks, WCAG 2.2 level A)', `Time: ${at()}`, `Browser: ${ua}`, '',
    `Page title: ${scan.title} | lang: ${scan.lang}`, '', 'Room card images (WCAG 1.1.1 text alternatives):', ...scan.cards, '',
    'Form fields with no programmatic label (WCAG 1.3.1 / 4.1.2):', ...scan.unlabeled, '',
    'Links/buttons with no accessible name (WCAG 2.4.4 / 4.1.2):', ...scan.noName, '',
    'Heading order (WCAG 1.3.1; H1 jumps to H3):', ...scan.headings, ''].join('\n'));
  await page.locator('#rooms').scrollIntoViewIfNeeded().catch(() => {});
  await browser.close();
  console.log(fs.readFileSync('evidence/web/WEB-08-BUG-12-booking-errors.txt', 'utf8'));
  console.log(fs.readFileSync('evidence/web/WEB-09-BUG-13-accessibility-scan.txt', 'utf8'));
})();
