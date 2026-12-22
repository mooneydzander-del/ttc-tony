# Final acceptance report (updated 2026-12-22, branch `platform`)

Production (`main`, https://ttc-tony.vercel.app) and the live database
`tc-tacos` were not changed. No real payment, email, text or calendar entry was made.

**Client delivery sprint (2026-12-22):** see "Client delivery check (2026-12-22)"
below: multi-role browser run 39/39 on the local demo (all five roles signed in
through the real forms), hosted checks repeated, n8n running unattended
(257 scheduled runs in the first day, none failed), a simulated hand settlement
added to the hosted demo, stale secret files removed.

**Instant booking (2026-12-22):** standard, fully priced website requests are reserved
without a manual quote, held during checkout, confirmed only by a verified deposit,
with one $50 commission; holds expire on their own; special events stay manual.
On in the demo (local and hosted, migration 0012 applied to `tc-tacos-demo` only),
off in live. Tested: success, declined card, expired hold, two customers racing for
the last truck, duplicate payment notice, refund reversal, commission, returning
email, live stays off; mobile planner and portal checked in the browser.

Checks on the final commit: `npm test` 129/129, `npm run typecheck` clean,
`node --check` on every tracked JS file, Spanish texts complete. On the hosted
**preview** (2026-12-21, demo database `tc-tacos-demo`, migration 0011):
`scripts/hosted-check.mjs` 11/11, 16/16 pages, public booking cycle 14/14, and
all four n8n workflows tested against it and **published (demo only)**. See
"Hosted acceptance (2026-12-21)" below.

## Integration status (2026-12-22, integration gap sprint)

No provider test credentials exist yet: `.local` has no `sandbox.env`, and
Vercel Preview and Production hold no Stripe, PayPal, Resend, Twilio, Google, VAPID or
OpenAI keys. So **no integration has been tested against a real provider**.
Instead, every flow that does not need an account was tested
with provider-shaped messages (real Stripe signature scheme, PayPal order and
capture bodies, RFC 8291 push encryption, VAPID tokens).

| Integration | Status | What was proven / what is missing |
|---|---|---|
| Stripe Checkout (deposit, balance) | Implemented, awaiting credentials · verified through simulation only | Checkout request: charge on Tony's connected account (`Stripe-Account`), retry-safe idempotency key, $50 `application_fee_amount` on the deposit only, none on the balance, Spanish locale; a second click reuses the open page |
| Stripe webhooks | Verified through simulation only | Signature: wrong secret, old timestamp, tampered body and missing header all refused (401). Duplicates counted once; a decline after a payment cannot undo it; **a refund that arrives before its payment is now refused (409) so Stripe re-sends it** (fixed in this sprint; it used to be dropped) |
| Stripe refunds and reconciliation | Verified through simulation only | Running-total partial refunds (50 → 120 → 200) each recorded once; payment intent kept as the reference; commission kept after a partial refund, reversed once only when everything paid is refunded |
| Stripe Connect onboarding | Not implemented in the app (by design) | Tony connects his account in Stripe; the Manager stores the account ID and its connection test refuses an account that cannot take charges. Needs Stripe verification of Tony's business |
| $50 application fee actually collected | Requires provider approval / business verification | Only Stripe can show the fee arriving; until then the Manager calls it "simulated" (demo) or "owed" |
| PayPal checkout, capture, refunds | Implemented, awaiting credentials · verified through simulation only | Sandbox API only in tests; order body ($200.00, custom id, Spanish locale, retry-safe request id); approved → captured once; declined capture leaves the booking unpaid and retryable; an abandoned page is never reused; out-of-order refund re-sent and counted once; forged webhooks refused |
| PayPal commission | Not implemented (no automatic transfer) | PayPal pays TC Tacos in full; the $50 stays "owed" and is settled by hand (recorded in the Manager) |
| Apple Pay / Google Pay | Requires provider approval and physical device testing | No wallet code of our own: they appear on Stripe's hosted Checkout page when enabled in Stripe. Apple Pay needs Stripe's domain registration for `checkout.stripe.com` (handled by Stripe) and a real iPhone/Mac with a card; Google Pay needs Chrome with a saved card |
| Phone app (PWA) | Verified locally | Manifest (standalone, 3 icons incl. maskable), service worker (never caches `/api`), installable check passes in the browser run; session cookie survives app restarts (`__Host-`, HttpOnly, Secure) |
| Push notifications | Verified through simulation only · requires physical device testing | Encryption and VAPID verified cryptographically; delivery: sent / 410 gone (removed) / repeated failures (removed after 10, **added this sprint**) / no phone accepted → "failed". **Fixed this sprint: on a shared phone the subscription now moves to whoever turned alerts on last** (it used to stay with the previous person). Customers cannot register phones; the demo never contacts a push service. A real phone needs VAPID keys + HTTPS |
| Google Calendar | Implemented, awaiting credentials · verified through simulation only | Fixed event id per booking (no duplicates), update-or-create on move, removal on cancel, Pacific time zone, unshared-calendar error explained. Needs a service account and a calendar shared with it; the assistant did not touch any personal calendar |
| Email (Resend) | Implemented, awaiting credentials · verified through simulation only | Idempotency key = message id, retry on server errors, no retry on a rejected address, private link only in the sent copy, blocked while disconnected, demo simulated |
| SMS (Twilio) | Implemented, awaiting credentials · requires provider approval | Same retry rules; texts are opt-in. US texting needs Twilio A2P 10DLC registration (days) |
| AI assistant | Verified through simulation only (no API key) | Answers come from the database (prices, open dates, announcements, rules), admits unknown policies, falls back to the database answer when the model fails. The website chat (n8n) still uses fixed prices until Tony approves its text |
| Agreements | Verified locally | Draft → approved → new version (approved text cannot be edited), hash check before signing, signer name, time, IP and browser stored, "Print or save". **Added this sprint: in the demo every agreement carries a bilingual "DEMO: not a real agreement" stamp, also on paper**. Real wording needs Tony's (and ideally a lawyer's) approval |
| n8n automation | Verified with the actual provider (demo) | Four demo workflows published and running on Tony's n8n instance (unchanged this sprint) |

**Security review (this sprint):** certificate verification, scrypt passwords,
hashed session tokens with `__Host-` cookies, lockout and per-network throttling,
database rate limits (requests, assistant, private links, portal messages),
row-level security per role, signed webhooks, secrets only in Vercel and the
git-ignored `.local/`, `nosniff` / frame / referrer / permissions headers. Not
added: a Content-Security-Policy (it would need testing with the ad tags and
chat, and belongs to the launch checklist). Backups: Supabase's daily backups
on a paid plan; take a manual backup before the live migrations (checklist E).

## A. Fully implemented and verified

- Website in English and Spanish; content, prices, deposit and hours from the database; no price in page metadata (test).
- Booking planner with live availability (trucks, closures, notice, guest limits); requests saved; pause and reopen.
- Customer portal: quote accept/decline, typed signature with document hash, deposit and balance, messages, language and contact preferences; "Working…" notice and automatic refresh after each action.
- Manager: requests, quotes with suggested price, calendar and trucks, bookings (move, crew, cancel, complete), manual payments with no overpayment and no double counting, refunds capped at what was paid, alerts, website editing, rules, accounts, installable phone app.
- Roles and security: owner / admin / staff / agency / customer separated in the database (row level security), sign-in lockout, private portal links, demo and live separation enforced by the database stamp, TLS verified against the Supabase CA.
- Agency commission ledger: one $50 entry per paid booking, reversal on full refund, statement for TC Tacos and the agency, which never sees customer details.
- **Commission settlement** (new, migration 0011): each commission shows Owed, Paid (recorded by hand), Collected by Stripe, Payment failed (owed again), Reversed, or Refunded after payment. The owner records a hand payment (method, reference, amount, date, note); the database refuses a second standing payment for the same commission, a reused reference, a changed amount, a future date, and any edit except Failed or Void with a reason. Records say "Recorded by hand. Not a verified transfer." (live, `manual`) or "Demo record: no money moved." (demo, `simulated`); the database rejects any other combination. Every step is in the audit history. Verified by `tests/platform.test.ts` and in the local Manager (record → duplicate refused 409 → mark failed → owed again; agency sees the history, no record button).
- **Connection center** (new): six honest statuses per service, owner-only **Test connection**, step-by-step "How to connect", wallets row, last result stored; demo never shows "Connected".
- **Recovery** (new): failed messages retry with growing gaps (up to 6); stuck work is visible and the owner can **Try stuck work again**.
- Hosted demo `tc-tacos-demo` at migration 0010 with a full scenario set: new request, pending quote, deposit pending, two confirmed bookings, a completed event with balance paid, simulated commission entries.
- Chat assistant `/api/assistant` (demo and local; production still uses the n8n chat): answers from the database only: packages and prices, deposit, real date availability, area, menu, trucks, current announcements (published and in date), hours, booking status, and the booking rules that are set. Tests change a price, a rule, an announcement and the booking status and check the next answer follows; a rule that is not set gets "Tony answers personally", never a guess.

## B. Verified only through simulation

- **Every provider adapter** (Stripe, PayPal, Resend, Twilio, Google Calendar, web push, OpenAI, n8n delivery): tested with simulated provider answers for success, refused key (401), permission error (403), not found, rate limit (429), server error, timeouts, network failure, and recovery (`tests/providers.test.ts`, `tests/platform.test.ts`). **No real provider was contacted.**
- Deposits, balances and refunds in the demo use the simulated payment provider.
- The **$50 agency commission in the demo is a simulated ledger line**, labelled "Simulated, no money moved". No transfer to the agency happened and none can happen in the demo. A payment recorded by hand is a record of what the owner says was sent, in live as well as in the demo; the app never claims it verified a transfer.
- n8n: now tested for real against the hosted demo (see Hosted acceptance). What stays simulated is what the demo does with the jobs: messages are recorded as simulated, never sent.
- Stripe / PayPal sandbox payments: not run (no test keys exist yet). The safe method is ready and tested: `npm run dev:sandbox` (INTEGRATION_SETUP_GUIDE → Testing real providers safely).

## C. Needs client credentials or authorization

| Item | Who | Where described |
|------|-----|-----------------|
| Stripe platform key (test first), Tony's connected account, webhook | You + Tony | Stripe section; test with `npm run dev:sandbox` |
| PayPal app (sandbox first) and webhook | Tony | PayPal section |
| Resend domain + key; Twilio number + A2P registration; Google service account + calendar sharing; VAPID keys; OpenAI key | Tony (accounts), you (settings) | Respective sections |
| Prices, inclusions, deposit, policies, agreement text, commission terms | Tony | CLIENT_QUICK_START |
| Migrations 0009–0011 on the live database, merge to `main` | Tony's OK | PRODUCTION_LAUNCH_CHECKLIST |
| Automatic $50 via Stripe Connect or PayPal partner approval | Agency + Tony | INTEGRATION_SETUP_GUIDE → Automatic $50 transfers |

The automation set-up (Vercel variables, bypass, n8n credentials, publishing) is **done**.

## D. Needs additional development (small)

None open. Status of the items reported earlier:

| Earlier item | Status |
|---|---|
| PayPal commission payout record | **Resolved**: Record a payment, Mark failed, Void (migration 0011) |
| Live chat prices fixed in the n8n prompt | **Ready, not switched**: `/api/assistant` is database-driven and tested; production keeps the n8n chat until launch is approved (one line in `chat.js` at launch) |
| "1 bookings" grammar | **Resolved** |
| Hosted demo passwords seen during testing | **Resolved 2026-12-20**: all 7 rotated, all hosted sessions and portal links revoked; new values only in `.local/demo-credentials.hosted.json` |
| n8n cannot reach the protected preview | **Resolved 2026-12-21**: bypass + corrected credential; all four workflows pass and are published (demo) |
| Hosted preview not re-checked after `d447b34` | **Resolved 2026-12-21**: hosted check 11/11, pages 16/16, public cycle 14/14 |
| Demo refuses live connections, so the sandbox steps in the guide could not run | **Resolved**: `npm run dev:sandbox`, a separate local database for Stripe test / PayPal sandbox keys |

## E. Known bugs, risks and limitations

- Real provider behavior (declines, disputes, A2P approval, Google sharing mistakes) is unproven until real accounts exist.
- The n8n event receiver has no replay cache: a genuine event re-sent within 5 minutes is accepted again. Its only effect is a commission-ledger check, which changes nothing when the ledger is right (checked: 0 repaired), so this is safe.
- The four n8n workflows now run on schedule against the demo (every 5 minutes and daily 8:00). Unpublish them in n8n if the demo should stay quiet.
- Supabase free-plan backups are short; confirm a backup plan before launch.
- The agreement and policies are demo text; a lawyer must review Tony's real text.
- The staff, customer and agency screens were exercised by the multi-role browser test on the local demo (same code), not signed in on the hosted preview: the assistant does not type passwords into hosted sites.
- iPhone push alerts need iOS 16.4+ and the app installed to the home screen; not tried on a physical phone.
- 17 old per-branch `DATABASE_URL` entries and a duplicate `APP_ORIGINS` remain in Vercel (harmless; tidy later).

## Remaining actions

The single, current list is [MANUAL_ACTIONS_REQUIRED.md](MANUAL_ACTIONS_REQUIRED.md)
("Still open"). Work through it with Tony using
[CLIENT_ONBOARDING_CHECKLIST.md](CLIENT_ONBOARDING_CHECKLIST.md).

## Client delivery check (2026-12-22)

| Check | Where | Result |
|---|---|---|
| Five roles sign in through the real forms (owner, admin, staff, customer via private link, agency), isolated sessions | Local demo, `scripts/role-test.cjs` | PASS |
| Request → quote → accept → sign → simulated deposit (duplicate ignored) → confirmed → truck held on the calendar | Local demo | PASS |
| Exactly one $50 simulated commission; agency sees no customer details; owner and agency totals match | Local demo | PASS |
| Owner records a hand settlement once (duplicate refused, staff and agency refused); voiding makes it owed again | Local demo (new check) | PASS |
| Partial refund keeps the $50; full refund reverses it once; booking flagged | Local demo | PASS |
| Close/reopen a date, full day closes itself, staff cannot close dates, booking pause and reopen, announcement on the website | Local demo | PASS |
| Customer notification settings; email/SMS only in the simulated outbox | Local demo | PASS |
| Each role reaches only its own pages; admin may read Connections, only the owner may test or change them | Local demo (stricter check) | PASS |
| Failed work put back in the queue by the owner (Try stuck work again) | Local demo (new check) | PASS |
| Portal in Spanish on a phone, Manager in Spanish, Manager on a phone (installable), no page errors | Local demo | PASS |
| Health, database, content, availability, assistant, automation 401/200 | Hosted preview | 11/11 |
| Pages | Hosted preview | 16/16 |
| n8n: all four workflows active; 5-minute schedule 257 successful runs since 2026-12-21, none failed; daily upkeep 8:00 run succeeded | n8n instance | PASS |
| Demo isolation: payments only `simulated`; no integration in live mode; emails `simulated`/`pending` (one seeded "sent" history record with no provider) | `tc-tacos-demo` | PASS |
| Live database unchanged (8 migrations, 0001–0008) | `tc-tacos` (read-only check) | PASS |
| Provider sandbox starts (environment live, own database), refuses a live Stripe key and a `DATABASE_URL` | Local | PASS |
| Showcase: new request, outstanding quote, awaiting deposit, confirmed, upcoming, completed, simulated commissions, hand settlement `DEMO-ZELLE-0001`, 6 scheduled reminders | `tc-tacos-demo` | Present |

Found and fixed: a unit test used the UTC date for a commission settlement and
failed after 4 pm Pacific (`future_date`); it now uses the business date, as the
Manager already does. No product bug.

## Hosted acceptance (2026-12-21)

All against https://ttc-tony-git-platform-mooneydzander-dels-projects.vercel.app (Vercel-protected; demo database).

| Check | Result |
|---|---|
| n8n credential | corrected through the official n8n REST API (API key stored git-ignored); value = Bearer `AUTOMATION_SECRET` from `.local` + Vercel bypass read by the Vercel CLI; **allowed domain: the preview only**. No secret printed. |
| Events and messages (exec 58) | events + status jobs HTTP 200, `x-app-environment: demo` |
| Daily upkeep (exec 59) | reminders/expiries, ledger check (4 checked, 0 missing), weekly summary (Monday): all 200 |
| Automatic schedule | after publishing, the 5-minute workflow ran by itself (exec 68, 10:01 UTC, success). Successful runs of that workflow are now saved so the schedule can be audited; the others keep n8n's setting of not saving successful runs (failures are always saved). |
| Scheduled reminders | 4 customer event reminders queued for their dates (Dec 28 – Jan 13), not sent early |
| Event receiver | genuine signed event accepted → ledger check 200 (exec 60); forged signature refused (61); 15-minute-old event refused (62) |
| Invalid authentication | wrong automation secret → 401 (hosted check) |
| Retries | failure drill: the failing call was tried 3 times, 5 s apart (11 s), then failed (exec 63/64) |
| Failure alerts → recovery | the failed drill started **Failure alerts** (exec 65), which told 4 demo team members in the Manager (`in_app`, sent); the drill workflow was then deleted |
| Published | event receiver, events and messages, daily upkeep, failure alerts: **demo only**, every HTTP node pointing at the preview |
| Hosted check | 11/11: health, demo, database, migration 0011, content, availability, assistant ×3, wrong secret 401, right secret 200 |
| Pages | 16/16 (site, menu, packages, FAQ, contact, event page, planner, portal, Manager, agency, Spanish files, service worker, content API, sitemap, robots), all `noindex` |
| Public booking cycle | 14/14: open date → request (201) → duplicate (200, same number) → demo portal link → portal shows only this request → no session 401 → made-up link 401 → other-site request 403 → bot 422 → customer refused by Manager (403) and agency (404) APIs → unknown email not revealed |
| Demo isolation | payments all `simulated`; emails `simulated`/queued; no integration in live mode (the database refuses it) |
| Security scan | 26 known secret values: none in tracked files or git history; Supabase advisors: only "RLS on, no policy" on server-only tables (by design) |
| Regression | `npm test` 123/123, `npm run typecheck` clean |

Not done on the hosted preview (needs your sign-in, see Remaining actions): staff actions in the Manager and agency screens. They pass in the automated tests.

## Hosted automation check (earlier, 2026-12-21 morning)

## F. Client meeting instructions

Follow [CLIENT_DEMO_SCRIPT.md](CLIENT_DEMO_SCRIPT.md) (25 minutes, screen by
screen, with a backup plan). Sign-ins and links: `.local/DEMO-ACCESS.md`. Do not
reset the demo before the meeting. Say explicitly that every payment and
commission in the demo is simulated. Then use
[CLIENT_ONBOARDING_CHECKLIST.md](CLIENT_ONBOARDING_CHECKLIST.md).

## G. Production activation instructions

Follow [PRODUCTION_LAUNCH_CHECKLIST.md](PRODUCTION_LAUNCH_CHECKLIST.md) in order:
Tony's decisions → test-mode payments with `npm run dev:sandbox` → backup and migrate the
live database (with his OK) → production environment variables with **new**
secrets → merge `platform` into `main` → health check → switch services on one
at a time after **Test connection** → watch a week. Undo: turn a service off,
pause booking, or promote the previous deployment.
