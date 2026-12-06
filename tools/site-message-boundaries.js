// Boundary values for the contact form, sent to the same endpoint the website uses (/ui-api/message).
const { call } = require('./evidence-http');
const URL = 'https://automationintesting.online/ui-api/message';
const H = { 'Content-Type': 'application/json', Accept: 'application/json' };
const msg = (o = {}) => ({ name: 'Testa Probington', email: 'testa.probington@example.com', phone: '01234567890',
  subject: 'Booking enquiry', description: 'Is late check-in possible on arrival day?', ...o });
const cases = [
  ['MSG-01', 'Message 19 chars (below min 20)', msg({ description: 'x'.repeat(19) })],
  ['MSG-02', 'Message 20 chars (min)', msg({ description: 'Twenty chars exactly' })],
  ['MSG-03', 'Message 2001 chars (above max 2000)', msg({ description: 'y'.repeat(2001) })],
  ['MSG-04', 'Subject 4 chars (below min 5)', msg({ subject: 'Stay' })],
  ['MSG-05', 'Phone 10 digits (below min 11)', msg({ phone: '0123456789' })],
  ['MSG-06', 'Phone 22 chars (above max 21)', msg({ phone: '0'.repeat(22) })],
  ['MSG-07', 'Phone of letters, 11 chars', msg({ phone: 'abcdefghijk' })],
  ['MSG-08', 'Name 1 char', msg({ name: 'Q' })],
  ['MSG-09', 'Name 300 chars (no max documented on UI)', msg({ name: 'N'.repeat(300) })],
  ['MSG-10', 'Unicode and apostrophe in name and subject', msg({ name: "Zoë O'Brien-Ünal", subject: 'Café — señor 🙂 check' })],
  ['MSG-11', 'Email with spaces only', msg({ email: '   ' })],
];
(async () => {
  for (const [id, title, body] of cases) {
    const r = await call({ id, title, method: 'POST', url: URL, headers: H, body: JSON.stringify(body) });
    console.log(id, r.status, title, '=>', r.text.slice(0, 200));
  }
})();
