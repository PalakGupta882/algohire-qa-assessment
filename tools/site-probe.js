// Usage: node tools/site-probe.js <ID> <METHOD> <path> [jsonBody] [cookie]
const { call } = require('./evidence-http');
const [id, method, p, body, cookie] = process.argv.slice(2);
const headers = { Accept: 'application/json' };
if (body) headers['Content-Type'] = 'application/json';
if (cookie) headers.Cookie = cookie;
call({ id, title: `${method} ${p}`, method, url: 'https://automationintesting.online' + p, headers, body })
  .then((r) => console.log(id, r.status, r.ms + 'ms', r.text.slice(0, 1500)));
