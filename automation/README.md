# Automation (bonus)

Three test cases from `test-cases/test-cases.xlsx`, automated with **Playwright** against the live site, plus the API collection run by **Newman** (`tools/run-newman.js`).

| Test | What it proves | Today |
|---|---|---|
| `TC-F03` guest books a room | Price summary = nights x API room price + £25 + £15; `POST /ui-api/booking` returns 201 with the same room and dates; "Booking Confirmed" shows them | Pass |
| `TC-UX01` empty booking form | 400 from the API, errors shown, no confirmation, guest stays on the form | Pass |
| `TC-I01` availability UI vs API | The number of rooms rendered = the rooms in the `/ui-api/room` response the page itself received | Known bug BUG-01: marked `test.fail`, so the suite stays green and turns red when the bug is fixed |

## Run

```bash
cd automation
npm install
npx playwright test                 # all 3 (uses the installed Microsoft Edge; PW_CHANNEL=chrome for Chrome)
SHOW_BUG=1 npx playwright test -g TC-I01   # run TC-I01 as a normal test to see the bug: "Expected 5, Received 3"
npx playwright show-report
```

Credentials come only from environment variables (or the git-ignored `../.env`):

| Variable | Needed for | Default |
|---|---|---|
| `SITE_BASE_URL` | all tests | `https://automationintesting.online` |
| `SITE_ADMIN_USERNAME`, `SITE_ADMIN_PASSWORD` | TC-I01 setup (creates a 4th room) and cleanup of test bookings | none: TC-I01 is skipped and cleanup is skipped without them |
| `PW_CHANNEL` | browser | `msedge` |

## Design choices

- **Own data, no shared ids:** a random 2-night stay in 2029–2030 per run, a made-up guest, and an extra room created by the test itself. Each test deletes what it created through the admin API.
- **Stable locators:** role, placeholder and visible text (`getByRole('button', { name: 'Reserve Now' })`), no CSS classes. The date inputs have no `<label>` (BUG-13), so they are found by role inside the availability card.
- **Assert on the contract, not just the screen:** each UI test waits for the real API response and compares it with what is rendered.
- **No retries, 1 worker:** on a shared site a retry hides real flakiness; serial runs keep request volume low.
- **Known bugs stay visible:** `test.fail` with the bug id rather than deleting or skipping the test.
