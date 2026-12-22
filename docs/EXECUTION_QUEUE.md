# Execution queue

Branch `platform` (cut from `section-09`). Pushed 2026-12-20 (protected preview), not merged; the live
database and website are untouched. Read this first when resuming.

| # | Task | State |
|---|------|-------|
| 1 | Migration 0010, access rules, audit | Done, tested locally |
| 2 | Requests, quotes, agreements, bookings, payments, commission | Done, tested |
| 3 | Messages, push, calendar copy, jobs, assistant | Done, tested |
| 4 | API for website, portal, Manager, agency, webhooks, automation | Done, tested |
| 5 | `/book` planner and calendar; Calendly removed | Done, tested |
| 6 | `/portal` | Done, tested |
| 7 | `/manager` installable app | Done, tested |
| 8 | `/agency` earnings | Done, tested |
| 9 | n8n workflows | Created, verified against the hosted demo, published for the demo only (2026-12-21) |
| 10 | Browser tests, both languages, phone and desktop | Done: [QA_REPORT.md](QA_REPORT.md) |
| 11 | Guides and manual actions | Done |

**State 2026-12-20, 22:30:** the preview is connected to tc-tacos-demo at 0010; an online request, the portal and all access limits pass. The staff half of the online transaction waits for a staff sign-in in the browser pane (A5).

**Exact next task:** after action A5 in
[MANUAL_ACTIONS_REQUIRED.md](MANUAL_ACTIONS_REQUIRED.md), finish request no. 5
on the preview: quote, accept, sign, simulated deposit, $50 commission, refund,
agency page.

## Blocked on the owner
- Hosted demo: `DATABASE_URL` in Vercel Preview is refused.
- Every external provider: [CREDENTIALS_REQUIRED.md](CREDENTIALS_REQUIRED.md).
- Live database and production: need explicit approval.
