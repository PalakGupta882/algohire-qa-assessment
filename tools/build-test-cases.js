// Builds test-cases/test-cases.xlsx and test-cases/test-cases.csv from the table below. Run: npm run cases
const ExcelJS = require('exceljs');
const fs = require('fs');
const path = require('path');

const SITE = 'automationintesting.online';
const G = 'Guest: Testa Probington, testa.probington@example.com, 01234567890 (made-up)';
// [id, area, title, preconditions, steps, data, expected, priority, type, layer, automateFirst, result]
const T = [
  // ---------- UI (5) ----------
  ['TC-UI01', 'Home / rooms', 'Every room returned by the API is shown as a card with image, type, features, price and Book now',
    'At least 4 rooms exist (GET /ui-api/room)', '1. Open the home page\n2. Compare the "Our Rooms" cards with GET /ui-api/room', 'Rooms as returned by the API',
    'One card per room, each showing the API type, features and price per night', 'P1', 'Positive', 'UI', '', 'FAIL 05-Dec: 5 rooms in API, 3 cards shown (BUG-01, evidence/web/WEB-02*)'],
  ['TC-UI02', 'Layout', 'Home and reservation pages work at mobile width (390 px)',
    'None', '1. Open home at 390x844 (iPhone 13)\n2. Check for horizontal scroll\n3. Open the menu button\n4. Open /reservation/1', 'Viewport 390x844',
    'No horizontal scroll; nav collapses into a working menu; booking panel and price summary readable', 'P2', 'Positive', 'UI', '', 'PASS 05-Dec (evidence/web/WEB-07*). Note: booking panel sits below all policies'],
  ['TC-UI03', 'Reservation page', 'Unknown or deleted room shows a clear "not found" state',
    'Room id 4 does not exist', '1. Open /reservation/4?checkin=2027-10-01&checkout=2027-10-03\n2. Wait 30 s', 'Room id of a deleted room',
    'Friendly "room not available" message with a link home within 5 s', 'P2', 'Negative', 'UI', '', 'FAIL 05-Dec: spinner forever, no header or way back (BUG-03, WEB-05)'],
  ['TC-UI04', 'Home / rooms', 'Room card with an unreachable image still looks complete and is distinguishable',
    'A room whose image URL does not load', '1. Check Availability for dates where that room is free\n2. Look at its card', 'Room 8473 (image on an external host)',
    'Placeholder image; card shows room name/number so two "Single" rooms can be told apart', 'P3', 'Edge', 'UI', '', 'FAIL 05-Dec: broken image, two identical "Single" cards (S1-6). Cause found 06-Dec: admin create form saves a hard-coded external image (S2-9)'],
  ['TC-UI05', 'Reservation calendar', 'Calendar opens on the month of the chosen check-in and marks booked nights',
    'Room 1 has a booking today', '1. Open /reservation/1?checkin=2029-05-01&checkout=2029-05-03\n2. Look at the calendar', 'Stay 1-3 May 2029',
    'Calendar shows May 2029 with the chosen nights highlighted; booked nights say "Unavailable"', 'P2', 'Positive', 'UI', '', 'FAIL 05-Dec: opens on December 2026 (WEB-07-mobile-reservation.png)'],

  // ---------- UX (5) ----------
  ['TC-UX01', 'Booking form', 'Empty booking form shows validation errors and creates nothing',
    'Reservation page open, Reserve Now clicked once', '1. Leave all fields empty\n2. Click Reserve Now', 'All fields empty',
    'POST /ui-api/booking returns 400; error list shown; no confirmation; guest stays on the form and can retry', 'P1', 'Negative', 'UX', 'YES', 'PASS 05-Dec (automated: automation/tests/booking.spec.js)'],
  ['TC-UX02', 'Booking form', 'Each validation error names its field and sits next to it',
    'As TC-UX01', '1. Submit empty form\n2. Read each message', 'All fields empty',
    'Messages like "Email is required", next to the field, same wording as the contact form', 'P2', 'Negative', 'UX', '', 'FAIL 05-Dec: "must not be empty" x2, no field names, random order (BUG-12, WEB-08)'],
  ['TC-UX03', 'Contact form', 'Valid message gives a clear thank-you naming the guest and subject',
    'None', '1. Fill all contact fields\n2. Submit', `${G}; subject "Booking enquiry"; message 40 chars`,
    'Thank-you panel with the name and subject; form replaced so it is not sent twice', 'P2', 'Positive', 'UX', '', 'PASS 05-Dec (session 3)'],
  ['TC-UX04', 'Contact form', 'Server failure on submit is shown to the guest quickly',
    'None', '1. Enter a 256+ character name, valid other fields\n2. Submit\n3. Watch the page for 30 s', 'Name of 296 characters',
    'Within 5 s: visible error ("Name is too long, max 255"), Submit disabled while sending, typed data kept', 'P2', 'Negative', 'UX', '', 'FAIL 05-Dec: request hangs ~20 s then 500; page shows nothing (BUG-11, WEB-04 gif)'],
  ['TC-UX05', 'Booking confirmation', 'Confirmation gives the guest a reference, room, dates and total paid/owed',
    'Successful booking', '1. Complete TC-F03\n2. Read the confirmation panel', G,
    'Booking reference, room, dates and total (£240 for 2 nights in room 1)', 'P2', 'Positive', 'UX', '', 'FAIL 05-Dec: dates only (WEB-03); total is never stored (BUG-16)'],

  // ---------- Functional (12) ----------
  ['TC-F01', 'Availability', 'Check Availability lists free rooms and Book now carries the dates',
    'None', '1. Home > set Check In / Check Out\n2. Check Availability\n3. Click Book now on a room', 'Far-future 2-night stay',
    'Rooms free for the dates are listed; reservation URL and price summary use the chosen dates', 'P1', 'Positive', 'Functional', '', 'PASS 05-Dec (session 1), apart from BUG-01'],
  ['TC-F02', 'Availability', 'Rooms booked on the chosen dates are not offered',
    'Room 1 and room 3 are booked tonight', '1. Check Availability for today > tomorrow', 'Today and tomorrow (defaults)',
    'Room 1 and room 3 not listed; free rooms listed', 'P1', 'Positive', 'Functional', '', 'PASS 05-Dec: Double + 2 others shown, booked rooms hidden'],
  ['TC-F03', 'Booking', 'Guest books a room; price summary and confirmation agree with the API',
    'Room 1 free for the dates', '1. Open /reservation/1 with dates\n2. Reserve Now\n3. Check price summary\n4. Fill form, Reserve Now', `${G}; random 2-night stay in 2029-30`,
    'Summary = 2 x room price + £25 cleaning + £15 service; POST returns 201 with same room/dates; "Booking Confirmed" with the dates', 'P0', 'Positive', 'Functional', 'YES', 'PASS 05-Dec (automated)'],
  ['TC-F04', 'Booking', 'Booked nights become unavailable everywhere',
    'TC-F03 just booked room 1', '1. Reopen /reservation/1 for the same dates\n2. Check Availability for the same dates', 'Dates from TC-F03',
    'Calendar shows the nights "Unavailable"; room 1 not offered for those dates', 'P0', 'Positive', 'Functional', '', 'Not run'],
  ['TC-F05', 'Booking rules', 'Overlapping booking for the same room is rejected',
    'Room 2 booked 10-12 Jul 2027', '1. Book room 2 for 11-13 Jul 2027', G,
    'Rejected with a clear "room not available for these dates" message; no second booking', 'P0', 'Negative', 'Functional', 'YES', 'PASS 05-Dec via API: 409 (evidence/compare/CMP-02); message is generic'],
  ['TC-F06', 'Booking rules', 'Checkout before check-in is rejected with a validation message',
    'None', '1. Send the website booking request with checkout before checkin', 'checkin 2027-08-05, checkout 2027-08-03',
    '400 with "Checkout must be after check-in"', 'P1', 'Negative', 'Functional', '', 'PARTIAL 05-Dec: rejected, but 409 "Failed to create booking" (CMP-03)'],
  ['TC-F07', 'Admin login', 'Admin login: valid credentials open the admin area; wrong password is refused',
    'Credentials from SITE_ADMIN_* env vars', '1. /admin, valid login\n2. Logout\n3. Login with a wrong password', 'Wrong password "wrong-pass"',
    'Valid: rooms page; wrong: error message, no token cookie, 401', 'P0', 'Positive', 'Functional', '', 'PARTIAL: API wrong password gives 403 (PERM-07); admin pages reached after API login 06-Dec; logout leaves the token valid (BUG-17)'],
  ['TC-F08', 'Admin rooms', 'Admin creates a room and it is published to the room API',
    'Logged in as admin', '1. Create room: number, Family, accessible, £120, WiFi+TV\n2. GET /ui-api/room', 'Room "Q<4 digits>", £120',
    'Room in admin list and in /ui-api/room with the same fields', 'P1', 'Positive', 'Functional', 'YES', 'PASS 05-Dec via admin API (ADM-01, ADM-02) and 06-Dec via the admin page (evidence/admin-ui/rooms.txt)'],
  ['TC-F09', 'Admin rooms', 'Admin edits a room price and the public room shows it',
    'Room from TC-F08', '1. Change price £120 > £95\n2. Open the room on the public side', '£95',
    'Public room and price summary use £95', 'P1', 'Positive', 'Functional', '', 'PASS 05-Dec via admin API (ADM-06, ADM-07) and 06-Dec via the admin page'],
  ['TC-F10', 'Admin rooms', 'Room numbers must be unique',
    'Room "Q3879" exists', '1. Create another room with number "Q3879"', 'Duplicate number',
    'Rejected: "Room number already exists"', 'P1', 'Negative', 'Functional', '', 'FAIL: second room created via API 05-Dec (ADM-03) and via the admin page 06-Dec, no warning (S2B-rooms-d); same problem in the data (BUG-14)'],
  ['TC-F11', 'Admin rooms', 'Deleting a room that has future bookings is blocked or handled',
    'Room with a booking 1-3 Oct 2027', '1. Delete the room\n2. Look up the booking\n3. Open the room page', 'Booking made via the website',
    'Delete blocked with a warning (or bookings moved/cancelled and the guest told)', 'P1', 'Negative', 'Functional', 'YES', 'FAIL 05-Dec: room deleted, booking left pointing to it, room page spins (BUG-03)'],
  ['TC-F12', 'Admin messages', 'New contact message shows as unread; opening it marks it read',
    'Logged in as admin', '1. Send a contact message\n2. Admin > Messages\n3. Open it', 'Message from TC-UX03',
    'Appears bold/unread with count +1; after opening, count -1 and message shown in full', 'P1', 'Positive', 'Functional', '', 'PASS 06-Dec: unread row bold, badge 4 > 3 after opening (evidence/admin-ui/messages.txt)'],

  // ---------- Negative and edge (7) ----------
  ['TC-N01', 'Booking form', 'First and last name length boundaries',
    'Reservation form open', '1. Try 2, 3, 18, 19 chars for first name\n2. Try 2, 3, 30, 31 for last name', 'e.g. "Ab", "Abc", 18 x "a", 19 x "a"',
    'Below min and above max rejected with a named message; limits accepted', 'P2', 'Edge', 'Negative and edge', '', 'Not run'],
  ['TC-N02', 'Booking + contact', 'Phone number length and format',
    'None', '1. Submit phone with 10, 11, 21, 22 chars\n2. Submit 11 letters', '"0123456789", "01234567890", 21 x "0", 22 x "0", "abcdefghijk"',
    '10 and 22 rejected; 11 and 21 accepted; letters rejected', 'P2', 'Negative', 'Negative and edge', '', 'FAIL 05-Dec: lengths OK, letters accepted (MSG-05..07, CMP-10)'],
  ['TC-N03', 'Contact form', 'Message length boundaries 20-2000',
    'None', '1. Send messages of 19, 20, 2000, 2001 chars', '19/20/2000/2001 characters',
    '19 and 2001 rejected with the length message; 20 and 2000 accepted', 'P2', 'Edge', 'Negative and edge', 'YES', 'PASS 05-Dec (evidence/web/messages/MSG-01..03)'],
  ['TC-N04', 'Contact form', 'Very long name is limited with a clear message',
    'None', '1. Send name of 255, then 256 chars', '255 x "N", 256 x "N"',
    '255 accepted; 256 rejected with 400 "Name max 255" (UI limits input)', 'P2', 'Edge', 'Negative and edge', '', 'FAIL 05-Dec: 256 gives 500 "Failed to create message" (MSG-12/13, BUG-11)'],
  ['TC-N05', 'Contact form', 'Unicode, apostrophes and emoji are kept as typed',
    'None', '1. Send name "Zoë O\'Brien-Ünal", subject with "é — 🙂"\n2. View it in admin', 'Unicode text',
    'Saved and shown exactly as typed in admin', 'P2', 'Edge', 'Negative and edge', '', 'PASS: accepted 05-Dec (MSG-10); shown exactly as typed in admin 06-Dec (S2B-messages-b-open-unicode.png)'],
  ['TC-N06', 'Booking', 'Double-click on Reserve Now creates one booking',
    'Filled valid booking form', '1. Double-click Reserve Now\n2. Check admin bookings for the room', G,
    'Exactly one booking; button disabled after first click; no error shown after success', 'P1', 'Edge', 'Negative and edge', '', 'Not run'],
  ['TC-N07', 'Booking rules', 'Past dates and absurd stays cannot be booked',
    'None', '1. Open /reservation/2?checkin=2020-01-10&checkout=2020-01-12 and book\n2. Try a 3-year stay', '2020 dates; 2028-01-01 to 2031-01-01',
    'Both rejected ("dates must be in the future", "max stay N nights")', 'P1', 'Negative', 'Negative and edge', '', 'FAIL 05-Dec via website API: both 201 (CMP-04, CMP-09, BUG-04)'],

  // ---------- Integration (3) ----------
  ['TC-I01', 'UI vs API', 'Check Availability shows every room the API says is free',
    'More than 3 rooms free (test creates a 4th room via admin API)', '1. Set far-future dates\n2. Check Availability\n3. Compare rendered "Book now" links with the /ui-api/room response the page received', 'Random 2029-30 stay',
    'Card count = rooms in the API response', 'P0', 'Positive', 'Integration', 'YES', 'FAIL 05-Dec (automated, expected-fail on BUG-01: 5 vs 3)'],
  ['TC-I02', 'Admin to public', 'A room created in admin can be found and booked on the public site',
    'Admin creates room (TC-F08)', '1. Open home\n2. Check Availability for free dates\n3. Look for the new room', 'Room from TC-F08',
    'New room listed and bookable', 'P1', 'Positive', 'Integration', '', 'FAIL: in API, never on the page (BUG-01); repeated from the admin page 06-Dec (S2B-rooms-e)'],
  ['TC-I03', 'UI vs API vs admin', 'The total the guest saw is stored with the booking and visible to admin',
    'TC-F03 booking', '1. Note the price summary total\n2. Capture POST /ui-api/booking\n3. Admin GET /api/booking?roomid=1', 'Total £240',
    'Booking record holds £240 (or nights + rate) and admin sees it', 'P1', 'Positive', 'Integration', '', 'FAIL 06-Dec: no price stored; admin shows 200 vs guest £240, then 300 after a room price change (BUG-16)'],

  // ---------- Non-functional (3) ----------
  ['TC-NF01', 'Accessibility', 'Images, fields and icon links are usable with a screen reader (WCAG 2.2 A)',
    'None', '1. Inspect alt text of room images\n2. Check label links of all inputs\n3. Check names of icon links/buttons\n4. Tab through the booking form', 'Home and reservation pages',
    'Correct alt per room; every field labelled; every icon link named; logical tab order', 'P2', 'Non-functional', 'Non-functional', '', 'FAIL 05-Dec (BUG-13, WEB-09)'],
  ['TC-NF02', 'Security basics', 'Guest personal data is only readable after admin login',
    'A contact message exists', '1. GET /api/message and /api/message/{id} with no cookie\n2. PUT .../read and DELETE with no cookie', 'Made-up message "Privacy Probe"',
    'All return 401/403; no names, emails or phones', 'P0', 'Negative', 'Non-functional', 'YES', 'FAIL 05-Dec: reads open, writes protected (BUG-02, PERM-09..13); 06-Dec: token still valid after logout (BUG-17)'],
  ['TC-NF03', 'Performance (perceived)', 'Pages and form submits respond fast enough',
    'Normal network', '1. Time home load and room list\n2. Time booking and contact submits', 'DevTools Network timings',
    'Room list < 2 s; submit result or error < 5 s', 'P2', 'Non-functional', 'Non-functional', '', 'PARTIAL 05-Dec: room list 0.56 s; failed contact submit took 20+ s (BUG-11)'],
];

const automateWhy = {
  'TC-F03': 'Main revenue path (P0); stable; checks UI price against API. Automated.',
  'TC-I01': 'Guards BUG-01 (rooms hidden from guests); compares the page with the API response it received. Automated.',
  'TC-UX01': 'Cheap, stable guard on the booking validation contract. Automated.',
  'TC-F05': 'Double booking is the costliest business failure; deterministic at API level with its own data.',
  'TC-NF02': 'Privacy regression check: 2 API calls, no UI, catches BUG-02 coming back.',
  'TC-F11': 'State bug across admin and public; API setup/teardown makes it fast and repeatable.',
  'TC-F08': 'Admin-to-public contract that every room change depends on; API level, seconds to run.',
  'TC-N03': 'Data-driven boundary table (19/20/2000/2001); rules drift easily, machines check them best.',
};

(async () => {
  const header = ['ID', 'Area', 'Title', 'Preconditions', 'Steps', 'Test data', 'Expected result', 'Priority', 'Type', 'Layer', 'Automate first', 'Result (run 05-Dec-2026, evidence)'];
  const rows = T.map((r) => [...r.slice(0, 10), r[10] === 'YES' ? `YES: ${automateWhy[r[0]]}` : '', r[11]]);

  // sanity checks against the brief
  const count = (layer) => T.filter((r) => r[9] === layer).length;
  const min = { UI: 5, UX: 5, Functional: 12, 'Negative and edge': 7, Integration: 3, 'Non-functional': 3 };
  for (const [k, v] of Object.entries(min)) if (count(k) < v) throw new Error(`${k}: ${count(k)} < ${v}`);
  if (T.length !== 35) throw new Error(`expected 35 test cases, got ${T.length}`);
  if (T.filter((r) => r[10] === 'YES').length !== 8) throw new Error('need exactly 8 automate-first');

  const wb = new ExcelJS.Workbook();
  wb.creator = 'QA assessment';
  const ws = wb.addWorksheet('Test cases', { views: [{ state: 'frozen', ySplit: 1 }] });
  ws.addRow(header);
  rows.forEach((r) => ws.addRow(r));
  const widths = [10, 16, 40, 28, 44, 30, 44, 9, 13, 16, 40, 44];
  ws.columns.forEach((c, i) => { c.width = widths[i]; });
  ws.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  ws.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F3A5F' } };
  ws.autoFilter = { from: 'A1', to: 'L1' };
  ws.eachRow((row, n) => {
    row.alignment = { wrapText: true, vertical: 'top' };
    if (n === 1) return;
    const res = String(row.getCell(12).value);
    const fill = res.startsWith('PASS') ? 'FFE6F4EA' : res.startsWith('FAIL') ? 'FFFDE7E7' : res.startsWith('PARTIAL') ? 'FFFFF4E0' : null;
    if (fill) row.getCell(12).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: fill } };
    if (String(row.getCell(11).value).startsWith('YES')) row.getCell(11).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE8F0FE' } };
  });

  const ws2 = wb.addWorksheet('Automate first');
  ws2.addRow(['ID', 'Title', 'Why automate it first', 'Status']).font = { bold: true };
  for (const r of T.filter((x) => x[10] === 'YES')) {
    const done = ['TC-F03', 'TC-I01', 'TC-UX01'].includes(r[0]) ? 'Automated (Playwright, automation/)' : 'Next (API level)';
    ws2.addRow([r[0], r[2], automateWhy[r[0]], done]);
  }
  ws2.columns = [{ width: 10 }, { width: 50 }, { width: 70 }, { width: 34 }];
  ws2.eachRow((row) => { row.alignment = { wrapText: true, vertical: 'top' }; });

  const ws3 = wb.addWorksheet('Coverage');
  ws3.addRow(['Layer', 'Minimum', 'Written', 'Pass', 'Fail', 'Partial', 'Not run']).font = { bold: true };
  for (const [k, v] of Object.entries(min)) {
    const rs = T.filter((r) => r[9] === k).map((r) => r[11]);
    ws3.addRow([k, v, rs.length, rs.filter((x) => x.startsWith('PASS')).length, rs.filter((x) => x.startsWith('FAIL')).length, rs.filter((x) => x.startsWith('PARTIAL')).length, rs.filter((x) => x.startsWith('Not run')).length]);
  }
  ws3.addRow(['Total', 35, T.length]);
  ws3.addRow([]);
  ws3.addRow([`Environment: ${SITE} (public, shared, resets regularly); Microsoft Edge 158 / Windows 11 Home; run 05-Dec-2026 IST`]);
  ws3.columns = [{ width: 22 }, { width: 10 }, { width: 10 }, { width: 8 }, { width: 8 }, { width: 9 }, { width: 9 }];

  const dir = path.join(__dirname, '..', 'test-cases');
  fs.mkdirSync(dir, { recursive: true });
  await wb.xlsx.writeFile(path.join(dir, 'test-cases.xlsx'));
  const csv = [header, ...rows].map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\r\n');
  fs.writeFileSync(path.join(dir, 'test-cases.csv'), '﻿' + csv);
  const res = (p) => T.filter((r) => r[11].startsWith(p)).length;
  console.log(`35 test cases written. Pass ${res('PASS')}, Fail ${res('FAIL')}, Partial ${res('PARTIAL')}, Not run ${res('Not run')}`);
})();
