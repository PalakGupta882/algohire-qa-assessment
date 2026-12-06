// Builds api/collection.json (Postman v2.1) and api/environment.json. No tokens or passwords are written.
// Run: node tools/build-collection.js
const fs = require('fs');
const path = require('path');

const tests = (...lines) => [{ listen: 'test', script: { type: 'text/javascript', exec: lines.join('\n').split('\n') } }];
const pre = (...lines) => ({ listen: 'prerequest', script: { type: 'text/javascript', exec: lines.join('\n').split('\n') } });
const url = (p, query) => {
  const raw = `{{base_url}}${p}${query ? '?' + query.map(([k, v]) => `${k}=${v}`).join('&') : ''}`;
  const u = { raw, host: ['{{base_url}}'], path: p.split('/').filter(Boolean) };
  if (query) u.query = query.map(([key, value]) => ({ key, value }));
  return u;
};
const json = (o) => ({ mode: 'raw', raw: typeof o === 'string' ? o : JSON.stringify(o, null, 2), options: { raw: { language: 'json' } } });
const H = (pairs) => Object.entries(pairs).map(([key, value]) => ({ key, value }));
const req = (name, method, p, { headers = {}, body, query, test = [], prereq, description } = {}) => ({
  name,
  event: [...(prereq ? [pre(...prereq)] : []), ...tests(...test)],
  request: { method, header: H(headers), ...(body !== undefined ? { body: typeof body === 'object' && body.mode ? body : json(body) } : {}), url: url(p, query), ...(description ? { description } : {}) },
});

const JSONH = { 'Content-Type': 'application/json', Accept: 'application/json' };
const COOKIE = { ...JSONH, Cookie: 'token={{token}}' };
const timeOk = "(() => { const max = Number(pm.environment.get('max_ms') || pm.collectionVariables.get('max_ms') || 3000); pm.test('responds in under ' + max + ' ms', () => pm.expect(pm.response.responseTime).to.be.below(max)); })();";
const jsonHeader = "pm.test('Content-Type is JSON', () => pm.expect(pm.response.headers.get('Content-Type')).to.include('application/json'));";
const bookingBody = { firstname: '{{guest_firstname}}', lastname: '{{guest_lastname}}', totalprice: 240, depositpaid: true, bookingdates: { checkin: '2027-06-01', checkout: '2027-06-03' }, additionalneeds: 'Breakfast' };

const chained = {
  name: '01 Chained flow: token > create > read > search > update > patch > delete > gone',
  description: 'Run this folder in order. Variables: token (from step 2) and booking_id (from step 3). Every step asserts status, body, headers and response time.',
  item: [
    req('1. Health check (ping)', 'GET', '/ping', {
      test: ["pm.test('status is 201 (as the docs show)', () => pm.response.to.have.status(201));", "pm.test('body says Created', () => pm.expect(pm.response.text()).to.eql('Created'));", timeOk],
    }),
    req('2. Create token (credentials from environment)', 'POST', '/auth', {
      headers: JSONH, body: '{\n  "username": "{{rb_username}}",\n  "password": "{{rb_password}}"\n}',
      prereq: ["if (!pm.environment.get('rb_username') || !pm.environment.get('rb_password')) { throw new Error('Set rb_username and rb_password in the environment (never commit them)'); }",
        "// unique made-up guest per run so the flow never depends on shared data",
        "pm.collectionVariables.set('guest_firstname', 'Chain');",
        "pm.collectionVariables.set('guest_lastname', 'Flow' + Date.now());"],
      test: ["pm.test('status is 200', () => pm.response.to.have.status(200));", jsonHeader,
        "const body = pm.response.json();",
        "pm.test('token is a non-empty string', () => pm.expect(body.token).to.be.a('string').and.not.empty);",
        "pm.test('no failure reason in body', () => pm.expect(body).to.not.have.property('reason'));",
        "pm.collectionVariables.set('token', body.token);", timeOk],
    }),
    req('3. Create booking', 'POST', '/booking', {
      headers: JSONH, body: bookingBody,
      test: ["pm.test('status is 200', () => pm.response.to.have.status(200));", jsonHeader,
        "const body = pm.response.json();",
        "pm.test('bookingid is a positive number', () => pm.expect(body.bookingid).to.be.a('number').above(0));",
        "pm.test('booking echoes what was sent', () => {",
        "  const sent = JSON.parse(pm.variables.replaceIn(pm.request.body.raw));",
        "  pm.expect(body.booking).to.eql(sent);",
        "});",
        "pm.collectionVariables.set('booking_id', body.bookingid);", timeOk],
    }),
    req('4. Read booking back', 'GET', '/booking/{{booking_id}}', {
      headers: { Accept: 'application/json' },
      test: ["pm.test('status is 200', () => pm.response.to.have.status(200));", jsonHeader,
        "const b = pm.response.json();",
        "pm.test('stored guest and dates match the created booking', () => {",
        "  pm.expect(b.firstname).to.eql(pm.collectionVariables.get('guest_firstname'));",
        "  pm.expect(b.lastname).to.eql(pm.collectionVariables.get('guest_lastname'));",
        "  pm.expect(b.bookingdates).to.eql({ checkin: '2027-06-01', checkout: '2027-06-03' });",
        "  pm.expect(b.totalprice).to.eql(240);",
        "});", timeOk],
    }),
    req('5. Search by guest name finds it', 'GET', '/booking', {
      query: [['firstname', '{{guest_firstname}}'], ['lastname', '{{guest_lastname}}']],
      test: ["pm.test('status is 200', () => pm.response.to.have.status(200));", jsonHeader,
        "pm.test('result contains the new booking id', () => {",
        "  const ids = pm.response.json().map(x => x.bookingid);",
        "  pm.expect(ids).to.include(Number(pm.collectionVariables.get('booking_id')));",
        "});", timeOk],
    }),
    req('6. Update booking (PUT, token in Cookie)', 'PUT', '/booking/{{booking_id}}', {
      headers: COOKIE, body: { ...bookingBody, totalprice: 360, depositpaid: false, bookingdates: { checkin: '2027-06-01', checkout: '2027-06-04' }, additionalneeds: 'Late checkout' },
      test: ["pm.test('status is 200', () => pm.response.to.have.status(200));", jsonHeader,
        "const b = pm.response.json();",
        "pm.test('all updated fields are returned', () => {",
        "  pm.expect(b.totalprice).to.eql(360);",
        "  pm.expect(b.depositpaid).to.eql(false);",
        "  pm.expect(b.bookingdates.checkout).to.eql('2027-06-04');",
        "  pm.expect(b.additionalneeds).to.eql('Late checkout');",
        "});", timeOk],
    }),
    req('7. Partial update (PATCH) changes only what is sent', 'PATCH', '/booking/{{booking_id}}', {
      headers: COOKIE, body: { firstname: 'Patched', additionalneeds: 'Airport pickup' },
      test: ["pm.test('status is 200', () => pm.response.to.have.status(200));", jsonHeader,
        "const b = pm.response.json();",
        "pm.test('sent fields changed', () => { pm.expect(b.firstname).to.eql('Patched'); pm.expect(b.additionalneeds).to.eql('Airport pickup'); });",
        "pm.test('fields not sent are kept from the PUT', () => { pm.expect(b.totalprice).to.eql(360); pm.expect(b.bookingdates.checkout).to.eql('2027-06-04'); pm.expect(b.lastname).to.eql(pm.collectionVariables.get('guest_lastname')); });",
        timeOk],
    }),
    req('8. Delete booking (token in Cookie)', 'DELETE', '/booking/{{booking_id}}', {
      headers: { Cookie: 'token={{token}}' },
      test: ["pm.test('status is 201 (as the docs show; REST would use 200/204)', () => pm.response.to.have.status(201));",
        "pm.test('body says Created', () => pm.expect(pm.response.text()).to.eql('Created'));", timeOk],
    }),
    req('9. Deleted booking is gone', 'GET', '/booking/{{booking_id}}', {
      headers: { Accept: 'application/json' },
      test: ["pm.test('status is 404', () => pm.response.to.have.status(404));", "pm.test('body says Not Found', () => pm.expect(pm.response.text()).to.eql('Not Found'));", timeOk],
    }),
  ],
};

const needToken = ["if (!pm.collectionVariables.get('token')) { throw new Error('Run folder 01 first (it creates the token)'); }"];
const setupBooking = (name, label) => req(name, 'POST', '/booking', {
  headers: JSONH, body: { ...bookingBody, firstname: label, lastname: '{{guest_lastname}}', bookingdates: { checkin: '2031-05-10', checkout: '2031-05-15' } },
  prereq: ["if (!pm.collectionVariables.get('guest_lastname')) pm.collectionVariables.set('guest_lastname', 'Flow' + Date.now());"],
  test: ["pm.test('setup booking created', () => pm.response.to.have.status(200));", `pm.collectionVariables.set('${label.toLowerCase()}_id', pm.response.json().bookingid);`],
});

const auth = {
  name: '02 Authentication and permissions',
  description: 'Which credentials the API accepts, and what happens when they are missing, wrong, or sent the wrong way. Tests assert the correct behaviour; a failing test names the bug it proves.',
  item: [
    setupBooking('Setup: booking to attack', 'Perm'),
    req('Auth: wrong password gives no token', 'POST', '/auth', {
      headers: JSONH, body: '{\n  "username": "{{rb_username}}",\n  "password": "not-the-password"\n}',
      test: ["pm.test('no token is issued', () => pm.expect(pm.response.json()).to.not.have.property('token'));",
        "pm.test('BUG-07: wrong credentials should return 401, not 200', () => pm.response.to.have.status(401));"],
    }),
    req('Auth: empty body gives no token', 'POST', '/auth', {
      headers: JSONH, body: {},
      test: ["pm.test('no token is issued', () => pm.expect(pm.response.json()).to.not.have.property('token'));",
        "pm.test('BUG-07: missing credentials should return 400/401, not 200', () => pm.expect(pm.response.code).to.be.oneOf([400, 401]));"],
    }),
    req('Permission: PUT with no credentials is refused', 'PUT', '/booking/{{perm_id}}', {
      headers: JSONH, body: { ...bookingBody, firstname: 'Hacked' },
      test: ["pm.test('request is refused (403 today; 401 would be standard)', () => pm.expect(pm.response.code).to.be.oneOf([401, 403]));"],
    }),
    req('Permission: PUT with a made-up token is refused', 'PUT', '/booking/{{perm_id}}', {
      headers: { ...JSONH, Cookie: 'token=madeup123' }, body: { ...bookingBody, firstname: 'Hacked' },
      test: ["pm.test('request is refused', () => pm.expect(pm.response.code).to.be.oneOf([401, 403]));"],
    }),
    req('Permission: valid token sent as Bearer (wrong place) is refused', 'PUT', '/booking/{{perm_id}}', {
      headers: { ...JSONH, Authorization: 'Bearer {{token}}' }, body: { ...bookingBody, firstname: 'Bearer' }, prereq: needToken,
      test: ["pm.test('only Cookie token or Basic auth are accepted', () => pm.expect(pm.response.code).to.be.oneOf([401, 403]));"],
    }),
    req('Permission: DELETE with no credentials is refused', 'DELETE', '/booking/{{perm_id}}', {
      test: ["pm.test('request is refused', () => pm.expect(pm.response.code).to.be.oneOf([401, 403]));"],
    }),
    req('Permission: booking unchanged after refused writes', 'GET', '/booking/{{perm_id}}', {
      headers: { Accept: 'application/json' },
      test: ["pm.test('firstname is still Perm', () => pm.expect(pm.response.json().firstname).to.eql('Perm'));"],
    }),
    req('Auth: Basic auth header (built from environment) is accepted', 'PATCH', '/booking/{{perm_id}}', {
      headers: { ...JSONH, Authorization: 'Basic {{basic_auth}}' }, body: { additionalneeds: 'Updated with Basic auth' },
      prereq: ["pm.variables.set('basic_auth', btoa(pm.environment.get('rb_username') + ':' + pm.environment.get('rb_password')));"],
      test: ["pm.test('status is 200', () => pm.response.to.have.status(200));", "pm.test('change applied', () => pm.expect(pm.response.json().additionalneeds).to.eql('Updated with Basic auth'));"],
    }),
    req('Cleanup: delete the permission-test booking', 'DELETE', '/booking/{{perm_id}}', {
      headers: { Cookie: 'token={{token}}' }, prereq: needToken,
      test: ["pm.test('deleted', () => pm.response.to.have.status(201));"],
    }),
  ],
};

const validation = {
  name: '03 Validation: negative and edge cases',
  description: 'What the API accepts that it should not. Expected results come from REST conventions and the field types in the API docs.',
  item: [
    req('Missing required firstname returns 400', 'POST', '/booking', {
      headers: JSONH, body: (({ firstname, ...rest }) => rest)(bookingBody),
      test: ["pm.test('BUG-08: missing field should be 400, not 500', () => pm.response.to.have.status(400));"],
    }),
    req('Checkout before checkin is rejected', 'POST', '/booking', {
      headers: JSONH, body: { ...bookingBody, bookingdates: { checkin: '2027-03-05', checkout: '2027-03-03' } },
      test: ["pm.test('BUG-06: reversed dates should be rejected with 400', () => pm.response.to.have.status(400));"],
    }),
    req('Impossible date 2027-02-30 is rejected', 'POST', '/booking', {
      headers: JSONH, body: { ...bookingBody, bookingdates: { checkin: '2027-02-30', checkout: '2027-03-02' } },
      test: ["pm.test('BUG-05: invalid date should be rejected, not rolled over', () => pm.response.to.have.status(400));",
        "if (pm.response.code === 200) pm.test('BUG-05: stored checkin is not silently changed', () => pm.expect(pm.response.json().booking.bookingdates.checkin).to.eql('2027-02-30'));"],
    }),
    req('Text in totalprice is rejected', 'POST', '/booking', {
      headers: JSONH, body: { ...bookingBody, totalprice: 'abc' },
      test: ["pm.test('BUG-06: non-number price should be 400 (today: 200 with null)', () => pm.response.to.have.status(400));"],
    }),
    req('Decimal totalprice is kept exactly', 'POST', '/booking', {
      headers: JSONH, body: { ...bookingBody, totalprice: 99.99 },
      test: ["pm.test('status is 200', () => pm.response.to.have.status(200));",
        "pm.test('BUG-06: 99.99 must not be truncated to 99', () => pm.expect(pm.response.json().booking.totalprice).to.eql(99.99));"],
    }),
    req('Malformed JSON returns 400', 'POST', '/booking', {
      headers: JSONH, body: { mode: 'raw', raw: '{"firstname": "Chain", ', options: { raw: { language: 'json' } } },
      test: ["pm.test('status is 400', () => pm.response.to.have.status(400));"],
    }),
    req('Unknown booking id returns 404', 'GET', '/booking/999999999', {
      headers: { Accept: 'application/json' },
      test: ["pm.test('status is 404', () => pm.response.to.have.status(404));"],
    }),
    req('PUT on unknown booking id returns 404', 'PUT', '/booking/999999999', {
      headers: COOKIE, body: bookingBody, prereq: needToken,
      test: ["pm.test('BUG-08: unknown id should be 404, not 405 Method Not Allowed', () => pm.response.to.have.status(404));"],
    }),
    req('Very long firstname (5000 chars) is limited', 'POST', '/booking', {
      headers: JSONH, body: { ...bookingBody, firstname: '{{long_name}}' },
      prereq: ["pm.variables.set('long_name', 'A'.repeat(5000));"],
      test: ["pm.test('long names are rejected with 400 (no limit today)', () => pm.response.to.have.status(400));"],
    }),
  ],
};

const docs = {
  name: '04 API vs its own documentation',
  description: 'Each request follows the docs at /apidoc/index.html. A failing test is a documentation mismatch.',
  item: [
    setupBooking('Setup: booking 10-15 May 2031 for filter tests', 'Filter'),
    req('Doc: checkin filter is ">= checkin" (same day must match)', 'GET', '/booking', {
      query: [['firstname', 'Filter'], ['lastname', '{{guest_lastname}}'], ['checkin', '2031-05-10']],
      test: ["pm.test('DOC-01: booking with checkin = filter date is returned', () => pm.expect(pm.response.json().map(x => x.bookingid)).to.include(Number(pm.collectionVariables.get('filter_id'))));"],
    }),
    req('Doc: checkout filter is ">= checkout" (later date must NOT match)', 'GET', '/booking', {
      query: [['firstname', 'Filter'], ['lastname', '{{guest_lastname}}'], ['checkout', '2031-05-20']],
      test: ["pm.test('DOC-02: booking with checkout before the filter date is not returned', () => pm.expect(pm.response.json().map(x => x.bookingid)).to.not.include(Number(pm.collectionVariables.get('filter_id'))));"],
    }),
    req('Doc: checkout filter is ">= checkout" (earlier date must match)', 'GET', '/booking', {
      query: [['firstname', 'Filter'], ['lastname', '{{guest_lastname}}'], ['checkout', '2031-05-14']],
      test: ["pm.test('DOC-02: booking with checkout after the filter date is returned', () => pm.expect(pm.response.json().map(x => x.bookingid)).to.include(Number(pm.collectionVariables.get('filter_id'))));"],
    }),
    req('Doc: PATCH example sent as PUT (as printed in the docs)', 'PUT', '/booking/{{filter_id}}', {
      headers: COOKIE, body: { firstname: 'James', lastname: 'Brown' }, prereq: needToken,
      test: ["pm.test('DOC-03: the documented partial-update example should succeed', () => pm.response.to.have.status(200));"],
    }),
    req('Doc: Accept application/x-www-form-urlencoded returns URL-encoded body', 'GET', '/booking/{{filter_id}}', {
      headers: { Accept: 'application/x-www-form-urlencoded' },
      test: ["pm.test('DOC-04: body is URL-encoded booking data, not an error', () => pm.expect(pm.response.text()).to.match(/firstname=/));",
        "pm.test('DOC-04: Content-Type is URL-encoded', () => pm.expect(pm.response.headers.get('Content-Type')).to.include('x-www-form-urlencoded'));"],
    }),
    req('Doc: Accept application/xml returns XML', 'GET', '/booking/{{filter_id}}', {
      headers: { Accept: 'application/xml' },
      test: ["pm.test('status is 200', () => pm.response.to.have.status(200));", "pm.test('body is XML', () => pm.expect(pm.response.text()).to.match(/^<\\?xml|<booking>/));"],
    }),
    req('Doc: XML request body (Content-Type text/xml) creates a booking', 'POST', '/booking', {
      headers: { 'Content-Type': 'text/xml', Accept: 'application/json' },
      body: { mode: 'raw', raw: '<booking>\n  <firstname>Xml</firstname>\n  <lastname>{{guest_lastname}}</lastname>\n  <totalprice>111</totalprice>\n  <depositpaid>true</depositpaid>\n  <bookingdates>\n    <checkin>2027-04-01</checkin>\n    <checkout>2027-04-02</checkout>\n  </bookingdates>\n  <additionalneeds>Breakfast</additionalneeds>\n</booking>', options: { raw: { language: 'xml' } } },
      test: ["pm.test('status is 200', () => pm.response.to.have.status(200));", "pm.test('firstname parsed from XML', () => pm.expect(pm.response.json().booking.firstname).to.eql('Xml'));"],
    }),
    req('Cleanup: delete the filter-test booking', 'DELETE', '/booking/{{filter_id}}', {
      headers: { Cookie: 'token={{token}}' }, prereq: needToken,
      test: ["pm.test('deleted', () => pm.response.to.have.status(201));"],
    }),
  ],
};

const collection = {
  info: {
    name: 'Restful-booker: QA assessment',
    description: 'Chained flow (folder 01) plus auth, validation and documentation checks. Set rb_username / rb_password in the environment (they are published on the API docs page; do not commit them). Tests in folders 02-04 assert the correct behaviour, so a failing test names the bug it proves (see report/report.pdf).',
    schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json',
  },
  item: [chained, auth, validation, docs],
  variable: [
    { key: 'token', value: '' }, { key: 'booking_id', value: '' }, { key: 'perm_id', value: '' }, { key: 'filter_id', value: '' },
    { key: 'guest_firstname', value: '' }, { key: 'guest_lastname', value: '' }, { key: 'max_ms', value: '3000' },
  ],
};

const environment = {
  name: 'restful-booker (public)',
  values: [
    { key: 'base_url', value: 'https://restful-booker.herokuapp.com', enabled: true },
    { key: 'rb_username', value: '', enabled: true },
    { key: 'rb_password', value: '', type: 'secret', enabled: true },
    { key: 'max_ms', value: '3000', enabled: true },
  ],
  _postman_variable_scope: 'environment',
};

const out = path.join(__dirname, '..', 'api');
fs.writeFileSync(path.join(out, 'collection.json'), JSON.stringify(collection, null, 2));
fs.writeFileSync(path.join(out, 'environment.json'), JSON.stringify(environment, null, 2));
const count = collection.item.reduce((n, f) => n + f.item.length, 0);
console.log(`collection.json: ${count} requests in ${collection.item.length} folders; environment.json written (secrets blank)`);
