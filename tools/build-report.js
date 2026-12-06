// Builds report/report.pdf from report/report.md (Markdown -> HTML -> PDF with the installed Edge).
// Run: npm run report
const fs = require('fs');
const path = require('path');
const { chromium } = require('../automation/node_modules/@playwright/test');

(async () => {
  const { marked } = await import('marked');
  const root = path.join(__dirname, '..');
  const md = fs.readFileSync(path.join(root, 'report', 'report.md'), 'utf8');
  const body = marked.parse(md, { gfm: true, breaks: true });
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>QA take-home assessment report</title>
<style>
  @page { size: A4; margin: 14mm 12mm 16mm 12mm; }
  body { font-family: "Segoe UI", Arial, sans-serif; font-size: 9.6pt; line-height: 1.42; color: #1d2330; }
  h1 { font-size: 19pt; margin: 0 0 4px; color: #1f3a5f; }
  h2 { font-size: 14pt; color: #1f3a5f; border-bottom: 2px solid #1f3a5f; padding-bottom: 3px; margin-top: 18px; page-break-after: avoid; }
  h2:not(:first-of-type) { page-break-before: always; }
  h3 { font-size: 11pt; margin: 14px 0 4px; color: #23395d; page-break-after: avoid; }
  p { margin: 4px 0 6px; }
  table { border-collapse: collapse; width: 100%; margin: 6px 0 10px; page-break-inside: auto; }
  tr { page-break-inside: avoid; }
  th, td { border: 1px solid #c9d1de; padding: 3px 5px; vertical-align: top; text-align: left; }
  th { background: #eef2f8; }
  code { font-family: Consolas, monospace; font-size: 8.6pt; background: #f3f5f9; padding: 0 2px; border-radius: 2px; }
  pre { background: #f3f5f9; border: 1px solid #dde3ec; padding: 6px 8px; font-size: 8.2pt; line-height: 1.3; white-space: pre-wrap; page-break-inside: avoid; }
  pre code { background: none; padding: 0; }
  hr { border: none; border-top: 1px solid #c9d1de; margin: 12px 0; }
  ul, ol { margin: 4px 0 6px 18px; padding: 0; }
  li { margin: 1px 0; }
  h3 + p, h3 + p + p { page-break-inside: avoid; }
  img { max-width: 100%; max-height: 330px; border: 1px solid #c9d1de; display: block; margin: 4px 0 12px; }
</style></head><body>${body}</body></html>`;
  const htmlPath = path.join(root, 'report', 'report.html');
  fs.writeFileSync(htmlPath, html);
  const browser = await chromium.launch({ channel: 'msedge' });
  const page = await browser.newPage();
  await page.goto('file:///' + htmlPath.replace(/\\/g, '/'));
  await page.pdf({
    path: path.join(root, 'report', 'report.pdf'), format: 'A4', printBackground: true,
    displayHeaderFooter: true, headerTemplate: '<span></span>',
    footerTemplate: '<div style="font-size:7pt;width:100%;text-align:center;color:#777">QA take-home assessment · page <span class="pageNumber"></span> of <span class="totalPages"></span></div>',
    margin: { top: '14mm', bottom: '16mm', left: '12mm', right: '12mm' },
  });
  await browser.close();
  if (!process.env.KEEP_HTML) fs.unlinkSync(htmlPath);
  console.log('report/report.pdf written');
})();
