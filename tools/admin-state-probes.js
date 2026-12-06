// State-based checks of the admin area through the same API the admin pages call.
// Creates its own made-up room, books it, edits it, deletes it, and records what the public side sees at each step.
// Run: node tools/admin-state-probes.js  (needs SITE_ADMIN_USERNAME / SITE_ADMIN_PASSWORD in .env)
const { call, loadEnv } = require('./evidence-http');
const fs = require('fs'); const path = require('path');
loadEnv();
const S = process.env.SITE_BASE_URL || 'https://automationintesting.online';
const J = { 'Content-Type': 'application/json', Accept: 'application/json' };
const out = path.join(__dirname, '..', 'evidence', 'admin');
fs.mkdirSync(out, { recursive: true });
const log = [];
async function p(id, title, req, show = (r) => r.text.slice(0, 200)) {
  const r = await call({ id, title, ...req });
  fs.renameSync(path.join(__dirname, '..', 'evidence', 'api', `${id}.txt`), path.join(out, `${id}.txt`));
  const line = `${id} ${r.status} ${title} => ${show(r)}`; log.push(line); console.log(line); return r;
}
(async () => {
  const login = await fetch(`${S}/api/auth/login`, { method: 'POST', headers: J, body: JSON.stringify({ username: process.env.SITE_ADMIN_USERNAME, password: process.env.SITE_ADMIN_PASSWORD }) });
  const cookie = (login.headers.get('set-cookie') || '').split(';')[0];
  if (!cookie) throw new Error('admin login failed: ' + login.status);
  const A = { ...J, Cookie: cookie };
  const roomName = 'Q' + String(Date.now()).slice(-4);
  await p('ADM-01', `Admin creates room ${roomName} (Family, £120)`, { method: 'POST', url: `${S}/api/room`, headers: A, body: JSON.stringify({ roomName, type: 'Family', accessible: true, description: 'Made-up room for QA state checks', image: '/images/room2.jpg', roomPrice: 120, features: ['WiFi', 'TV'] }) });
  const rooms = await p('ADM-02', 'Public room list (/ui-api/room) after create', { url: `${S}/ui-api/room`, headers: J }, (r) => r.json.rooms.map((x) => `${x.roomid}:${x.roomName}:${x.type}:£${x.roomPrice}`).join(', '));
  const mine = rooms.json.rooms.find((x) => x.roomName === roomName);
  const id = mine.roomid;
  await p('ADM-03', 'Admin creates a second room with the SAME number', { method: 'POST', url: `${S}/api/room`, headers: A, body: JSON.stringify({ roomName, type: 'Single', accessible: false, description: 'Duplicate number check', image: '/images/room1.jpg', roomPrice: 90, features: [] }) });
  await p('ADM-04', 'Admin creates a room with price 0', { method: 'POST', url: `${S}/api/room`, headers: A, body: JSON.stringify({ roomName: roomName + 'Z', type: 'Single', accessible: false, description: 'Zero price check', image: '/images/room1.jpg', roomPrice: 0, features: [] }) });
  const g = await p('ADM-05', `Guest books room ${id} for 1-3 Oct 2027 (website endpoint)`, { method: 'POST', url: `${S}/ui-api/booking`, headers: J, body: JSON.stringify({ roomid: id, firstname: 'Testa', lastname: 'Probington', depositpaid: false, bookingdates: { checkin: '2027-10-01', checkout: '2027-10-03' }, email: 'testa.probington@example.com', phone: '01234567890' }) });
  await p('ADM-06', `Admin changes room ${id} price £120 -> £95`, { method: 'PUT', url: `${S}/api/room/${id}`, headers: A, body: JSON.stringify({ roomid: id, roomName, type: 'Family', accessible: true, description: 'Made-up room for QA state checks', image: '/images/room2.jpg', roomPrice: 95, features: ['WiFi', 'TV'] }) });
  await p('ADM-07', `Public room ${id} after price change`, { url: `${S}/ui-api/room/${id}`, headers: J }, (r) => `roomPrice=${r.json && r.json.roomPrice}`);
  await p('ADM-08', `Admin booking list for room ${id} (what admin sees about the guest's booking)`, { url: `${S}/api/booking?roomid=${id}`, headers: A }, (r) => r.text.slice(0, 300));
  await p('ADM-09', `Admin deletes room ${id} that still has a future booking`, { method: 'DELETE', url: `${S}/api/room/${id}`, headers: A });
  await p('ADM-10', `Booking ${g.json && g.json.bookingid} after its room was deleted`, { url: `${S}/api/booking/${g.json && g.json.bookingid}`, headers: A }, (r) => r.text.slice(0, 300));
  await p('ADM-11', `Public reservation data for deleted room ${id}`, { url: `${S}/ui-api/room/${id}`, headers: J });
  // clean up the extra rooms this script created
  const after = await fetch(`${S}/api/room`, { headers: J }).then((r) => r.json());
  for (const r of after.rooms.filter((x) => x.roomName === roomName || x.roomName === roomName + 'Z')) {
    const d = await fetch(`${S}/api/room/${r.roomid}`, { method: 'DELETE', headers: A }); console.log('cleanup room', r.roomid, d.status);
  }
  if (g.json && g.json.bookingid) { const d = await fetch(`${S}/api/booking/${g.json.bookingid}`, { method: 'DELETE', headers: A }); console.log('cleanup booking', g.json.bookingid, d.status); }
  fs.writeFileSync(path.join(out, '_summary.txt'), log.join('\n') + '\n');
})().catch((e) => { console.error(e); process.exit(1); });
