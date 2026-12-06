// Mobile-width screenshots of the public pages (UI layer / responsiveness evidence).
const { chromium, devices } = require('../automation/node_modules/@playwright/test');
(async () => {
  const browser = await chromium.launch({ channel: 'msedge' });
  const ctx = await browser.newContext({ ...devices['iPhone 13'] });
  const page = await ctx.newPage();
  await page.goto('https://automationintesting.online/', { waitUntil: 'networkidle' });
  await page.screenshot({ path: 'evidence/web/WEB-07-mobile-home-390px.png' });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  await page.getByRole('button', { name: /toggle navigation/i }).or(page.locator('.navbar-toggler')).first().click();
  await page.waitForTimeout(500);
  await page.screenshot({ path: 'evidence/web/WEB-07-mobile-menu-open.png' });
  await page.goto('https://automationintesting.online/reservation/1?checkin=2029-05-01&checkout=2029-05-03', { waitUntil: 'networkidle' });
  await page.screenshot({ path: 'evidence/web/WEB-07-mobile-reservation.png', fullPage: true });
  console.log('horizontal overflow on home (px):', overflow);
  await browser.close();
})();
