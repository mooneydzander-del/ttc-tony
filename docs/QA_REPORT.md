# QA report

Branch `platform`. Latest pass 2026-12-22 (client delivery check), earlier
passes below. Newest first.

## Integration gap sprint (2026-12-22, later)

| Check | Result |
|---|---|
| `npm test` | 126 of 126 pass (3 new: Stripe protocol, PayPal protocol, push delivery) |
| Typecheck / `node --check` | Clean / 0 failures |
| Multi-role browser run, local demo | 39 of 39 on the new code |
| Fixed | Out-of-order refund notifications were dropped (now re-sent by the provider); a shared phone kept the previous person's alerts; phones that kept failing were never removed; demo agreements now stamped "DEMO" on screen and on paper |
| Real provider tests | None possible: no provider test credentials exist |

## Client delivery check (2026-12-22)

| Check | Result |
|---|---|
| `npm test` | 123 of 123 pass (one test fixed: it used the UTC date, failing after 4 pm Pacific) |
| Typecheck | Clean |
| Multi-role browser run, local demo (`node scripts/role-test.cjs`) | 39 of 39, including the new hand-settlement, admin-permission and stuck-work checks |
| Hosted preview: `scripts/hosted-check.mjs` / pages | 11/11 / 16/16 |
| n8n on the hosted demo | All four active; 257 scheduled runs since 2026-12-21, none failed; daily 8:00 upkeep succeeded |
| Provider sandbox | Starts on its own database; refuses a live Stripe key and `DATABASE_URL` |
| Secret scan | No known secret value in tracked files, history, the ZIP or scratch files |
| Live database | Unchanged (8 migrations) |

## Earlier pass (2026-12-20, local demo database)

| Check | Result |
|---|---|
| Automated tests (`npm test`) | 105 of 105 pass |
| Type check, API bundle, script syntax | Pass |
| Manager and agency Spanish | 662 texts, none missing |
| Links, anchors, translations, headings | Pass (`/portal` draws its heading with JavaScript) |
| Full transaction, desktop English and phone Spanish | Pass |
| 31 Manager screens, desktop and phone | Load without errors; none wider than the phone |
| 50 checks through the Manager's own forms | Pass |
| Crew, agency and customer access limits | Pass |
| Manager install and offline screen | Pass; no business data stored on the phone |

## Online preview, tc-tacos-demo (2026-12-20, 22:30 Pacific)
Preview https://ttc-tony-git-platform-mooneydzander-dels-projects.vercel.app
(Vercel login), commit `98e6732`.

| Check | Result |
|---|---|
| `/api/health` | 200: database connected, environment `demo`, schema `20261220001000` (migration 0010) |
| Ledger | 10 migrations, checksums equal to the files; nothing re-applied |
| Public content, calendar, booking rules | Load from tc-tacos-demo (20–400 guests, 3 days notice) |
| Private pages without sign-in | 401 on Manager, portal, agency and admin |
| `/book` request, desktop | Pass: request no. 5 saved, `website` source, 60 guests, Pasco |
| Messages for that request | Customer email `simulated` (nothing sent); 2 in-app team alerts; automation event delivered |
| Demo portal link and `/portal` | Pass; demo banner shown; Spanish on a phone with no sideways scrolling |
| Customer session on staff pages | 403 on Manager, commissions, agency and admin; `/manager` sends a customer to `/portal` |
| Quote, deposit, $50 commission, refund online | Pass, see below |

## Hosted transaction, finished (2026-12-20, 22:25–22:35 Pacific)
Request no. 5 → quote no. 4 → booking no. 4 on the preview, tc-tacos-demo. The owner
signed in by hand in the browser pane; the assistant drove the rest.

| Step | Result |
|---|---|
| Owner sends the $2,000 quote | Manager shows "Quote sent", "A truck is free that day" |
| Customer link from the Manager → portal | Signs in the customer only |
| Accept, sign the demo agreement | Pass |
| $200 simulated deposit (no provider) | Booking confirmed, $200 paid, $1,800 owed; Truck 1 held; 1 of 3 trucks used that day |
| Same payment again | `duplicate`, nothing added |
| Commission | One +$50 entry, simulated; totals $100 → $150 |
| Refund $200.01 | Refused (`over_refund`) |
| Full $200 refund, sent twice with the same key | One refund; one −$50 reversal; net back to $100; booking flagged "Needs your decision" |
| Owner on `/agency` | Refused ("This account cannot open earnings") |
| Agency page as the agency account | **Not checked online** (needs the agency sign-in by hand). Covered by the local run below. |
| Test sessions | The test customer's sessions ended and its 3 private links withdrawn afterwards |

## Multi-role browser run, local demo (`node scripts/role-test.cjs`)
One browser, a separate session for owner, admin, staff, agency, customer, a
Spanish phone customer and a visitor; staff and agency sign in through the
real forms. **36 of 36 pass:** sessions stay independent; request → quote →
accept → sign → pay; duplicate payment ignored; truck held on the calendar;
exactly one $50; agency sees no customer details; owner and agency totals
match; customers, staff and agency cannot add commission or payments
(403/405); replay adds nothing; partial refund keeps the $50, full refund
reverses it once, over-refund refused, booking flagged; owner closes and
reopens a date and the website follows; no free truck closes the day; staff
cannot close dates; booking pause refuses requests (503) and `/book` says
"Online booking opens soon", reopening restores it; announcement appears when
published; notification settings save; email and SMS only in the test outbox;
access matrix for all five roles; portal in Spanish on a phone with no
sideways scrolling; Manager on a phone installable (manifest, 3 icons,
standalone, service worker) and in Spanish; no page errors.

## n8n, simulated data (2026-12-20)
At the time unpublished; all four were verified on the hosted demo and published (demo only) on 2026-12-21.

| Workflow | Result |
|---|---|
| Daily upkeep `qPE6Ehc8Pex8PPQ8` | Pass (Monday branch with weekly summary) |
| Events and messages `H2CgV60wdCzYxvLr` | Pass when nothing is stuck; with a stuck event it raises its alert, as designed |
| Failure alerts `9XZlObJLl7WomxPr` | Pass |
| Event receiver `AjuF4BByMQK5tsEI` | Stops at "Work out the signature": the HMAC credential (`N8N_WEBHOOK_SECRET`) is not set in n8n, so it cannot accept any event. Fails closed. |

A real n8n → preview call also needs `AUTOMATION_SECRET` on Vercel and a way
past the preview's Vercel login; neither exists, by choice.

## Found and fixed (2026-12-20, online)
- On the hosted preview, accepting a quote or signing took a few seconds with
  only dimmed buttons as a sign of progress, so it looked as if nothing
  happened. The portal now shows a "Working…" / "Un momento…" notice while an
  action saves (`portal.js`, `flow.css`, `?v=s10f`). The page itself always
  refreshed without a reload (local: 65–120 ms).

## The full transaction
Request → inbox → quote → accepted → signed → $200 simulated deposit → truck
held and booking confirmed → calendar → one $50 commission → payments and agency
page updated → portal → confirmation in the outbox and reminder scheduled. A full
refund reverses the $50 and flags the booking for Tony.

## Lighthouse, mobile, local
| Page | Performance | Accessibility | Best practices | SEO |
|---|---|---|---|---|
| `/` | 100 | 100 | 100 | 100 |
| `/book` | 99 | 100 | 100 | 100 |
| `/packages` | 100 | 100 | 100 | 100 |
| `/portal` | 89 | 100 | 96 | 66 |
| `/manager` | 100 | 100 | 96 | 54 |

Portal and Manager are hidden from search on purpose. Their 96 is the normal
"not signed in yet" answer. Local speeds are better than online ones.

## Found and fixed
- Drop-down lists opened blank and blocked six Manager forms.
- The payment page was wiped when opened from a booking.
- Impossible guest limits gave the message "Invalid"; empty announcements could be saved.
- Quote lines were cramped on phones; one sign-in label was too faint.
- Advertising IDs were stored but did nothing.

## Not verified
- Anything on a hosted database or preview (password, action A1).
- Real answers from Twilio, Google Calendar and OpenAI (simulated answers are now tested, see below).
- Any real provider: payments, email, texts, push, Google Calendar, n8n calls.
- Installing on a physical iPhone or Android phone.
- The agreement text and policies, legally.

## Handover pass (2026-12-20, late)
- Connection center: six statuses, owner-only Test connection, How to connect steps, wallets row. Tests: `tests/providers.test.ts` (14, simulated provider answers only) and the integrations test in `tests/platform.test.ts`.
- Provider adapters with simulated answers: success, 401, 403, 404, 429, 5xx, timeout, network failure, recovery, for Stripe, PayPal, Resend, Twilio, Google Calendar, web push, OpenAI, n8n.
- Recovery: owner can put stuck automation work and failed messages back in the queue (tested; the retried event was delivered at once).
- Commission statement labels demo entries "Simulated, no money moved"; Stripe entries "Collected by Stripe automatically"; PayPal "Owed, not paid yet".
- n8n event receiver with pinned input: genuine accepted (exec 46), forged refused (47), 13-minute-old refused (48).
- Demo data: pending quote (Diego Morales) and completed event with balance paid (Elena Ruiz) added locally and on the hosted demo (insert only, demo-guarded).
- Found and fixed: ad tracking showed "Configured, not tested" with nothing entered.
- Results: `npm test` 119/119, typecheck clean, `node --check` all JS, role-test 36/36.

## Final development pass (2026-12-20, night)

| Check | Result |
|---|---|
| Commission settlement (API) | Owner records a hand payment; admin refused (owner only); wrong amount, future date, reused reference and a second payment for a paid commission refused; Failed and Void need a reason and make the commissions owed again; demo records are `simulated`, the database refuses `manual` in the demo and any edit of a recorded amount; audit rows written |
| Commission settlement (Manager, local demo) | Record → 3 commissions Paid → duplicate 409 → Mark failed → 3 owed again; amount follows the ticked commissions; agency page shows payments, no record button, no customer details |
| Assistant | Prices, deposit, dates, area, menu, trucks; announcements only when published and current; booking rules only when set ("Tony answers personally" otherwise); paused requests offer no date; English and Spanish |
| Migration 0011 | Local and `tc-tacos-demo` (checksum equal to the file, RLS on both new tables); live untouched |
| Hosted demo credentials | 7 rotated, old passwords rejected, 0 open sessions, 0 open portal links |
| `scripts/hosted-check.mjs` | Local demo 9/11; the 2 automation checks report "secret not set" as designed |
| n8n | (2026-12-20) No credentials yet; resolved 2026-12-21: verified and published for the demo |
| Totals | `npm test` 121/121, typecheck clean |

Not done here (needs you): the hosted preview check and the four-workflow run
against it, after the Vercel and n8n credentials (FINAL_ACCEPTANCE_REPORT →
Remaining actions).
