// Exploratory API probes against Restful-booker. Each probe saves evidence/api/<ID>.txt.
// Run: node tools/api-probes.js   (needs RB_USERNAME / RB_PASSWORD in .env)
const { call, loadEnv } = require('./evidence-http');
loadEnv();

const B = process.env.RB_BASE_URL || 'https://restful-booker.herokuapp.com';
const USER = process.env.RB_USERNAME;
const PASS = process.env.RB_PASSWORD;
if (!USER || !PASS) { console.error('Set RB_USERNAME and RB_PASSWORD in .env'); process.exit(1); }
const BASIC = 'Basic ' + Buffer.from(`${USER}:${PASS}`).toString('base64');
const JSONH = { 'Content-Type': 'application/json', Accept: 'application/json' };

const run = Date.now().toString(36).slice(-5); // unique made-up names per run
const booking = (over = {}) => ({
  firstname: 'Probe', lastname: `Guest${run}`, totalprice: 150, depositpaid: true,
  bookingdates: { checkin: '2027-03-10', checkout: '2027-03-12' }, additionalneeds: 'Breakfast', ...over,
});
const rows = [];
async function p(id, title, req, note = (r) => '') {
  const r = await call({ id, title, ...req });
  const line = `${id.padEnd(8)} ${String(r.status).padEnd(4)} ${String(r.ms).padStart(5)}ms  ${title}  ${note(r)}`;
  rows.push(line); console.log(line);
  return r;
}
const create = (id, title, body, headers = JSONH) =>
  p(id, title, { method: 'POST', url: `${B}/booking`, headers, body: typeof body === 'string' ? body : JSON.stringify(body) },
    (r) => (r.text || '').slice(0, 160).replace(/\s+/g, ' '));

(async () => {
  // --- Health and auth ---
  await p('API-01', 'GET /ping health check', { url: `${B}/ping` }, (r) => r.text);
  const auth = await p('API-02', 'POST /auth valid credentials', { method: 'POST', url: `${B}/auth`, headers: JSONH, body: JSON.stringify({ username: USER, password: PASS }) }, (r) => (r.json && r.json.token ? 'token received' : r.text));
  const token = auth.json.token;
  await p('API-03', 'POST /auth wrong password', { method: 'POST', url: `${B}/auth`, headers: JSONH, body: JSON.stringify({ username: USER, password: 'wrong-pass' }) }, (r) => r.text);
  await p('API-04', 'POST /auth empty body', { method: 'POST', url: `${B}/auth`, headers: JSONH, body: '{}' }, (r) => r.text);
  await p('API-05', 'POST /auth valid creds but no Content-Type', { method: 'POST', url: `${B}/auth`, body: JSON.stringify({ username: USER, password: PASS }) }, (r) => r.text.replace(/"token":"\w+"/, '"token":"<redacted>"'));

  // --- Create / read baseline ---
  const c = await create('API-06', 'POST /booking valid (no auth needed)', booking());
  const id = c.json.bookingid;
  await p('API-07', `GET /booking/${id} read back`, { url: `${B}/booking/${id}`, headers: { Accept: 'application/json' } }, (r) => r.text.slice(0, 120));

  // --- Permission checks on PUT / PATCH / DELETE ---
  const upd = JSON.stringify(booking({ firstname: 'Changed' }));
  await p('API-08', 'PUT without any auth', { method: 'PUT', url: `${B}/booking/${id}`, headers: JSONH, body: upd }, (r) => r.text);
  await p('API-09', 'PUT with invalid Cookie token', { method: 'PUT', url: `${B}/booking/${id}`, headers: { ...JSONH, Cookie: 'token=invalid123' }, body: upd }, (r) => r.text);
  await p('API-10', 'PUT with valid token sent as Bearer header', { method: 'PUT', url: `${B}/booking/${id}`, headers: { ...JSONH, Authorization: `Bearer ${token}` }, body: upd }, (r) => r.text);
  await p('API-11', 'PUT with valid token as ?token= query', { method: 'PUT', url: `${B}/booking/${id}?token=${token}`, headers: JSONH, body: upd }, (r) => r.text);
  await p('API-12', 'PUT with Basic auth, wrong password', { method: 'PUT', url: `${B}/booking/${id}`, headers: { ...JSONH, Authorization: 'Basic ' + Buffer.from(`${USER}:nope`).toString('base64') }, body: upd }, (r) => r.text);
  await p('API-13', 'PUT with valid Basic auth', { method: 'PUT', url: `${B}/booking/${id}`, headers: { ...JSONH, Authorization: BASIC }, body: upd }, (r) => r.text.slice(0, 80));
  await p('API-14', 'PUT with valid Cookie token', { method: 'PUT', url: `${B}/booking/${id}`, headers: { ...JSONH, Cookie: `token=${token}` }, body: JSON.stringify(booking({ firstname: 'Cookie' })) }, (r) => r.text.slice(0, 80));
  await p('API-15', 'PUT with a partial body (as the PATCH doc example shows)', { method: 'PUT', url: `${B}/booking/${id}`, headers: { ...JSONH, Cookie: `token=${token}` }, body: JSON.stringify({ firstname: 'James', lastname: 'Brown' }) }, (r) => r.text.slice(0, 120));
  await p('API-16', 'PATCH partial update with token', { method: 'PATCH', url: `${B}/booking/${id}`, headers: { ...JSONH, Cookie: `token=${token}` }, body: JSON.stringify({ totalprice: 175, additionalneeds: 'Late checkout' }) }, (r) => r.text.slice(0, 120));
  await p('API-17', 'PATCH without auth', { method: 'PATCH', url: `${B}/booking/${id}`, headers: JSONH, body: JSON.stringify({ totalprice: 1 }) }, (r) => r.text);
  await p('API-18', 'PUT on a booking id that does not exist', { method: 'PUT', url: `${B}/booking/999999999`, headers: { ...JSONH, Cookie: `token=${token}` }, body: upd }, (r) => r.text);
  await p('API-19', 'DELETE without auth', { method: 'DELETE', url: `${B}/booking/${id}` }, (r) => r.text);
  await p('API-20', 'DELETE with valid token', { method: 'DELETE', url: `${B}/booking/${id}`, headers: { Cookie: `token=${token}` } }, (r) => r.text);
  await p('API-21', 'GET deleted booking', { url: `${B}/booking/${id}`, headers: { Accept: 'application/json' } }, (r) => r.text);
  await p('API-22', 'DELETE the same booking again', { method: 'DELETE', url: `${B}/booking/${id}`, headers: { Cookie: `token=${token}` } }, (r) => r.text);
  await p('API-23', 'GET /booking/abc (non-numeric id)', { url: `${B}/booking/abc`, headers: { Accept: 'application/json' } }, (r) => r.text);

  // --- Validation (what the API accepts) ---
  await create('API-24', 'POST missing firstname', (({ firstname, ...rest }) => rest)(booking()));
  await create('API-25', 'POST empty JSON object', {});
  await create('API-26', 'POST checkout before checkin', booking({ bookingdates: { checkin: '2027-03-05', checkout: '2027-03-03' } }));
  await create('API-27', 'POST checkin equals checkout (0 nights)', booking({ bookingdates: { checkin: '2027-03-20', checkout: '2027-03-20' } }));
  await create('API-28', 'POST negative totalprice', booking({ totalprice: -500 }));
  await create('API-29', 'POST totalprice as text', booking({ totalprice: 'abc' }));
  await create('API-30', 'POST depositpaid as text', booking({ depositpaid: 'yes' }));
  await create('API-31', 'POST impossible date 2027-02-30', booking({ bookingdates: { checkin: '2027-02-30', checkout: '2027-03-02' } }));
  await create('API-32', 'POST non-date checkin', booking({ bookingdates: { checkin: 'not-a-date', checkout: '2027-03-02' } }));
  await create('API-33', 'POST firstname 5000 chars', booking({ firstname: 'A'.repeat(5000) }));
  await create('API-34', 'POST decimal totalprice 99.99', booking({ totalprice: 99.99 }));
  await create('API-35', 'POST malformed JSON', '{"firstname": "Probe", ', JSONH);
  await create('API-36', 'POST Content-Type text/plain', JSON.stringify(booking()), { 'Content-Type': 'text/plain', Accept: 'application/json' });
  await create('API-37', 'POST dates in the past (2001)', booking({ bookingdates: { checkin: '2001-01-01', checkout: '2001-01-03' } }));

  // --- Content types the docs promise ---
  const xml = `<booking><firstname>Xml</firstname><lastname>Guest${run}</lastname><totalprice>111</totalprice><depositpaid>true</depositpaid><bookingdates><checkin>2027-04-01</checkin><checkout>2027-04-02</checkout></bookingdates><additionalneeds>Breakfast</additionalneeds></booking>`;
  await create('API-38', 'POST text/xml body (doc example)', xml, { 'Content-Type': 'text/xml', Accept: 'application/xml' });
  const form = `firstname=Form&lastname=Guest${run}&totalprice=111&depositpaid=true&bookingdates%5Bcheckin%5D=2027-04-01&bookingdates%5Bcheckout%5D=2027-04-02`;
  const f = await create('API-39', 'POST urlencoded body (doc example)', form, { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' });
  const fid = f.json && f.json.bookingid;
  if (fid) {
    await p('API-40', 'GET urlencoded booking with Accept: application/xml', { url: `${B}/booking/${fid}`, headers: { Accept: 'application/xml' } }, (r) => r.text.slice(0, 120));
    await p('API-41', 'GET with Accept: text/plain', { url: `${B}/booking/${fid}`, headers: { Accept: 'text/plain' } }, (r) => r.text.slice(0, 120));
    await p('API-42', 'GET with Accept: application/x-www-form-urlencoded', { url: `${B}/booking/${fid}`, headers: { Accept: 'application/x-www-form-urlencoded' } }, (r) => r.text.slice(0, 160));
  }

  // --- Search filters vs the documented ">=" rules ---
  const fn = `Filter${run}`;
  const fb = await create('API-43', 'POST booking for filter tests (checkin 2031-05-10, checkout 2031-05-15)', booking({ firstname: fn, bookingdates: { checkin: '2031-05-10', checkout: '2031-05-15' } }));
  const fbid = fb.json.bookingid;
  const has = (r) => (Array.isArray(r.json) && r.json.some((x) => x.bookingid === fbid) ? `INCLUDES ${fbid}` : `does NOT include ${fbid}`) + ` (${Array.isArray(r.json) ? r.json.length : '?'} ids)`;
  await p('API-44', `GET ?firstname=${fn}`, { url: `${B}/booking?firstname=${fn}` }, has);
  await p('API-45', `GET ?firstname=${fn.toLowerCase()} (lower case)`, { url: `${B}/booking?firstname=${fn.toLowerCase()}` }, has);
  await p('API-46', 'GET ?checkin=2031-05-10 (equal; doc says >=)', { url: `${B}/booking?firstname=${fn}&checkin=2031-05-10` }, has);
  await p('API-47', 'GET ?checkin=2031-05-09 (one day earlier)', { url: `${B}/booking?firstname=${fn}&checkin=2031-05-09` }, has);
  await p('API-48', 'GET ?checkout=2031-05-15 (equal; doc says >=)', { url: `${B}/booking?firstname=${fn}&checkout=2031-05-15` }, has);
  await p('API-49', 'GET ?checkout=2031-05-20 (later; doc says must be excluded)', { url: `${B}/booking?firstname=${fn}&checkout=2031-05-20` }, has);
  await p('API-50', 'GET ?checkout=2031-05-14 (earlier; doc says include)', { url: `${B}/booking?firstname=${fn}&checkout=2031-05-14` }, has);
  await p('API-51', 'GET ?checkin=not-a-date', { url: `${B}/booking?checkin=not-a-date` }, (r) => r.text.slice(0, 80));
  await p('API-52', 'GET unknown route /bookings', { url: `${B}/bookings` }, (r) => r.text.slice(0, 80));

  require('fs').writeFileSync(require('path').join(__dirname, '..', 'evidence', 'api', '_probe-summary.txt'), rows.join('\n') + '\n');
})().catch((e) => { console.error(e); process.exit(1); });
