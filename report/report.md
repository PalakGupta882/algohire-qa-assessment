# QA take-home assessment report

**Shady Meadows B&B website · Restful-booker API · booking data audit**
Candidate: Palak Gupta · Algohire QA Engineer · Testing done 5–6 Dec 2026 (IST) · Repository: https://github.com/PalakGupta882/algohire-qa-assessment

| Item | Value |
|---|---|
| Website | Live public site `automationintesting.online` (restful-booker-platform v2.2, per footer). Not run locally. |
| API | `restful-booker.herokuapp.com` (docs: `/apidoc/index.html`) |
| Database | Provided script on PostgreSQL 19 (PGlite 0.6.1, run with `npm run sql`); same file runs on dbfiddle.uk |
| Browser | Microsoft Edge 158.0.4370.45 (Chromium), also headless Edge 158 via Playwright 1.61.1 (admin pages, 6 Dec 08:41–08:47 IST) |
| OS / device | Windows 11 Home 10.0.26300 · HP Laptop 15-fd0xxx, 16 GB RAM · 1528x698 viewport; mobile checks at 390x844 |
| Tools | Edge DevTools / page network capture, Node 24 scripts (every request saved to `evidence/`), Postman collection run with Newman 6.2.3, Playwright |
| Test data | Made-up only: "Testa Probington", `@example.com`, `01234567890`. Every record I created was deleted afterwards where the API allowed it. |
| Request volume | About 200 API requests in total across both services; no load testing or security attacks. |

Severity: **S1** critical (money, privacy, data loss) · **S2** major (core flow wrong) · **S3** minor · **S4** cosmetic.
Priority: **P1** fix before next release · **P2** next sprint · **P3** backlog.

---

## Part 1 · Product brief

**What it is.** A one-property bed-and-breakfast site. Guests browse rooms, check availability, book and send messages; the owner manages rooms, bookings, messages and branding in `/admin`. The front end is Next.js; the browser calls a `/ui-api/*` proxy that forwards to back-end services (`/api/room`, `/booking`, `/message`, `/auth`, `/report`, `/branding`). Data resets regularly and is shared with other testers.

**Who uses it**

| User | Main goals | What hurts them |
|---|---|---|
| Guest planning a stay | Find a free room for my dates, see the full price, book in a minute, get proof | Wrong availability, hidden rooms, unclear errors, no confirmation reference |
| Guest with a question or access needs | Ask before booking (parking, late check-in); know if a room is accessible; use a screen reader or a phone | Contact form failing silently, unlabelled fields, wrong alt text |
| Owner / admin | Keep rooms and prices right, see who arrives when, answer messages, avoid double bookings and lost money | Rooms that never appear publicly, bookings without a price, orphaned bookings |
| Integrations (channel partner, finance, the separate Restful-booker booking API) | Create and read bookings by API with predictable rules and status codes | Silent data changes, 200 on errors, docs that do not match |

**Core flows**

```
GUEST    Home --(dates)--> Check Availability --> room cards --Book now--> /reservation/{id}?checkin&checkout
         --> calendar + price summary (nights x price + £25 cleaning + £15 service) --> Reserve Now
         --> form (first, last, email, phone) --POST /ui-api/booking--> "Booking Confirmed" (dates)
GUEST    Home > Contact form (name, email, phone, subject, message) --POST /ui-api/message--> thank-you panel
ADMIN    /admin login --> Rooms (create / edit / delete, price, type, accessible, features)
         --> Report (calendar of bookings) --> Messages (unread count, open = mark read) --> Branding (name, address, map)
```

**Top 5 risks, ranked**

| # | Risk | Why it ranks here |
|---|---|---|
| 1 | Two guests sold the same room-night, or availability shown wrong | Hurts a guest on arrival, refunds and reviews; hardest to undo. The data audit found exactly this (BUG-14). |
| 2 | Guest personal data visible without login | Legal exposure (UK GDPR / India DPDP) and trust, at zero effort for an attacker (BUG-02). |
| 3 | Booking record wrong: price not stored, deposit flag set by the guest, booking pointing at a deleted room | Owner cannot charge or honour the stay correctly; disputes (BUG-03, BUG-04, BUG-16, BUG-15). |
| 4 | Rooms or admin changes not reaching guests | Silent lost revenue: nobody notices a room that is never shown (BUG-01). |
| 5 | Guest cannot finish booking or contact: unclear errors, silent failures, accessibility gaps | Abandonment; excludes screen-reader users (BUG-11, BUG-12, BUG-13). |

**Assumptions:** one property; prices are GBP per night plus fixed £25 cleaning and £15 service per stay; the checkout day is free; admin is the only staff role; there is no card payment, `depositpaid` is a flag; the Restful-booker API is a sibling booking service with the same fields, not the website's back end.

**Questions for the product owner**
1. Is the home page meant to show only 3 "featured" rooms, or every room? (BUG-01)
2. Should the quoted total be stored with the booking and shown to admin? (BUG-16)
3. Rules for dates: past dates, same-day, minimum and maximum stay? (CMP-04, CMP-09)
4. Every room says "Max 2 Guests", even Family. Is capacity a missing field?
5. Can an admin delete a room with future bookings, and what should happen to those guests? (BUG-03)
6. Which phone formats are valid? UK is 11 digits; the data audit has 10-digit Indian numbers.
7. Who may read guest messages, and how long are they kept? (BUG-02)

---

## Part 2 · Exploratory testing

Three charters, run on 5 Dec 2026. Times are the real clock times of each run. Notes are numbered so bugs and test cases can refer to them.

### Session 1 · Guest booking journey, screen vs API (DevTools)
**Charter:** Explore the guest path from room list to confirmation with network capture on, using **SFDIPOT (Data, Interfaces)** and a *consistency oracle* (what the screen shows vs what the API returned), to discover data the two disagree on.
**Time:** 19:00–19:06 IST (planned box 45 min; real clock times shown). **Area:** home, availability, reservation page, booking form.

| Note | What I tried | What I saw |
|---|---|---|
| S1-1 | Loaded home, read network | Rooms come from `GET /ui-api/room` after load (HTML is a cached shell: `Cache-Control: s-maxage=31536000`, `x-nextjs-cache: HIT`). First suspicion was caching; ruled out because the call is client-side (`WEB-01`). |
| S1-2 | Compared cards with `/ui-api/room` | API: 5 rooms. Page: 3 cards. **Surprise.** Repeated with dates far in the future: API says 5 free, page shows 3 (`WEB-02`). → **BUG-01** |
| S1-3 | Check Availability for tonight | `GET /ui-api/room?checkin=2026-12-05&checkout=2026-12-06`; booked rooms 1 and 3 correctly hidden (TC-F02 pass). |
| S1-4 | Reservation page, price summary | `£100 x 2 nights £200 + £25 + £15 = £240`, matches `/ui-api/room/1` price (TC-F03 pass). Calendar opens on Dec 2026 although the stay is in June 2027 / May 2029 (TC-UI05). |
| S1-5 | Submitted empty form, then valid form | Captured both `POST /ui-api/booking` bodies (`CMP-00`). Errors have no field names (**BUG-12**). The request has **no price** and `depositpaid:false` is hard-coded (**BUG-16**, BUG-04). |
| S1-6 | Read the room cards for rooms 4 and 5 | External image does not load: broken image with alt "Single Room"; both cards read "Single · £137"; no room number to tell them apart (TC-UI04, screenshot not kept). |
| S1-7 | Replayed the captured request with variations (see Part 4) | Past dates, `depositpaid:true`, room 999, 3-year stay, letters in phone all **accepted** (**BUG-04**). Double booking correctly refused (409). |
| S1-8 | Read similar-room cards | Every room, Family included, shows "2 Guests" (question 4). |

**Questions raised:** featured-3 by design? Where is the price stored? Why 409 for invalid dates? **Covered:** home, availability, reservation, booking form, booking API. **Skipped on purpose:** branding, map, cookie and privacy pages (low risk); multi-browser (time).

### Session 2 · Admin area: room and booking state changes
**Charter:** Explore admin room management through its full life cycle (create, book, edit, delete) with **state-based testing** and the **saboteur tour**, to discover changes that leave bookings or the public site inconsistent.
**Time:** Part A 5 Dec 19:13–19:19 IST through the admin API (`evidence/admin/`, `evidence/web/permissions/`). Part B 6 Dec 08:41–08:47 IST through the admin pages, in Playwright (headless Edge 158), signed in by the login API with the demo credentials from `.env` (`evidence/admin-ui/`; each step logs the page's API calls).

**Part A · admin API**

| Note | What I tried | What I saw |
|---|---|---|
| S2-1 | Admin endpoints without a login | Writes refused (403). **Reads of messages are open:** `GET /api/message/{id}` returns name, email, phone and text (`PERM-09..11`). → **BUG-02** |
| S2-2 | Create room "Q3879", £120 | 201; appears in `/ui-api/room` (TC-F08 pass) but never on the home page (BUG-01, TC-I02). |
| S2-3 | Create a 2nd room with the same number | **201, accepted** (`ADM-03`). Same defect as the data audit's room "101" (BUG-14). |
| S2-4 | Create a room priced 0 | 400 (good) but the message leaks Java internals: `Validation failed for argument [0] in public org.springframework...` (`ADM-04`). |
| S2-5 | Guest books the room, admin edits price £120 → £95 | Public price updates (TC-F09 pass). Booking has no price, so what the guest agreed to is lost (**BUG-16**, `ADM-08`). |
| S2-6 | Admin deletes the room that has a future booking | 202; booking still exists with `roomid` of a deleted room (`ADM-09/10`); public room page spins forever (`WEB-05`). → **BUG-03** |
| S2-7 | Admin booking record | Has no email or phone in the response, so admin cannot contact the guest from it (question for PO). |
| S2-8 | Opened `/admin` and `/admin/rooms` while logged out | Redirects to the login form (good), but the header shows a **Logout** button to a user who is not logged in (`WEB-10`, 6 Dec 08:23 IST). Minor UI state issue. |

**Part B · admin pages**

| Note | What I tried | What I saw |
|---|---|---|
| S2-9 | Mapped Rooms, Report, Messages, Branding | The create-room form has number, type, accessible, price, features, but **no image or description**. The page sends a hard-coded image `https://www.mwtestconsultancy.co.uk/img/room1.jpg` (does not load) and "Please enter a description for this room", so every room an admin creates shows a broken image and placeholder text to guests. This is the root cause of S1-6 (TC-UI04). |
| S2-10 | Create with empty number and price, then price "abc" | Only "Failed to create room": no field named, no check before sending (`S2B-rooms-a/b`). → **BUG-18** |
| S2-11 | Same room number twice | Accepted with no warning: two "U1157" rows (`S2B-rooms-d`). Confirms the cause of BUG-14 in the UI. |
| S2-12 | Public home after creating rooms | 3 cards; `/ui-api/room` has 5 (`S2B-rooms-e`): BUG-01 seen from the admin side (TC-I02). |
| S2-13 | Delete a room with the "x" icon | One click deletes: no confirmation, no undo (`S2B-rooms-g`). With BUG-03 a misclick orphans bookings. → **BUG-18** |
| S2-14 | Guest books 2 nights in a £100 room; admin opens the room page; then room price → £150 | Booking row shows Price **200** (guest was shown £240); after the price change the same booking shows **300** (`S2B-bookings2-a/b`). → **BUG-16** |
| S2-15 | Edit that booking to checkout before checkin | `PUT /ui-api/booking` → 409 "Failed to update booking"; the page shows nothing and stays in edit mode, so the admin cannot tell it failed (`S2B-editdates`). Edit mode shows Price 100 where view mode showed 200; "Deposit paid?" is a free-text box. → **BUG-18** |
| S2-16 | Messages: Unicode name and emoji subject; open one; 255-character name | Unicode shown correctly; opening marks it read and the badge drops 4 → 3 (TC-N05, TC-F12 pass). The 255-char name does not wrap: it covers the subject and the delete icon and widens the page to 2642 px (`S2B-messages-a-list.png`). → **BUG-11** |
| S2-17 | Logout, then reuse the old token | Logout clears the cookie and goes home, but the **old token still works** (`GET /api/booking` 200, validate 200). The token cookie is not HttpOnly and not Secure (`session.txt`). → **BUG-17** |
| S2-18 | Watched the inbox after test bookings | Every website booking also adds a message "You have a new booking!" from the guest: notifications are mixed into guest messages (question for PO). |

**Covered:** rooms CRUD (API and pages), room-page bookings and edit, messages read/delete, logout and session, permissions. **Skipped:** branding edits (would change the shared site for everyone); Report calendar beyond a load check (the month was empty after a data reset).

### Session 3 · Contact form, input boundaries, accessibility, mobile
**Charter:** Explore the contact and booking forms with **boundary value analysis** and the **"long text and odd characters" tour**, then a WCAG level-A and mobile pass, to discover input handling and feedback gaps.
**Time:** 19:06–19:12 and 19:20–19:25 IST.

| Note | What I tried | What I saw |
|---|---|---|
| S3-1 | Empty contact form | 8 messages, two per field, random order, not next to fields; different wording from the booking form (BUG-12). |
| S3-2 | Boundaries on `/ui-api/message` | Message 19/2001 rejected, 20 accepted; subject 4 rejected; phone 10/22 rejected (TC-N03 pass). **Phone "abcdefghijk" accepted** (TC-N02). |
| S3-3 | Name length | 255 → 200, **256 → 500 "Failed to create message"** (`MSG-12/13`): a DB column limit with no validation. |
| S3-4 | Same in the UI with a 296-char name | Request hangs ~20 s, ends 500; **page shows nothing**, Submit stays active (`WEB-04` GIF). → **BUG-11** |
| S3-5 | Unicode name "Zoë O'Brien-Ünal", emoji subject | Accepted (TC-N05, admin display not checked). |
| S3-6 | DOM accessibility checks | Double and Suite images have alt "Single Room"; Check In/Out and Message have no linked label; 3 social links and the menu button have no name; H1 jumps to H3 (`WEB-09`). → **BUG-13** |
| S3-7 | 390 px mobile | No horizontal scroll, menu works (TC-UI02 pass); booking panel is below all the policies. |

**Pattern found across sessions:** whenever the back end answers 500, the `/ui-api` proxy holds the request for about 20 s and the page shows no error (S3-4, S2-6). One fix (proxy timeout + error pass-through) would close several symptoms.
**Skipped:** keyboard-only and screen-reader walkthrough (needs a longer manual pass), offline/interrupted submit (TC-N06 next).

---

## Part 4 · API testing (written findings)

**Collection:** `api/collection.json` (Postman v2.1, 37 requests, 4 folders) with `api/environment.json` (username and password blank). Run on 5 Dec 2026 with Newman: **37 requests, 72 assertions, 56 passed, 16 failed**. The chained flow is fully green. Folders 02–04 assert the *correct* behaviour, so each failure is named after the bug it proves (`evidence/api/newman-run.txt`, `newman-junit.xml`).

| Folder | Requests | Covers |
|---|---|---|
| 01 Chained flow | 9 | ping → token → create → read → search → PUT → PATCH → DELETE → 404 |
| 02 Authentication and permissions | 10 | wrong/empty credentials, no token, fake token, Bearer, DELETE without auth, Basic auth, unchanged-after-refusal |
| 03 Validation, negative and edge | 9 | missing field, reversed dates, 30 Feb, text price, 99.99, malformed JSON, unknown id, 5000-char name |
| 04 API vs its own documentation | 9 | date filters, PATCH example, URL-encoded and XML responses, XML request |

**Chained flow (folder 01).** Variables `token` (step 2) and `booking_id` (step 3); a unique made-up guest name per run so it never depends on shared data.

| Step | Assertions |
|---|---|
| 1 GET /ping | 201, body `Created`, < 3000 ms |
| 2 POST /auth | 200, JSON header, `token` non-empty string, no `reason` field → saves `token` |
| 3 POST /booking | 200, JSON, `bookingid` > 0, `booking` deep-equals the sent body → saves `booking_id` |
| 4 GET /booking/{id} | 200, names, dates and price equal what was created |
| 5 GET /booking?firstname&lastname | 200, ids include `booking_id` |
| 6 PUT (Cookie token) | 200, all four changed fields returned |
| 7 PATCH (Cookie token) | 200, sent fields changed **and** unsent fields kept from step 6 |
| 8 DELETE | 201 `Created` (documented; REST would use 200/204) |
| 9 GET again | 404 `Not Found` |

Every step also asserts response time < 3000 ms (observed 230–765 ms).

**Authentication: how it works and how I checked**

| Claim | Evidence |
|---|---|
| `POST /auth` with username/password returns `{"token": "..."}`. Credentials come from env vars, never from the repo. | API-02 |
| A token is accepted **only** as `Cookie: token=<t>` on PUT, PATCH, DELETE. | API-14, API-16, API-20 |
| `Authorization: Basic <base64 user:pass>` is the second accepted way (no token needed). | API-13, Newman 02 |
| The same valid token as `Authorization: Bearer` or `?token=` is **refused** (403): wrong place. | API-10, API-11 |
| Missing, made-up or wrong Basic credentials → **403 Forbidden**, not 401. | API-08, 09, 12, 17, 19 |
| Wrong or empty credentials on `/auth` → **200 OK** `{"reason":"Bad credentials"}`; no 401 (BUG-07). | API-03, API-04 |
| Valid credentials without `Content-Type: application/json` → "Bad credentials" (body not parsed, misleading). | API-05 |
| Creating and reading bookings needs **no auth at all**: anyone can list ids and read any guest's name and dates. | API-06, API-07 |
| Not checked: token expiry (would need a long wait); rate limiting (out of scope by the rules). | |

**Differences between the API and its documentation** (request/response in `evidence/api/`)

| ID | Docs say | API does | Evidence |
|---|---|---|---|
| DOC-01 | `checkin` filter returns checkin **>=** date | Same-day checkin is **excluded**: `?checkin=2031-05-10` → `[]` for a booking checking in 2031-05-10; `2031-05-09` finds it | API-44, 46, 47 |
| DOC-02 | `checkout` filter returns checkout **>=** date | Works as **<=**: `?checkout=2031-05-20` finds a booking leaving 05-15; `?checkout=2031-05-14` does not | API-48, 49, 50 |
| DOC-03 | PATCH examples (`curl -X PUT` with `{firstname, lastname}`) update a booking | Sending the example as printed → **400 Bad Request** | API-15 |
| DOC-04 | `Accept: application/x-www-form-urlencoded` returns URL-encoded booking | **200 OK**, `text/html`, body `formurlencoded is not a function` (server error leaked as success) | API-42 |
| DOC-05 | DELETE and ping: "Success 200 · Default HTTP 201 response" | Returns 201 `Created`: the docs contradict themselves and 201 is wrong for a delete | API-01, API-20 |

**Website vs its own API.** I captured the website's real booking request (`CMP-00`: `POST /ui-api/booking`, no auth) and replayed variations:

| Variation (the UI never sends this) | API result | Evidence |
|---|---|---|
| `depositpaid: true` (UI always sends false) | **201, stored true**: a guest can mark the deposit paid | CMP-05 |
| `roomid: 999` (room does not exist) | **201**: orphan booking | CMP-06 |
| Dates in 2020 | **201** | CMP-04 |
| 3-year stay 2028 to 2031 | **201** (blocks the room for 3 years) | CMP-09 |
| Phone `abcdefghijk` | **201** | CMP-10 |
| Overlapping dates, same room | 409, refused (good) | CMP-02 |
| Checkout before checkin, or same day | 409 `Failed to create booking`: refused, but the status and message are wrong for a validation error | CMP-03, CMP-08 |

---

## Part 5 · SQL data verification (summary)

`sql/queries.sql` runs end to end (schema + data + queries); real output in `evidence/sql/query-output.txt`.
Required queries: Q1 (rooms with confirmed bookings and value, 0 for none; LOWER() matters, Q1b shows an exact match loses booking 8), Q2/Q2b (guests with more than one booking; per email one person has 3), Q3/Q3b (free rooms for 12–13 March: ids 2, 3, 4, 5, 7, but **physical room 101 is not free**), Q4/Q4b (March nights per room; room 1 counts 7 booked nights for 5 real nights).

**Data audit: 19 problems found, each with a query, cause and constraint** (all constraints were applied to the data and rejected, which proves the rule is broken):

| ID | Problem (rows) | Likely application bug | Prevent with |
|---|---|---|---|
| A01–A04 | Orphans: booking → room 9, booking → guest 42, payment → booking 15, message → guest 99 | ids accepted without lookup | FOREIGN KEYs |
| A05 | Checkout ≤ checkin (bookings 3, 4) | no date-order rule | `CHECK (checkout > checkin)` |
| A06 | Double booking room 1, 12–13 Mar (bookings 1, 2) | check-then-insert race | `EXCLUDE USING gist (room_id =, daterange &&)` |
| A07 | Room number 101 used twice (ids 1, 6) | no uniqueness check (still true live: ADM-03) | `UNIQUE (room_number)` |
| A08 | Price NULL (room 5) or 0 (room 7) | admin form accepts empty | `NOT NULL CHECK (> 0)` |
| A09 | Total ≠ nights x price (bookings 3, 4, 8) | client-supplied total | compute on server |
| A10 | Status 'Confirmed' vs 'confirmed' | free-text status | `CHECK (status IN ...)` / ENUM |
| A11 | Same 7500 charge captured twice (payments 2, 3) | double click, no idempotency key | partial UNIQUE index |
| A12 | Over-captured (bookings 2, 8); cancelled booking 9 kept 7600, no refund | charge not tied to total; no refund step | service rule + reconciliation |
| A13 | depositpaid TRUE without a captured payment (bookings 7, 11) | flag set on attempt, not capture | derive from payments |
| A14 | Payment before booking existed (payment 9) | wrong booking / clock | trigger, server `now()` |
| A15 | Booking created after the stay ended (booking 5) | back-dating allowed | `CHECK (checkin >= created_at::date)` |
| A16 | Booking and message before guest existed (guest 8) | created_at overwritten | immutable `created_at` |
| A17 | Same person twice (guests 1, 4, email case) | case-sensitive lookup | `UNIQUE (LOWER(email))` |
| A18 | Email without @ (guest 5) | no format check | `CHECK (email ~* ...)` |
| A19 | Phone NULL (guest 3); all phones 10 digits vs site rule 11–21 | rule differs per path | `NOT NULL` + one shared rule |

**From data to API:** Restful-booker lets me create A05 (checkout before checkin, API-26 → 200), A05/A09 (0-night stay charged 150, API-27 → 200), plus negative, text and truncated prices (API-28, 29, 34) and back-dated stays (A15, API-37). The website API blocks A05/A06 but allows A01 (room 999, CMP-06). The most serious data problem is written up as **BUG-14**.

---

## Part 6 · Bug reports

Kinds: **Bug**, **UX**, **Accessibility**, **Documentation mismatch**, **Data**. Environment for all: see the table on page 1; date 5 Dec 2026. Evidence paths are in the repository.

### BUG-01 · Room list shows only the first 3 rooms; rooms the API returns as free can never be seen or booked
**Kind:** Bug (integration: UI vs API, admin → public) · **Severity S2 · Priority P1**
**Steps:** 1) Make sure more than 3 rooms exist (`GET /ui-api/room`). 2) Home → Check In 01/06/2027, Check Out 03/06/2027 → Check Availability.
**Actual:** The page's own call `GET /ui-api/room?checkin=2027-06-01&checkout=2027-06-03` returns 5 rooms (101, 102, 103, 8473, 8483); 3 cards are shown. Rooms created in admin never appear. The automated test reproduces it: *Expected 5, Received 3*.
**Expected:** One card per room the API returns. Source: the page's purpose ("Check Availability & Book Your Stay") and the API response it receives.
**Why S2/P1:** Silent loss of revenue on every room after the third; admin gets no signal. Cheap to fix.
**Evidence:** `evidence/web/WEB-02-availability-shows-3-of-5-rooms.jpg`, `WEB-02-availability-api-response.txt`, `WEB-06-BUG-01-playwright-run.txt` / `.png`.

### BUG-02 · Guest messages, including email and phone, can be read by anyone without logging in
**Kind:** Bug (security basics / privacy) · **Severity S1 · Priority P1**
**Steps:** 1) Send a contact message (made-up "Privacy Probe", `privacy.probe@example.com`, `01234567899`). 2) Without any cookie: `GET https://automationintesting.online/api/message` → note the id. 3) `GET /api/message/{id}`.
**Actual:** Step 2 → 200 with every message's name and subject. Step 3 → 200 with full name, email, phone and message text. (Marking read and deleting without login are correctly refused: 403.)
**Expected:** 401/403 for every message endpoint without an admin session. Source: messages are admin-only in the UI; writes to the same resource already need login; data-protection basics.
**Why S1/P1:** Personal data of every guest is exposed with one URL, at no effort; legal and trust impact.
**Evidence:** `evidence/web/permissions/PERM-09.txt`, `PERM-10.txt`, `PERM-11.txt` (open reads), `PERM-12/13.txt` (protected writes), `PERM-01/08.txt`.

### BUG-03 · Admin can delete a room that has future bookings; the bookings are orphaned and the room page loads forever
**Kind:** Bug (state change, admin vs public) · **Severity S2 · Priority P1**
**Steps:** 1) Admin creates room (ADM-01). 2) Guest books it 1–3 Oct 2027 via the website (ADM-05, 201). 3) Admin deletes the room (ADM-09, 202). 4) `GET /api/booking/{id}`. 5) Open `/reservation/{roomid}`.
**Actual:** Delete succeeds with no warning. The booking still exists with `roomid` of the deleted room (ADM-10). `/ui-api/room/{id}` → 500 after ~20 s; the page shows only a spinner, no header, no way back (checked for 30 s).
**Expected:** Delete blocked while future bookings exist (or bookings cancelled and guests told); unknown room page shows "room not available". Source: booking integrity; same defect class as data audit A01.
**Why S2/P1:** A guest holds a booking for a room that no longer exists and nobody is told.
**Evidence:** `evidence/admin/ADM-05.txt`, `ADM-08..11.txt`, `evidence/web/WEB-05-deleted-room-page-endless-spinner.jpg`.

### BUG-04 · Public booking endpoint accepts values the website never allows (deposit paid, missing room, past dates, 3-year stay)
**Kind:** Bug (website and API disagree) · **Severity S2 · Priority P1**
**Steps:** Replay the website's captured request (`CMP-00`) to `POST /ui-api/booking`, no auth, changing one field at a time.
**Actual:** 201 Created for `depositpaid: true` (CMP-05), `roomid: 999` (CMP-06), check-in 2020-01-10 (CMP-04), 2028-01-01 to 2031-01-01 (CMP-09), phone `abcdefghijk` (CMP-10).
**Expected:** The server applies the same rules as the UI: `depositpaid` set only by the payment step or admin, room must exist, dates in the future, sensible maximum stay, numeric phone. Source: the UI's behaviour (it never sends these), data audit A01/A13/A15.
**Why S2/P1:** Anyone can mark a deposit as paid or block a room for years with one request; it creates exactly the bad rows found in Part 5.
**Evidence:** `evidence/compare/CMP-00..10.txt`. (Test bookings were deleted afterwards.)

### BUG-05 · Restful-booker silently changes an impossible date: 2027-02-30 is saved as 2027-03-02
**Kind:** Bug (API) · **Severity S2 · Priority P2**
**Steps:** `POST /booking` with `"checkin":"2027-02-30","checkout":"2027-03-02"`.
**Actual:** 200 OK; stored checkin **2027-03-02**, so the stay becomes 0 nights with totalprice 150. `"checkin":"not-a-date"` is stored as `"0NaN-aN-aN"`.
**Expected:** 400 with "invalid date". Source: docs type `bookingdates.checkin` as Date; a booking system must never move dates the guest typed.
**Why S2/P2:** Guest arrives on a different day than booked; no error to notice. P2 because clients usually send dates from a picker.
**Evidence:** `evidence/api/API-31.txt`, `API-32.txt`; Newman folder 03 "Impossible date".

### BUG-06 · Restful-booker accepts bookings that break basic rules (reversed dates, 0 nights, negative/text/rounded prices)
**Kind:** Bug (API, data integrity) · **Severity S2 · Priority P2**
**Steps:** `POST /booking` with, one at a time: checkout before checkin; checkin = checkout; `totalprice: -500`; `totalprice: "abc"`; `totalprice: 99.99`; firstname of 5000 chars.
**Actual:** All 200. `"abc"` is stored as `null`; `99.99` is stored as **99** (money lost silently); `-500` stored.
**Expected:** 400 for invalid input; decimals kept or refused, never truncated. Source: docs field types (Number, Date) and booking logic; the same rules the data audit needed (A05, A09).
**Why S2/P2:** Produces the corrupt rows seen in Part 5; the rounding loses money with no warning.
**Evidence:** `evidence/api/API-26.txt` to `API-30.txt`, `API-33.txt`, `API-34.txt`; Newman folder 03.

### BUG-07 · Login failures return 200 OK, and missing auth returns 403 instead of 401
**Kind:** Bug (API, authentication) · **Severity S3 · Priority P3**
**Steps:** `POST /auth` with a wrong password; then with `{}`; then `PUT /booking/{id}` with no credentials.
**Actual:** `/auth` → **200** `{"reason":"Bad credentials"}`; PUT → **403 Forbidden**. The website's admin login with a wrong password also returns 403 (PERM-07).
**Expected:** 401 Unauthorized for failed or missing authentication; 403 only when the user is known but not allowed. Source: RFC 9110 §15.5.2–15.5.4.
**Why S3/P3:** Clients that check status codes treat a failed login as success; monitoring cannot count failed logins.
**Evidence:** `evidence/api/API-03.txt`, `API-04.txt`, `API-08.txt`; `evidence/web/permissions/PERM-07.txt`.

### BUG-08 · Wrong status codes for client errors (500, 405, 418)
**Kind:** Bug (API, error handling) · **Severity S3 · Priority P3**
**Actual → Expected:** missing `firstname` → **500** (400) [API-24]; `{}` → 500 (400) [API-25]; `Content-Type: text/plain` → 500 (415) [API-36]; `?checkin=not-a-date` → 500 (400) [API-51]; PUT/DELETE on an unknown id → **405 Method Not Allowed** (404) [API-18, API-22]; `Accept: text/plain` → **418 I'm a Teapot** (406) [API-41].
**Source:** RFC 9110 status code meanings. **Why S3/P3:** Hides real outages in 5xx alerts and makes client error handling guesswork.
**Evidence:** the API files listed above; Newman folder 03.

### BUG-09 · Booking search date filters do not work as documented
**Kind:** Documentation mismatch (could be a code bug) · **Severity S3 · Priority P2**
**Steps:** Create a booking 2031-05-10 → 2031-05-15 with a unique first name, then `GET /booking?firstname=<name>&checkin=2031-05-10`, `&checkout=2031-05-20`, `&checkout=2031-05-14`.
**Actual:** checkin = same day → not found; checkout 05-20 → **found**; checkout 05-14 → not found. So checkin works as ">" and checkout as "<=".
**Expected:** Docs: "checkin greater than or equal to", "checkout greater than or equal to".
**Why S3/P2:** Any client searching arrivals for a date gets wrong lists; P2 because reports are built on it.
**Evidence:** `evidence/api/API-43.txt` to `API-50.txt`; Newman DOC-01, DOC-02.

### BUG-10 · API docs examples fail: PATCH example uses PUT, URL-encoded response is broken, DELETE status contradicts itself
**Kind:** Documentation mismatch · **Severity S3 · Priority P3**
**Actual:** PATCH section's `curl -X PUT` partial example → 400 (API-15). `Accept: application/x-www-form-urlencoded` → 200 `text/html` "formurlencoded is not a function" (API-42). DELETE/ping docs say "Success 200" then show 201.
**Expected:** Examples that work when copied; documented formats supported or removed. **Why:** First thing an integrator copies; costs every new client time.
**Evidence:** `evidence/api/API-15.txt`, `API-42.txt`, `API-01.txt`, `API-20.txt`, `apidoc_api_data.js`.

### BUG-11 · Long names: over 255 characters the contact form fails after ~20 s with no message; at 255 they break the admin inbox
**Kind:** UX (plus server validation bug) · **Severity S3 · Priority P2**
**Steps:** Home → contact form → Name of 256+ characters, valid email `testa.probington@example.com`, phone `01234567890`, subject, message → Submit. Wait 30 s.
**Actual:** `POST /ui-api/message` stays pending ~20 s, then 500 `Failed to create message`. No spinner, no error, no success; Submit stays enabled; the guest thinks it was sent or tries again. Direct API: 255 chars → 200, 256 → 500.
**Expected:** Field limited to 255 (`maxlength`) or a 400 "Name must be at most 255 characters", shown within a few seconds. Source: the form already shows length messages for other fields; Nielsen heuristic "visibility of system status".
**Related (admin):** a 255-character name (accepted) does not wrap in Admin → Messages: it covers the subject and the delete icon and makes the page 2642 px wide (6 Dec 08:44 IST).
**Why S3/P2:** Lost enquiries, invisible to the owner; same proxy-hang pattern as BUG-03.
**Evidence:** `evidence/web/WEB-04-contact-long-name-silent-500.gif`, `WEB-04-contact-long-name-no-feedback.jpg`, `evidence/web/messages/MSG-12.txt`, `MSG-13.txt`, `evidence/admin-ui/S2B-messages-a-list.png`, `evidence/admin-ui/messages.txt`.

### BUG-12 · Booking form errors do not say which field is wrong
**Kind:** UX · **Severity S3 · Priority P3**
**Steps:** Reservation page → Reserve Now → submit with fields empty (or one field wrong).
**Actual:** One red box with raw server text: "must not be empty", "must not be empty", "size must be between 3 and 18", "size must be between 3 and 30"... in a different order each time; nothing next to the fields. The contact form says "Email may not be blank" for the same rule.
**Expected:** Each message names its field and sits next to it; same wording across forms. Source: WCAG 3.3.1 Error Identification; consistency heuristic.
**Why S3/P3:** Guests cannot tell which of two "must not be empty" is email and which is phone; abandonment.
**Evidence:** `evidence/web/WEB-08-BUG-12-booking-errors-without-field-names.png`, `WEB-08-BUG-12-booking-errors.txt`, `evidence/compare/CMP-00-request-captured-from-website.txt`.

### BUG-13 · Screen-reader gaps: wrong image alt text, unlabelled date and message fields, unnamed icon links
**Kind:** Accessibility · **Severity S3 · Priority P2**
**Actual:** Double and Suite card images both have `alt="Single Room"`; Check In, Check Out and Message fields have visible text but no linked `<label>`; Facebook, Instagram, Twitter links and the mobile menu button have no accessible name; headings jump H1 → H3.
**Expected:** WCAG 2.2 level A: 1.1.1 (text alternatives), 1.3.1 / 4.1.2 (labels, name-role-value), 2.4.4 (link purpose).
**Why S3/P2:** A screen-reader user hears the wrong room type and unnamed date fields in the main booking flow; level-A failures are legal risk.
**Evidence:** `evidence/web/WEB-09-BUG-13-accessibility-scan.txt`.

### BUG-14 · Room 101 is sold three times for the night of 12 March 2026 (data)
**Kind:** Data problem · **Severity S1 · Priority P1** · (Part 5 bug report for the developer)
**Environment:** provided booking database, PostgreSQL 19 (PGlite), "now" = 2026-03-01.
**Steps:** run `sql/queries.sql` queries A06 and A07.
**Actual:**
```
A06  booking_a | booking_b | room_id | overlap_from | overlap_to
     1         | 2         | 1       | 2026-03-12   | 2026-03-14
A07  room_number | rooms_with_this_number | room_ids
     101         | 2                      | 1:Single, 6:Double
     room_number | booking_id | room_id | guest_id | checkin    | checkout   | status
     101         | 1          | 1       | 1        | 2026-03-10 | 2026-03-14 | confirmed
     101         | 2          | 1       | 2        | 2026-03-12 | 2026-03-15 | confirmed
     101         | 11         | 6       | 6        | 2026-03-12 | 2026-03-13 | confirmed
```
Three confirmed guests (1, 2, 6) are due in physical room 101 on 12 March; all three have paid or been flagged paid. Q3 even reports room id 6 as "free" for 12–13 March although its number is occupied (Q3b).
**Expected:** One booking per room per night; room numbers unique. Source: core booking rule; database should enforce it.
**Likely cause:** availability check and insert not atomic (bookings 1, 2), and admin create-room has no uniqueness check (still reproducible live: `ADM-03`).
**Fix:** `EXCLUDE USING gist (room_id WITH =, daterange(checkin, checkout) WITH &&) WHERE (status <> 'cancelled')`, `UNIQUE (room_number)`, insert in a serialisable transaction. Both constraints were tested and reject the current data.
**Why S1/P1:** Guests arrive to an occupied room within 11 days of "now"; refunds and reputation.
**Evidence:** `evidence/sql/query-output.txt` (A06, A07, Q3, Q3b, constraint check), `evidence/admin/ADM-03.txt`.

### BUG-15 · Guest charged twice; cancelled booking kept the money; booking over-charged (data)
**Kind:** Data problem · **Severity S1 · Priority P1**
**Actual:** Payments 2 and 3 capture 7500 twice for booking 2 at 11:31 (total 15000 for a 7500 stay). Booking 8: 25000 captured for 21000 (which itself should be 3 x 6500 = 19500). Cancelled booking 9 kept 7600 with no refund row.
**Expected:** Sum of captured charges = booking total; a refund for every cancelled-and-paid booking. Source: payment reconciliation rule.
**Fix:** idempotency key / partial unique index on captured charges; refund step on cancellation; daily reconciliation query A12 as an alert.
**Evidence:** `evidence/sql/query-output.txt` (A09, A11, A12).

### BUG-16 · The price is never stored: admin sees a different total from the guest, and it changes when the room price changes
**Kind:** Bug (integration: UI, API, admin) · **Severity S2 · Priority P2**
**Steps:** 1) Admin creates a room at £100. 2) Guest books it for 2 nights (10–12 Jun 2029); the guest's price summary is £100 x 2 + £25 + £15 = **£240**. 3) Admin → room page → booking row. 4) Admin changes the room price to £150 and reloads.
**Actual:** The booking request has no price field (`CMP-00`) and the stored booking has none (`ADM-08`). The admin row shows Price **200** (fees missing). After the room price change, the same booking shows **300**: the "price" is recalculated from today's room rate. The guest confirmation shows only dates (`WEB-03`).
**Expected:** The quoted total (or nights, rate and fees) is stored when the booking is made and shown unchanged to guest and admin. Source: the price summary is a quote; Restful-booker, the sibling API, stores `totalprice`; data audit A09 shows what happens when totals are not fixed on the server.
**Why S2/P2:** Every price change silently rewrites what past guests owe; disputes at checkout; income cannot be reconciled.
**Evidence:** `evidence/admin-ui/bookings2.txt`, `S2B-bookings2-a-price-200.png`, `S2B-bookings2-b-price-after-room-change.png`, `evidence/compare/CMP-00-request-captured-from-website.txt`, `evidence/admin/ADM-08.txt`, `evidence/web/WEB-03-ui-booking-confirmed.jpg`.

### BUG-17 · Logout does not end the session: the old token keeps working, and the cookie is readable by scripts
**Kind:** Bug (security basics) · **Severity S2 · Priority P2**
**Steps:** 1) Sign in to admin. 2) Note the `token` cookie's flags. 3) Click Logout. 4) Send `GET /api/booking?roomid=1` and `POST /api/auth/validate` with the old token.
**Actual:** Cookie flags: `HttpOnly=false`, `Secure=false`, `SameSite=Lax`, and `document.cookie` can read it (the admin page even posts it in a request body to `/ui-api/auth/validate`). After Logout both calls return **200**: the token is still valid on the server.
**Expected:** Logout invalidates the token on the server (401 afterwards); the session cookie is HttpOnly and Secure. Source: OWASP Session Management Cheat Sheet (logout, cookie attributes); OWASP ASVS 3.3.1.
**Why S2/P2:** A token copied from a shared or stolen browser stays usable after the owner logs out, giving access to bookings and guest data. Not S1 because a token must be obtained first.
**Evidence:** `evidence/admin-ui/session.txt` (6 Dec 08:45 IST), `evidence/admin-ui/map.txt` (validate call with the token in the body, redacted).

### BUG-18 · Admin actions fail silently or with no field named, and deletes need no confirmation
**Kind:** UX (admin) · **Severity S3 · Priority P2**
**Steps:** Admin → Rooms: Create with number and price empty, then with price "abc"; click the "x" on a room. Admin → room page → edit a booking, set checkout before checkin, click the tick.
**Actual:** Create shows only "Failed to create room" (which field?). The "x" deletes the room at once: no confirmation, no undo. The booking edit gets `409 "Failed to update booking"` from the server, but the page shows nothing and stays in edit mode with the wrong dates.
**Expected:** Field-level messages ("Price must be a number"); a confirmation before deleting a room (more so when it has bookings, see BUG-03); a visible error when a save fails. Source: Nielsen heuristics "error prevention" and "help users recognise, diagnose and recover from errors".
**Why S3/P2:** The owner believes a booking was changed when it was not, or deletes a room (and orphans its bookings) with one misclick.
**Evidence:** `evidence/admin-ui/rooms.txt`, `S2B-rooms-a-empty-create.png`, `S2B-rooms-b-text-price.png`, `S2B-rooms-g-after-delete.png`, `evidence/admin-ui/editdates.txt`, `S2B-editdates-b-after-confirm.png`.

**Non-obvious areas covered:** BUG-01 (admin → public), BUG-03 and BUG-17 (state change), BUG-04 and BUG-16 (website vs API vs admin). **From the API:** BUG-05 to BUG-10. **From the data:** BUG-14, BUG-15.

---

## Part 7 · Test strategy and improvements

**Test pyramid for this product**

| Layer | Share | What goes here | Why |
|---|---|---|---|
| Unit (service code) | ~50% of tests | Date rules, length/format rules, price = nights x rate + fees, overlap check | 13 of my 18 bugs are rules or checks the server should own; fastest feedback |
| API / contract | ~30% | Every endpoint: status codes, validation, **permission matrix** (anonymous / admin x read / write), DB constraints | Website, admin and partners all go through these; BUG-02/04/07/08/17 live here |
| UI end-to-end | ~10%, 6–10 journeys | Book a room, availability vs API (BUG-01), admin room → public, contact form, mobile smoke | Only the seams the API cannot see; slow and flaky if overused |
| Manual exploratory | ~10% of time, each release | New features, accessibility with a screen reader, mobile, odd data | Found BUG-03, BUG-11, BUG-13 that no scripted check was looking for |

**Smoke suite (under 5 min, every deploy):** API ping; home renders rooms = `/ui-api/room` count; availability call returns rooms; book a far-future room end to end and delete it; admin login, and the token is invalid after logout; anonymous `GET /api/message` refused.
**Regression suite (every merge / nightly):** full Postman collection via Newman; Playwright journeys; data-driven boundaries (names, phone, message, dates); permission matrix; nightly reconciliation SQL on staging (A06, A09, A11–A13).
**Release checklist:** smoke green · regression green or every failure mapped to a known bug · no open S1/P1 · axe scan + keyboard pass on changed pages · 390 px check · DB constraints and migrations reviewed · API docs updated with any contract change · 5xx and booking-error dashboards watched for 1 hour · rollback plan.

**Test data and flaky tests in a shared, resetting environment**
- Every test creates what it needs: unique made-up names (`Flow<timestamp>`), random far-future dates (2029–2030), and its own room when it needs one; never rely on seed ids.
- Clean up through the admin API in teardown; if a reset wiped the data mid-run (own record → 404), recreate once, then fail clearly as "environment reset", not as a product bug.
- Run serially (1 worker) and keep request volume low; check `/ping` first so "environment down" is reported separately.
- Known bugs are marked in code (`test.fail` with the bug id) so the suite stays green but alerts when a bug is fixed.
- No blanket retries: a flaky test goes to quarantine with an owner and a 48-hour fix target; the cause is fixed (wait for the response, not for time).

**Three quality measures to track first**
1. **Escaped defects by severity** (found in production, especially booking, money, privacy): the outcome guests feel.
2. **API contract and permission pass rate per build, plus production 5xx rate**: most defects here are contract/validation defects, and 5xx is how they surface.
3. **Flaky-test rate and time to green**: if the team stops trusting the suite, every other measure stops mattering.

**Five improvements, in priority order**

| # | Problem | Change | Effort | Value |
|---|---|---|---|---|
| 1 | Anyone can read guest messages; tokens outlive logout (BUG-02, BUG-17) | Require the admin session on all `GET /api/message*`; revoke tokens on logout; HttpOnly + Secure cookie; permission matrix in CI | S (hours to a day) | Very high |
| 2 | Double bookings, orphans, bad dates in data (BUG-14, A01–A10) | One server-side booking validator + DB constraints (FKs, `checkout > checkin`, exclusion constraint, unique room number) | M (days) | Very high |
| 3 | Rooms after the third never shown (BUG-01) | Render all available rooms; add the UI-vs-API Playwright check (TC-I01) to smoke | S | High (revenue) |
| 4 | Price and deposit not trustworthy (BUG-16, BUG-04, A12) | Compute and store the quote on the server; ignore client `depositpaid`; nightly reconciliation alert | M | High |
| 5 | Errors invisible or unclear (BUG-11, BUG-12, BUG-13, BUG-18) | 400s with field names, proxy timeout that passes errors through in under 5 s, inline errors, labels and alt text, axe in CI | M | Medium-high |

---

**AI use:** see `README.md`. Every finding above was run live on 5 Dec 2026, and the request, response or screenshot is in `evidence/`.

---

## Appendix · Key screenshots

**BUG-01:** the page received 5 free rooms for 1–3 Jun 2027 and rendered 3 (`WEB-02`, 19:01 IST).
![BUG-01](../evidence/web/WEB-02-availability-shows-3-of-5-rooms.jpg)

**BUG-03:** the page for a deleted room after 30 s: spinner only (`WEB-05`, 19:18 IST).
![BUG-03](../evidence/web/WEB-05-deleted-room-page-endless-spinner.jpg)

**BUG-11:** the contact form 20 s after Submit with a 296-character name: no message of any kind (`WEB-04`, 19:08 IST; the GIF in the repo shows the whole attempt).
![BUG-11](../evidence/web/WEB-04-contact-long-name-no-feedback.jpg)

**BUG-12:** booking errors with no field names (`WEB-08`, 19:23 IST).
![BUG-12](../evidence/web/WEB-08-BUG-12-booking-errors-without-field-names.png)

**BUG-16:** admin room page after the room price went £100 → £150: the same 2-night booking now shows 300 (it showed 200; the guest was quoted £240) (6 Dec 08:46 IST).
![BUG-16](../evidence/admin-ui/S2B-bookings2-b-price-after-room-change.png)

**BUG-11 (admin side):** a 255-character name runs over the subject and the delete icon in Admin → Messages (6 Dec 08:44 IST).
![BUG-11 admin](../evidence/admin-ui/S2B-messages-a-list.png)

**TC-UX05:** the confirmation shows only dates; no reference or total (`WEB-03`, 19:04 IST).
![Confirmation](../evidence/web/WEB-03-ui-booking-confirmed.jpg)
