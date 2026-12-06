// Runs api/collection.json with Newman. Credentials come from .env / environment variables only.
//   node tools/run-newman.js            -> whole collection, saves evidence/api/newman-run.txt + newman-junit.xml
//   node tools/run-newman.js --chained  -> only folder 01 (the chained flow), output to the console
const newman = require('newman');
const fs = require('fs');
const path = require('path');
const { loadEnv, istNow } = require('./evidence-http');
loadEnv();

const root = path.join(__dirname, '..');
const chained = process.argv.includes('--chained');
if (!process.env.RB_USERNAME || !process.env.RB_PASSWORD) {
  console.error('Set RB_USERNAME and RB_PASSWORD in .env (see .env.example)');
  process.exit(1);
}
const started = istNow();
const outTxt = path.join(root, 'evidence', 'api', 'newman-run.txt');
let log = '';
const origWrite = process.stdout.write.bind(process.stdout);
if (!chained) process.stdout.write = (chunk, ...rest) => { log += chunk; return origWrite(chunk, ...rest); };

newman.run({
  collection: require(path.join(root, 'api', 'collection.json')),
  environment: require(path.join(root, 'api', 'environment.json')),
  envVar: [
    { key: 'rb_username', value: process.env.RB_USERNAME },
    { key: 'rb_password', value: process.env.RB_PASSWORD },
  ],
  folder: chained ? '01 Chained flow: token > create > read > search > update > patch > delete > gone' : undefined,
  reporters: chained ? ['cli'] : ['cli', 'junit'],
  reporter: { junit: { export: path.join(root, 'evidence', 'api', 'newman-junit.xml') }, cli: { noBanner: true } },
  color: chained ? 'on' : 'off',
}, (err, summary) => {
  process.stdout.write = origWrite;
  if (err) { console.error(err); process.exit(1); }
  if (!chained) {
    const header = `# Newman run of api/collection.json\nRun at: ${started} on Windows 11 Home 10.0.26300, Node ${process.version}, newman ${require('newman/package.json').version}\nFolders 02-04 assert correct behaviour: each failure names the bug it proves (report/report.pdf).\n\n`;
    fs.writeFileSync(outTxt, header + log.replace(/\x1b\[[0-9;]*m/g, ''));
    const s = summary.run.stats;
    console.log(`\nSaved ${path.relative(root, outTxt)}: requests ${s.requests.total}, assertions ${s.assertions.total}, failed ${s.assertions.failed}`);
  }
});
