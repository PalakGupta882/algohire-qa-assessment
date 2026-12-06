# QA take-home assessment: Algohire QA Engineer

**Candidate:** Palak Gupta · QA Engineer (fresher) take-home for Algohire Technologies · Repository: https://github.com/PalakGupta882/algohire-qa-assessment

Testing of the **Shady Meadows B&B** website (`automationintesting.online`), the **Restful-booker API** (`restful-booker.herokuapp.com`) and the provided **booking database**, done on **5 Dec 2026 (IST)**.

**Walkthrough video (2 min 12 s, captioned):** https://drive.google.com/file/d/1A2yOxPhFl3NSGidfVk-EoEV9dShtoNLd/view?usp=sharing

## Deliverables

| # | Deliverable | Where |
|---|---|---|
| 1 | This index, scope, environment, AI note | `README.md` |
| 2 | Report: Part 1 product brief, Part 2 exploratory sessions, Part 4 API findings, Part 5 summary, Part 6 bug reports (18), Part 7 strategy | [`report/report.pdf`](report/report.pdf) (source: `report/report.md`) |
| 3 | 35 test cases with priority, type, layer, the 8 to automate first and the result of each run | [`test-cases/test-cases.xlsx`](test-cases/test-cases.xlsx) (also `.csv`) |
| 4 | Postman collection (37 requests, 9-step chained flow) and environment, no tokens or passwords | [`api/collection.json`](api/collection.json), [`api/environment.json`](api/environment.json) |
| 5 | SQL: required queries, 19-problem data audit, constraints, data-to-API checks | [`sql/queries.sql`](sql/queries.sql), output in [`evidence/sql/query-output.txt`](evidence/sql/query-output.txt) |
| 6 | Evidence: every request/response, screenshot and query output, named by test/bug id | [`evidence/`](evidence/README.md) |
| 7 | Automation (bonus): 3 Playwright test cases + Newman runner | [`automation/`](automation/README.md), `tools/run-newman.js` |

## Scope

- **Website:** home, availability, room page and booking, contact form, admin rooms/bookings/messages/logout (admin API and admin pages), accessibility and mobile basics. The live public site was used, not a local copy.
- **API:** auth, booking CRUD, permissions, validation, content types, search filters, docs vs behaviour.
- **Data:** the provided PostgreSQL script.
- **Out of scope (by the rules):** load testing, security attacks and scraping. Branding edits were also skipped, because they would change the shared site for everyone.

## Environment

| Item | Value |
|---|---|
| Browser | Microsoft Edge 158.0.4370.45 (Chromium); Playwright 1.61.1 with the same Edge (headless) |
| OS / device | Windows 11 Home 10.0.26300, HP Laptop 15-fd0xxx (16 GB); mobile checks at 390x844 |
| Date / time | 5 Dec 2026, 18:56–19:35 IST, and the admin pages on 6 Dec 2026, 08:41–08:47 IST (each evidence file has its own timestamp) |
| Runtime | Node 24.18, Newman 6.2.3, PGlite 0.6.1 (PostgreSQL 19 in WebAssembly) |
| Test data | Made-up only (Testa Probington, `@example.com`, 01234567890); test records deleted after use |

## Run it yourself

```bash
npm install                      # newman, exceljs, pglite, marked
cp .env.example .env             # fill in the demo credentials (published on the API docs page / site); .env is git-ignored
npm run api:chained              # the 9-step chained flow only (all green)
npm run api:newman               # whole collection; failures in folders 02-04 are the bugs, by id
npm run sql                      # runs sql/queries.sql on PostgreSQL and writes evidence/sql/query-output.txt
cd automation && npm install && npx playwright test        # 3 UI tests (see automation/README.md)
```

Postman users: import `api/collection.json` and `api/environment.json`, set `rb_username` / `rb_password`, run folder 01 first.

## Top findings

| Bug | Kind | Sev / Pri |
|---|---|---|
| BUG-02 Guest messages (email, phone) readable without login | Security/privacy | S1 / P1 |
| BUG-14 Room 101 sold three times for one night (data) | Data | S1 / P1 |
| BUG-15 Guest charged twice; cancelled booking not refunded (data) | Data | S1 / P1 |
| BUG-01 Only the first 3 rooms are ever shown; others can't be booked | Bug (UI vs API) | S2 / P1 |
| BUG-03 Deleting a room orphans its future bookings; room page spins forever | Bug (state) | S2 / P1 |
| BUG-04 Public booking API accepts deposit-paid, missing room, past dates | Bug (website vs API) | S2 / P1 |
| BUG-16 Price never stored: admin total differs from the guest's and changes with the room price | Bug (UI vs admin) | S2 / P2 |
| BUG-17 Logout does not end the session; token cookie readable by scripts | Security basics | S2 / P2 |

All 18 are in the report with steps, expected-result source, severity/priority reasons and evidence.

## AI tools used

I used Claude Code (Anthropic) as a pair: it drove the browser and the API scripts with me, drafted the documents, the collection, the SQL runner and the Playwright tests, and scripted the captioned walkthrough recording (a live run, not an edit).
Every finding comes from a request, screen or query run against the live systems on 5 Dec 2026, with the evidence and timestamp in `evidence/`. None comes from public write-ups.
I checked the output by re-running each bug myself (Newman, `SHOW_BUG=1` Playwright, the scripts in `tools/`), running every SQL query on PostgreSQL, and reviewing every test case and report line.
