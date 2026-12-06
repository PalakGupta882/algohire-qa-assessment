// More admin UI steps: bookings on the room page, report calendar, messages, session/logout.
const { request } = require('../automation/node_modules/@playwright/test');

module.exports.bookings = async ({ page, shot, log }) => {
  // a guest booking made through the website endpoint, far in the future
  const b = await page.request.post('/ui-api/booking', { data: { roomid: 1, firstname: 'Testa', lastname: 'Probington', depositpaid: false, bookingdates: { checkin: '2029-06-10', checkout: '2029-06-12' }, email: 'testa.probington@example.com', phone: '01234567890' } });
  const booking = await b.json();
  log.push(`Guest booking via website endpoint: ${b.status()} ${JSON.stringify(booking)}`);
  await page.goto('/admin/room/1', { waitUntil: 'networkidle' });
  const row = page.locator('[data-testid=bookinglisting], .detail', { hasText: 'Probington' }).first();
  log.push('Admin room 1 page, my booking row: ' + ((await row.innerText().catch(() => 'row not found')).replace(/\s+/g, ' ')));
  log.push('row html: ' + (await row.evaluate((e) => e.outerHTML.slice(0, 700)).catch(() => '-')));
  await row.scrollIntoViewIfNeeded().catch(() => {});
  await shot('S2B-bookings-a-room-page-row.png');
  // edit the booking: checkout before checkin
  const editBtn = row.locator('.bookingEdit, [class*=edit]').first();
  if (await editBtn.count()) {
    await editBtn.click(); await page.waitForTimeout(800);
    const inputs = row.locator('input');
    log.push('edit inputs: ' + (await inputs.evaluateAll((els) => els.map((e) => `${e.name || e.id}=${e.value}`).join(' ; '))));
    log.push('edit row html: ' + (await row.evaluate((e) => e.outerHTML.slice(0, 900)).catch(() => '-')));
    const checkout = row.locator('input[name=checkout]').first();
    if (await checkout.count()) await checkout.fill('2029-06-08');
    const save = row.locator('.confirmBookingEdit, .fa-check, [class*=confirm]').first();
    if (await save.count()) await save.click();
    await page.waitForTimeout(1500);
    log.push('after saving checkout 2029-06-08 (before checkin 2029-06-10): alert=' + ((await page.locator('.alert').allInnerTexts()).join(' / ') || '(none)') + ' | row: ' + ((await row.innerText().catch(() => '-')).replace(/\s+/g, ' ')));
    await shot('S2B-bookings-b-edit-reversed-dates.png');
  } else {
    log.push('no edit control found in the booking row');
  }
  const stored = await (await page.request.get(`/api/booking/${booking.bookingid}`)).text();
  log.push('stored booking now: ' + stored);
  // report calendar
  await page.goto('/admin/report', { waitUntil: 'networkidle' });
  const more = page.getByRole('button', { name: /more/ }).first();
  if (await more.count()) {
    await more.click(); await page.waitForTimeout(800);
    log.push('"+N more" popup: ' + ((await page.locator('.rbc-overlay').innerText().catch(() => '(no popup)')).replace(/\n+/g, ' | ')));
  }
  await shot('S2B-bookings-c-report-more.png');
  await page.keyboard.press('Escape');
  const ev = page.locator('.rbc-event').first();
  if (await ev.count()) {
    await ev.click().catch(() => {}); await page.waitForTimeout(800);
    log.push('click on a calendar event -> ' + ((await page.locator('.modal, [role=dialog], .rbc-overlay').innerText().catch(() => '(nothing opens)')).replace(/\n+/g, ' | ').slice(0, 300)) + ' | url ' + new URL(page.url()).pathname);
  }
  await shot('S2B-bookings-d-report-event-click.png');
  const del = await page.request.delete(`/api/booking/${booking.bookingid}`);
  log.push(`cleanup: deleted my booking ${booking.bookingid} -> ${del.status()}`);
};

module.exports.bookings2 = async ({ page, shot, log }) => {
  // own room so price changes do not affect others
  const name = 'P' + String(Date.now()).slice(-4);
  const c = await page.request.post('/api/room', { data: { roomName: name, type: 'Double', accessible: false, description: 'Made-up room for the admin booking check', image: '/images/room2.jpg', roomPrice: 100, features: ['WiFi'] } });
  const room = await c.json();
  log.push(`created room ${name} (£100) -> ${c.status()} id ${room.roomid}`);
  const b = await page.request.post('/ui-api/booking', { data: { roomid: room.roomid, firstname: 'Testa', lastname: 'Probington', depositpaid: false, bookingdates: { checkin: '2029-06-10', checkout: '2029-06-12' }, email: 'testa.probington@example.com', phone: '01234567890' } });
  const booking = await b.json();
  log.push(`guest booking 2 nights via website endpoint -> ${b.status()} id ${booking.bookingid}; guest would see £100 x 2 + £25 + £15 = £240`);
  const rowText = async () => (await page.locator('.detail', { hasText: 'Probington' }).first().innerText().catch(() => 'row not found')).replace(/\s+/g, ' ');
  await page.goto(`/admin/room/${room.roomid}`, { waitUntil: 'networkidle' });
  log.push('A) admin room page booking row (First, Last, Price, Deposit, In, Out): ' + (await rowText()));
  await shot('S2B-bookings2-a-price-200.png');
  // change the room price, does the old booking's price change?
  const u = await page.request.put(`/api/room/${room.roomid}`, { data: { roomid: room.roomid, roomName: name, type: 'Double', accessible: false, description: 'Made-up room for the admin booking check', image: '/images/room2.jpg', roomPrice: 150, features: ['WiFi'] } });
  await page.reload({ waitUntil: 'networkidle' });
  log.push(`B) after room price £100 -> £150 (${u.status()}), same booking row: ` + (await rowText()));
  await shot('S2B-bookings2-b-price-after-room-change.png');
  // edit the booking in the UI to reversed dates
  await page.locator('.detail', { hasText: 'Probington' }).first().locator('.bookingEdit').click();
  await page.waitForTimeout(800);
  const editing = page.locator('.detail').filter({ has: page.locator('input') }).first();
  log.push('C) edit mode fields: ' + (await editing.locator('input').evaluateAll((els) => els.map((e) => `${e.name || e.id || e.type}=${e.value}`).join(' ; '))));
  await shot('S2B-bookings2-c-edit-mode.png');
  const inputs = editing.locator('input');
  const n = await inputs.count();
  // fields are first, last, price?, deposit?, checkin, checkout - set the last date field before the first one
  const values = await inputs.evaluateAll((els) => els.map((e) => e.value));
  const iOut = values.lastIndexOf('2029-06-12');
  if (iOut >= 0) { await inputs.nth(iOut).fill('2029-06-08'); }
  log.push(`C) set checkout field #${iOut} of ${n} to 2029-06-08 (checkin stays 2029-06-10)`);
  const confirm = editing.locator('.confirmBookingEdit, .fa-check, [class*=confirm], button').first();
  log.push('C) confirm control: ' + (await confirm.evaluate((e) => e.outerHTML.slice(0, 150)).catch(() => 'none')));
  await confirm.click().catch(() => {});
  await page.waitForTimeout(2000);
  log.push('C) after confirm: alert=' + ((await page.locator('.alert').allInnerTexts()).join(' / ') || '(none)') + ' | row: ' + (await rowText()));
  await shot('S2B-bookings2-d-after-reversed-edit.png');
  log.push('C) stored booking: ' + (await (await page.request.get(`/api/booking/${booking.bookingid}`)).text()));
  // report calendar for June 2029 is far away; check the current month view and an event click
  await page.goto('/admin/report', { waitUntil: 'networkidle' });
  const ev = page.locator('.rbc-event').first();
  log.push('D) report: events visible this month: ' + (await page.locator('.rbc-event').count()) + ', "+more" buttons: ' + (await page.locator('.rbc-show-more').count()));
  if (await page.locator('.rbc-show-more').count()) { await page.locator('.rbc-show-more').first().click(); await page.waitForTimeout(800); log.push('D) "+more" opens: ' + ((await page.locator('.rbc-overlay').innerText().catch(() => '(nothing)')).replace(/\n+/g, ' | '))); await shot('S2B-bookings2-e-report-more.png'); await page.keyboard.press('Escape'); }
  if (await ev.count()) { await ev.click().catch(() => {}); await page.waitForTimeout(1000); log.push('D) clicking an event: url ' + new URL(page.url()).pathname + ', dialog: ' + ((await page.locator('[role=dialog], .modal-content').innerText().catch(() => '(none)')).replace(/\n+/g, ' | ').slice(0, 200))); await shot('S2B-bookings2-f-report-event-click.png'); }
  // cleanup
  const d1 = await page.request.delete(`/api/booking/${booking.bookingid}`);
  const d2 = await page.request.delete(`/api/room/${room.roomid}`);
  log.push(`cleanup: booking ${d1.status()}, room ${d2.status()}`);
};

module.exports.editdates = async ({ page, shot, log }) => {
  const name = 'E' + String(Date.now()).slice(-4);
  const room = await (await page.request.post('/api/room', { data: { roomName: name, type: 'Double', accessible: false, description: 'Made-up room for the booking edit check', image: '/images/room2.jpg', roomPrice: 100, features: [] } })).json();
  const booking = await (await page.request.post('/ui-api/booking', { data: { roomid: room.roomid, firstname: 'Testa', lastname: 'Probington', depositpaid: false, bookingdates: { checkin: '2029-06-10', checkout: '2029-06-12' }, email: 'testa.probington@example.com', phone: '01234567890' } })).json();
  log.push(`room ${name} id ${room.roomid}, booking ${booking.bookingid} 2029-06-10 > 2029-06-12`);
  await page.goto(`/admin/room/${room.roomid}`, { waitUntil: 'networkidle' });
  await page.locator('.detail', { hasText: 'Probington' }).first().locator('.bookingEdit').click();
  await page.waitForTimeout(800);
  const editing = page.locator('.detail').filter({ has: page.locator('input') }).first();
  const checkout = editing.locator('input').nth(3);
  await checkout.fill('08/06/2029');
  await checkout.press('Escape');
  log.push('edit fields now: ' + (await editing.locator('input').evaluateAll((els) => els.map((e) => e.value).join(' ; '))));
  await shot('S2B-editdates-a-before-confirm.png');
  await editing.locator('.confirmBookingEdit').click();
  await page.waitForTimeout(2000);
  log.push('after confirm: alert=' + ((await page.locator('.alert').allInnerTexts()).join(' / ') || '(none)') + ' | row: ' + (await page.locator('.detail', { hasText: 'Probington' }).first().innerText().catch(() => '-')).replace(/\s+/g, ' '));
  await shot('S2B-editdates-b-after-confirm.png');
  log.push('stored booking: ' + (await (await page.request.get(`/api/booking/${booking.bookingid}`)).text()));
  const d1 = await page.request.delete(`/api/booking/${booking.bookingid}`);
  const d2 = await page.request.delete(`/api/room/${room.roomid}`);
  log.push(`cleanup: booking ${d1.status()}, room ${d2.status()}`);
};

module.exports.messages = async ({ page, shot, log }) => {
  const long = 'Longname'.repeat(31) + 'Abcdefg'; // 255 chars, the longest name the API accepts
  const uniName = 'Zoë O\'Brien-Ünal';
  for (const m of [{ name: uniName, subject: 'Café — señor \u{1F642} check' }, { name: long, subject: 'Long name layout' }]) {
    const r = await page.request.post('/ui-api/message', { data: { ...m, email: 'testa.probington@example.com', phone: '01234567890', description: 'Made-up message for the admin messages check.' } });
    log.push(`sent message "${m.name.slice(0, 30)}${m.name.length > 30 ? '...(' + m.name.length + ' chars)' : ''}" -> ${r.status()}`);
  }
  await page.goto('/admin/message', { waitUntil: 'networkidle' });
  const badge = async () => (await page.locator('a', { hasText: 'Messages' }).first().innerText()).replace(/\s+/g, ' ');
  log.push('nav badge before opening: ' + (await badge()));
  const rows = page.locator('[data-testid^=message], .row.detail');
  log.push('rows: ' + (await rows.allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').slice(0, 100)).join(' || '));
  await shot('S2B-messages-a-list.png', true);
  const uni = rows.filter({ hasText: 'Zoë' }).first();
  log.push('unicode row html: ' + (await uni.evaluate((e) => e.outerHTML.slice(0, 400)).catch(() => 'not found')));
  await uni.locator('p, div').first().click().catch(() => {});
  await page.waitForTimeout(1200);
  const modal = page.locator('.message-modal, .ReactModal__Content, [role=dialog], .modal-content').first();
  log.push('opened message shows: ' + ((await modal.innerText().catch(() => '(no modal)')).replace(/\n+/g, ' | ').slice(0, 400)));
  await shot('S2B-messages-b-open-unicode.png');
  await page.getByRole('button', { name: /close/i }).first().click().catch(() => page.keyboard.press('Escape'));
  await page.waitForTimeout(1500);
  log.push('nav badge after opening one: ' + (await badge()));
  log.push('unicode row html after reading: ' + (await uni.evaluate((e) => e.outerHTML.slice(0, 300)).catch(() => 'not found')));
  await shot('S2B-messages-c-after-read.png', true);
  for (const n of ['Zoë', 'Longname']) {
    const row = rows.filter({ hasText: n }).first();
    if (await row.count()) { await row.locator('.fa-remove, .messageDelete, [class*=delete], [class*=remove]').first().click().catch(() => {}); await page.waitForTimeout(1200); }
  }
  log.push('after deleting my 2 messages: badge ' + (await badge()) + ' | rows: ' + (await rows.allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').slice(0, 60)).join(' || '));
};

module.exports.session = async ({ page, context, log, S }) => {
  await page.goto('/admin/rooms', { waitUntil: 'networkidle' });
  const cookies = await context.cookies();
  const tok = cookies.find((x) => x.name === 'token');
  if (!tok) { log.push('no token cookie found'); return; }
  log.push(`token cookie flags: httpOnly=${tok.httpOnly} secure=${tok.secure} sameSite=${tok.sameSite} expires=${tok.expires === -1 ? 'session' : new Date(tok.expires * 1000).toISOString()}`);
  log.push('page JavaScript can read the token (document.cookie): ' + (await page.evaluate(() => /(^|; )token=/.test(document.cookie))));
  await page.getByRole('button', { name: 'Logout' }).click();
  await page.waitForTimeout(2000);
  log.push('after Logout: landed on ' + new URL(page.url()).pathname + '; token cookie still in browser: ' + (await context.cookies()).some((c) => c.name === 'token'));
  const ctx2 = await request.newContext({ baseURL: S, extraHTTPHeaders: { Cookie: `token=${tok.value}` } });
  const r = await ctx2.get('/api/booking?roomid=1');
  log.push(`old token reused after logout: GET /api/booking?roomid=1 -> ${r.status()}`);
  const v = await ctx2.post('/api/auth/validate', { data: { token: tok.value } });
  log.push(`old token POST /api/auth/validate after logout -> ${v.status()} ${await v.text()}`);
  await ctx2.dispose();
};
