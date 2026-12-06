// Steps of the admin UI session (see tools/admin-ui.js). Each step logs what it saw.
module.exports = {
  async map({ page, shot, log }) {
    for (const p of ['/admin/rooms', '/admin/report', '/admin/message', '/admin/branding']) {
      await page.goto(p, { waitUntil: 'networkidle' });
      const name = `S2B-map${p.replace(/\//g, '-')}.png`;
      await shot(name, true);
      log.push('', `## ${p} -> landed on ${new URL(page.url()).pathname}  (screenshot ${name})`);
      log.push((await page.locator('body').innerText()).replace(/\n+/g, ' | ').slice(0, 900));
      const ctrls = await page.evaluate(() => [...document.querySelectorAll('input,select,textarea,button,a[href]')].slice(0, 60)
        .map((e) => `${e.tagName.toLowerCase()}${e.id ? '#' + e.id : ''}${e.name ? '[name=' + e.name + ']' : ''}${e.type ? '(' + e.type + ')' : ''} "${(e.innerText || e.value || e.placeholder || e.getAttribute('aria-label') || '').trim().slice(0, 30)}"`).join(' ; '));
      log.push('controls: ' + ctrls);
    }
  },
};

const num = 'U' + String(Date.now()).slice(-4);
async function fillRoom(page, { name = '', type = 'Family', accessible = 'true', price = '', features = [] }) {
  await page.locator('#roomName').fill(name);
  await page.locator('#type').selectOption(type);
  await page.locator('#accessible').selectOption(accessible);
  await page.locator('#roomPrice').fill(price);
  for (const f of features) await page.locator(`#${f}Checkbox`).check();
}
async function rowsText(page) { return (await page.locator('[data-testid=roomlisting]').allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').trim()); }

module.exports.rooms = async ({ page, shot, log }) => {
  await page.goto('/admin/rooms', { waitUntil: 'networkidle' });
  log.push('first room row html: ' + (await page.locator('[data-testid=roomlisting]').first().evaluate((e) => e.outerHTML.slice(0, 500)).catch(() => 'no [data-testid=roomlisting]')));
  // a) empty form
  await page.locator('#createRoom').click(); await page.waitForTimeout(1500);
  log.push('', 'a) Create with empty number and price -> page shows: ' + ((await page.locator('.alert').allInnerTexts()).join(' / ') || '(no alert)'));
  await shot('S2B-rooms-a-empty-create.png');
  // b) text price
  await page.reload({ waitUntil: 'networkidle' });
  await fillRoom(page, { name: num + 'X', price: 'abc' });
  await page.locator('#createRoom').click(); await page.waitForTimeout(1500);
  log.push('b) Price "abc" -> page shows: ' + ((await page.locator('.alert').allInnerTexts()).join(' / ') || '(no alert)'));
  await shot('S2B-rooms-b-text-price.png');
  // c) valid room
  await page.reload({ waitUntil: 'networkidle' });
  await fillRoom(page, { name: num, price: '120', features: ['wifi', 'tv'] });
  await page.locator('#createRoom').click(); await page.waitForTimeout(2000);
  log.push('c) Valid room ' + num + ' -> rows now: ' + (await rowsText(page)).join(' || '));
  await shot('S2B-rooms-c-created.png', true);
  // d) duplicate number in the UI
  await fillRoom(page, { name: num, type: 'Single', accessible: 'false', price: '90' });
  await page.locator('#createRoom').click(); await page.waitForTimeout(2000);
  const dup = (await rowsText(page)).filter((t) => t.startsWith(num + ' '));
  log.push(`d) Same number ${num} again -> alert: ${(await page.locator('.alert').allInnerTexts()).join(' / ') || '(none)'}; rows with that number: ${dup.length} -> ${dup.join(' || ')}`);
  await shot('S2B-rooms-d-duplicate-number.png', true);
  // e) does the new room reach the public home page?
  await page.goto('/', { waitUntil: 'networkidle' });
  const cards = await page.locator('.room-card .card-title').allInnerTexts();
  const api = await (await page.request.get('/ui-api/room')).json();
  log.push(`e) Public home: ${cards.length} cards (${cards.join(', ')}); /ui-api/room has ${api.rooms.length} rooms incl. ${api.rooms.filter((r) => r.roomName === num).length} named ${num}`);
  await shot('S2B-rooms-e-public-home.png');
  // f) open room detail, edit price
  await page.goto('/admin/rooms', { waitUntil: 'networkidle' });
  await page.locator('[data-testid=roomlisting]', { hasText: num }).first().locator('p, div').first().click();
  await page.waitForLoadState('networkidle'); await page.waitForTimeout(1000);
  log.push('f) Room detail page ' + new URL(page.url()).pathname + ': ' + (await page.locator('body').innerText()).replace(/\n+/g, ' | ').slice(0, 500));
  await shot('S2B-rooms-f-detail.png', true);
  const edit = page.getByRole('button', { name: /edit/i });
  if (await edit.count()) {
    await edit.first().click(); await page.waitForTimeout(800);
    const price = page.locator('#roomPrice');
    await price.fill('95');
    await page.getByRole('button', { name: /update/i }).click(); await page.waitForTimeout(1500);
    log.push('f) After Edit price 95 + Update: ' + (await page.locator('body').innerText()).replace(/\n+/g, ' | ').slice(0, 400));
    await shot('S2B-rooms-f-after-edit.png', true);
  }
  // g) delete own rooms through the UI delete icon, check for a confirmation step
  await page.goto('/admin/rooms', { waitUntil: 'networkidle' });
  let dialogSeen = false; page.on('dialog', async (d) => { dialogSeen = true; log.push('dialog: ' + d.message()); await d.dismiss(); });
  for (let i = 0; i < 3; i++) {
    const row = page.locator('[data-testid=roomlisting]', { hasText: num }).first();
    if (!(await row.count())) break;
    const del = row.locator('.roomDelete, .fa-remove, [class*=delete], [class*=remove]').first();
    log.push('g) delete control: ' + (await del.evaluate((e) => e.outerHTML.slice(0, 160)).catch(() => 'not found')));
    await del.click(); await page.waitForTimeout(1500);
  }
  log.push(`g) Delete clicked: confirmation dialog shown? ${dialogSeen}; rows left with ${num}: ${(await rowsText(page)).filter((t) => t.startsWith(num)).length}`);
  await shot('S2B-rooms-g-after-delete.png', true);
};
