# Evidence index

Every file has the time (IST), the request and the response, or a screenshot. Tokens, cookies and passwords are redacted (`<redacted>`).

| Folder | Contents | Produced by |
|---|---|---|
| `api/API-01..52.txt` | Restful-booker probes: auth, CRUD, validation, content types, filters | `tools/api-probes.js` |
| `api/newman-run.txt`, `newman-junit.xml` | Full collection run (37 requests, 72 assertions, 16 bug failures) | `tools/run-newman.js` |
| `api/apidoc_api_data.js` | The API's own documentation data, used for the doc comparisons | downloaded from `/apidoc/api_data.js` |
| `compare/CMP-00..10.txt` | Website booking request captured in the browser, then replayed with variations | browser capture + `tools/site-booking-variations.js` |
| `admin/ADM-01..11.txt` | Admin state checks: create, duplicate, book, edit, delete a room | `tools/admin-state-probes.js` |
| `admin-ui/*.txt`, `admin-ui/S2B-*.png` | Admin pages walk (6 Dec): each step's notes, the API calls the page made, and screenshots | `node tools/admin-ui.js <map|rooms|bookings2|editdates|messages|session>` |
| `web/permissions/PERM-01..15.txt` | Which admin endpoints answer without login | `tools/site-probe.js` |
| `web/messages/MSG-01..13.txt` | Contact form boundary values | `tools/site-message-boundaries.js` |
| `web/WEB-*.jpg/png/gif/txt` (WEB-10: admin login page shows Logout) | Screenshots, the GIF recording, accessibility scan, Playwright output | Edge + `tools/*.js` |
| `sql/query-output.txt` | Output of every query in `sql/queries.sql` plus the constraint check | `npm run sql` |

## By bug

| Bug | Evidence |
|---|---|
| BUG-01 | `web/WEB-02-availability-shows-3-of-5-rooms.jpg`, `web/WEB-02-availability-api-response.txt`, `web/WEB-06-BUG-01-playwright-run.txt`, `web/WEB-06-BUG-01-playwright-4-free-rooms-3-shown.png` |
| BUG-02 | `web/permissions/PERM-09.txt`, `PERM-10.txt`, `PERM-11.txt` (open reads); `PERM-12.txt`, `PERM-13.txt` (protected writes); `PERM-01.txt`, `PERM-08.txt` |
| BUG-03 | `admin/ADM-05.txt`, `ADM-08.txt` to `ADM-11.txt`, `web/WEB-05-deleted-room-page-endless-spinner.jpg` |
| BUG-04 | `compare/CMP-00-request-captured-from-website.txt`, `CMP-04.txt`, `CMP-05.txt`, `CMP-06.txt`, `CMP-09.txt`, `CMP-10.txt` |
| BUG-05 | `api/API-31.txt`, `api/API-32.txt` |
| BUG-06 | `api/API-26.txt` to `API-30.txt`, `API-33.txt`, `API-34.txt`, `API-37.txt` |
| BUG-07 | `api/API-03.txt`, `API-04.txt`, `API-05.txt`, `API-08.txt` to `API-12.txt`, `web/permissions/PERM-07.txt` |
| BUG-08 | `api/API-18.txt`, `API-22.txt`, `API-24.txt`, `API-25.txt`, `API-36.txt`, `API-41.txt`, `API-51.txt` |
| BUG-09 | `api/API-43.txt` to `API-50.txt` |
| BUG-10 | `api/API-15.txt`, `API-42.txt`, `API-01.txt`, `API-20.txt`, `api/apidoc_api_data.js` |
| BUG-11 | `web/WEB-04-contact-long-name-silent-500.gif`, `web/WEB-04-contact-long-name-no-feedback.jpg`, `web/messages/MSG-09.txt`, `MSG-12.txt`, `MSG-13.txt`, `admin-ui/S2B-messages-a-list.png`, `admin-ui/messages.txt` |
| BUG-12 | `web/WEB-08-BUG-12-booking-errors-without-field-names.png`, `web/WEB-08-BUG-12-booking-errors.txt` |
| BUG-13 | `web/WEB-09-BUG-13-accessibility-scan.txt` |
| BUG-14 | `sql/query-output.txt` (A06, A07, Q3, Q3b, constraint check), `admin/ADM-03.txt` |
| BUG-15 | `sql/query-output.txt` (A09, A11, A12) |
| BUG-16 | `admin-ui/bookings2.txt`, `admin-ui/S2B-bookings2-a-price-200.png`, `admin-ui/S2B-bookings2-b-price-after-room-change.png`, `compare/CMP-00-request-captured-from-website.txt`, `admin/ADM-08.txt`, `web/WEB-03-ui-booking-confirmed.jpg` |
| BUG-17 | `admin-ui/session.txt`, `admin-ui/map.txt` |
| BUG-18 | `admin-ui/rooms.txt`, `admin-ui/S2B-rooms-a-empty-create.png`, `S2B-rooms-b-text-price.png`, `S2B-rooms-g-after-delete.png`, `admin-ui/editdates.txt`, `S2B-editdates-b-after-confirm.png` |
