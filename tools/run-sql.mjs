// Runs sql/queries.sql on a real PostgreSQL engine (PGlite = PostgreSQL compiled to WebAssembly)
// and writes every query's output to evidence/sql/query-output.txt.
// Then applies each proposed constraint on its own and records that it is rejected by the bad data.
// Run: npm run sql
import { PGlite } from '@electric-sql/pglite';
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const sql = fs.readFileSync(path.join(root, 'sql', 'queries.sql'), 'utf8');

// Split into statements, remembering the nearest "-- Qn:" / "-- Ann:" label above each one.
const statements = [];
let buf = [], label = '', lastLabel = '';
for (const line of sql.split(/\r?\n/)) {
  const m = line.match(/^--\s*((?:Q|A)\d+b?):\s*(.*)$/);
  if (m) { label = `${m[1]}: ${m[2]}`; continue; }
  if (/^\s*--/.test(line) || (!line.trim() && !buf.length)) continue;
  buf.push(line);
  if (/;\s*$/.test(line)) {
    const text = buf.join('\n');
    const isSelect = /^\s*(SELECT|WITH)/i.test(text);
    statements.push({ text, label: isSelect ? (label === lastLabel ? `${label} (continued)` : label) : '' });
    if (isSelect) lastLabel = label;
    buf = [];
  }
}

function table(rows, fields) {
  if (!rows.length) return '(0 rows)';
  const cols = fields.map((f) => f.name);
  const fmt = (v) => (v === null ? 'NULL' : v instanceof Date ? v.toISOString().replace('T', ' ').replace(/(:00)?\.000Z$/, '').replace(/ 00:00$/, '') : String(v));
  const data = rows.map((r) => cols.map((c) => fmt(r[c])));
  const w = cols.map((c, i) => Math.max(c.length, ...data.map((d) => d[i].length)));
  const line = (cells) => cells.map((c, i) => c.padEnd(w[i])).join(' | ');
  return [line(cols), w.map((n) => '-'.repeat(n)).join('-+-'), ...data.map(line), `(${rows.length} row${rows.length === 1 ? '' : 's'})`].join('\n');
}

const raw = (v) => v; // keep DATE and TIMESTAMP exactly as stored (no time-zone shift)
const db = await PGlite.create({ extensions: { btree_gist }, parsers: { 1082: raw, 1114: raw, 1184: raw } });
const version = (await db.query('SELECT version()')).rows[0].version;
const now = new Date(Date.now() + 5.5 * 3600e3).toISOString().replace('T', ' ').slice(0, 19) + ' IST';
const out = [`# Part 5 query output`, `Engine: ${version} (PGlite, run locally with npm run sql)`, `Run at: ${now}`, `Source: sql/queries.sql`, ''];

for (const s of statements) {
  const res = await db.query(s.text);
  if (s.label) {
    out.push(`=== ${s.label}`, table(res.rows, res.fields), '');
    console.log(`=== ${s.label}\n${table(res.rows, res.fields)}\n`);
  }
}

// Constraint proof: each one must fail on the current data.
const constraints = [...sql.matchAll(/^-- ((?:ALTER TABLE|CREATE UNIQUE INDEX).*?;)\s*--\s*(A\d+)/gm)].map((m) => [m[2], m[1]]);
const gist = sql.match(/-- (ALTER TABLE bookings ADD CONSTRAINT no_double_booking EXCLUDE USING gist)\s*\n--\s*(.*?;)\s*--\s*(A\d+)/);
if (gist) constraints.push([gist[3], `${gist[1]} ${gist[2]}`]);
await db.query('CREATE EXTENSION IF NOT EXISTS btree_gist;');
out.push('=== Constraint check: each proposed constraint applied to the current data (expected: REJECTED)');
for (const [id, ddl] of constraints.sort()) {
  try {
    await db.query('BEGIN');
    await db.query(ddl);
    out.push(`${id}  ACCEPTED (data already satisfies it)  ${ddl}`);
  } catch (e) {
    out.push(`${id}  REJECTED: ${e.message}\n     ${ddl}`);
  } finally {
    await db.query('ROLLBACK');
  }
}
fs.mkdirSync(path.join(root, 'evidence', 'sql'), { recursive: true });
fs.writeFileSync(path.join(root, 'evidence', 'sql', 'query-output.txt'), out.join('\n') + '\n');
console.log(out.slice(out.indexOf('=== Constraint check: each proposed constraint applied to the current data (expected: REJECTED)')).join('\n'));
