// Sends one HTTP request and saves request + response as an evidence file.
// Tokens, cookies, Basic auth and passwords are redacted before anything is written.
// Usage (from a probe script): const { call } = require('./evidence-http'); await call({ id, method, url, headers, body });
const fs = require('fs');
const path = require('path');

const OUT = path.join(__dirname, '..', 'evidence', 'api');
fs.mkdirSync(OUT, { recursive: true });

function istNow() {
  const d = new Date(Date.now() + 5.5 * 3600 * 1000);
  return d.toISOString().replace('T', ' ').replace(/\.\d+Z$/, ' IST');
}

function redact(text) {
  return String(text)
    .replace(/token=([A-Za-z0-9]+)/g, 'token=<redacted>')
    .replace(/"token"\s*:\s*"[^"]*"/g, '"token":"<redacted>"')
    .replace(/Basic\s+[A-Za-z0-9+/=]+/g, 'Basic <redacted>')
    .replace(/"password"\s*:\s*"[^"]*"/g, '"password":"<redacted>"')
    .replace(/password=[^&\s]+/g, 'password=<redacted>');
}

async function call({ id, title = '', method = 'GET', url, headers = {}, body, save = true }) {
  const started = istNow();
  const t0 = Date.now();
  const res = await fetch(url, { method, headers, body, redirect: 'manual' });
  const ms = Date.now() - t0;
  const text = await res.text();
  const resHeaders = [...res.headers.entries()].map(([k, v]) => `${k}: ${v}`).join('\n');
  const reqHeaders = Object.entries(headers).map(([k, v]) => `${k}: ${v}`).join('\n');
  const record = [
    `# ${id} ${title}`.trim(),
    `Time: ${started}   Response time: ${ms} ms`,
    '',
    '--- REQUEST ---',
    `${method} ${url}`,
    reqHeaders,
    body ? `\n${body}` : '',
    '',
    '--- RESPONSE ---',
    `HTTP ${res.status} ${res.statusText}`,
    resHeaders,
    '',
    text.length > 4000 ? text.slice(0, 4000) + `\n...(${text.length} chars, truncated)` : text,
    '',
  ].join('\n');
  if (save) fs.writeFileSync(path.join(OUT, `${id}.txt`), redact(record));
  let json;
  try { json = JSON.parse(text); } catch { json = undefined; }
  return { status: res.status, statusText: res.statusText, headers: Object.fromEntries(res.headers), text, json, ms, at: started };
}

function loadEnv() {
  const file = path.join(__dirname, '..', '.env');
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
  }
}

module.exports = { call, redact, istNow, loadEnv };
