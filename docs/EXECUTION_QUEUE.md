# Execution queue

Autonomous completion of the booking platform. Branch `platform`
(cut from `section-09`). Nothing here is merged to `main` or applied to
the live database. Read this first when resuming.

| # | Task | State |
|---|------|-------|
| 1 | Migration 0010, access rules, audit | Done, tested locally |
| 2 | Server: requests, quotes, agreements, bookings, payments, commission | Done, tested |
| 3 | Server: messages, push, calendar sync, automation jobs, assistant | Done, tested |
| 4 | Endpoints: website, portal, Manager, agency, webhooks, automation | Done, tested |
| 5 | `/book` planner + calendar, Calendly removed, assistant in demo chat | Next |
| 6 | `/portal` customer portal | Pending |
| 7 | `/manager` installable app | Pending |
| 8 | `/agency` earnings | Pending |
| 9 | n8n workflows | Pending |
| 10 | Browser tests, both languages, phone and desktop | Pending |
| 11 | Guides, manual actions, final report | Pending |

**Exact next task:** 5. `pages/book.main.html` + `book.js` + `book.css`.

## Blocked (needs the owner, work continues around it)

- Hosted demo and preview database: `DATABASE_URL` in Vercel Preview is refused (wrong password).
- Every external provider: no credentials yet. See `CREDENTIALS_REQUIRED.md` (written in task 11).
