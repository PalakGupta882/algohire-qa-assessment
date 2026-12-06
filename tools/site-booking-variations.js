// Replays the booking request the website sends (captured in DevTools) with variations the UI would not allow.
// Run: node tools/site-booking-variations.js
const { call } = require('./evidence-http');
const SITE = 'https://automationintesting.online';
const H = { 'Content-Type': 'application/json', Accept: 'application/json' };
const base = (o = {}) => ({ roomid: 2, firstname: 'Testa', lastname: 'Probington', depositpaid: false,
  bookingdates: { checkin: '2027-07-10', checkout: '2027-07-12' }, email: 'testa.probington@example.com', phone: '01234567890', ...o });
const cases = [
  ['CMP-01', 'Replay exactly what the UI sends (room 2, 10-12 Jul 2027)', base()],
  ['CMP-02', 'Same room, overlapping dates (11-13 Jul) = double booking', base({ bookingdates: { checkin: '2027-07-11', checkout: '2027-07-13' } })],
  ['CMP-03', 'Checkout before checkin', base({ bookingdates: { checkin: '2027-08-05', checkout: '2027-08-03' } })],
  ['CMP-04', 'Dates in the past (2020)', base({ bookingdates: { checkin: '2020-01-10', checkout: '2020-01-12' } })],
  ['CMP-05', 'depositpaid true (UI always sends false)', base({ depositpaid: true, bookingdates: { checkin: '2027-08-10', checkout: '2027-08-12' } })],
  ['CMP-06', 'Room id that does not exist (999)', base({ roomid: 999, bookingdates: { checkin: '2027-08-20', checkout: '2027-08-22' } })],
  ['CMP-07', 'Phone made of letters, email without @', base({ phone: 'abcdefghijk', email: 'not-an-email', bookingdates: { checkin: '2027-09-01', checkout: '2027-09-03' } })],
  ['CMP-08', 'Same-day checkin and checkout (0 nights)', base({ bookingdates: { checkin: '2027-09-10', checkout: '2027-09-10' } })],
  ['CMP-09', 'Stay of 3 years', base({ bookingdates: { checkin: '2028-01-01', checkout: '2031-01-01' } })],
];
(async () => {
  for (const [id, title, body] of cases) {
    const r = await call({ id, title, method: 'POST', url: `${SITE}/ui-api/booking`, headers: H, body: JSON.stringify(body) });
    console.log(id, r.status, r.ms + 'ms', title, '=>', r.text.slice(0, 220));
  }
})();
