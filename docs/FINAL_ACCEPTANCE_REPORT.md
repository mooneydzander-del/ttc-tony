# Final acceptance report (2026-12-21, branch `platform`)

Production (`main`, https://ttc-tony.vercel.app) and the live database
`tc-tacos` were not changed. No real payment, email, text or calendar entry was made.

Checks on the final commit: `npm test` 123/123, `npm run typecheck` clean,
`node --check` on every tracked JS file, Spanish texts complete. On the hosted
**preview** (2026-12-21, demo database `tc-tacos-demo`, migration 0011):
`scripts/hosted-check.mjs` 11/11, 16/16 pages, public booking cycle 14/14, and
all four n8n workflows tested against it and **published (demo only)**. See
"Hosted acceptance (2026-12-21)" below.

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
- The agency page was checked locally and through role tests, not by an agency person on the hosted preview.
- iPhone push alerts need iOS 16.4+ and the app installed to the home screen; not tried on a physical phone.
- 17 old per-branch `DATABASE_URL` entries and a duplicate `APP_ORIGINS` remain in Vercel (harmless; tidy later).
- `.local/demo-credentials.hosted.2026-12-15.json` holds older demo passwords that no longer work; delete it when convenient.

## Remaining actions (the only list)

Yours:
- [x] Vercel Preview variables, bypass, n8n credential (corrected through the n8n API on 2026-12-21, limited to the preview domain), all four workflows tested and published.
- [ ] Sign in to the hosted Manager once by hand (owner, password from `.local/demo-credentials.hosted.json`), and the agency account once, to check the staff-side cycle on the hosted demo: send quote → customer accepts, signs, pays the simulated deposit → $50 entry → record a hand payment → refund. The assistant does not type passwords into hosted sites; every step passes in the automated tests on the same code.
- [ ] Optional: revoke the n8n API key after the training (n8n → Settings → n8n API) and delete `.local/n8n-api-key.txt`; delete the stale `.local/demo-credentials.hosted.2026-12-15.json`.

Tony's, at or after the training:
- [ ] Business decisions (CLIENT_QUICK_START): prices, inclusions, booking rules, cancellation text, agreement, commission terms and how the agency is paid.
- [ ] Accounts: Stripe (and Connect, if the $50 should be automatic), PayPal, Resend, Twilio, Google, OpenAI. Test payment providers first with `npm run dev:sandbox`.
- [ ] OK for migrations 0009–0011 on the live database and the merge to `main` (PRODUCTION_LAUNCH_CHECKLIST).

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

Follow [CLIENT_DEMO_GUIDE.md](CLIENT_DEMO_GUIDE.md): health check, owner sign-in
from `.local/demo-credentials.hosted.json`, optional **Reset the demo**, then the
six-step script (website → request → Tony's phone → customer portal → money and
agency → decisions). Hand Tony [CLIENT_QUICK_START.md](CLIENT_QUICK_START.md).
Say explicitly that every payment and commission in the demo is simulated.

## G. Production activation instructions

Follow [PRODUCTION_LAUNCH_CHECKLIST.md](PRODUCTION_LAUNCH_CHECKLIST.md) in order:
Tony's decisions → test-mode payments with `npm run dev:sandbox` → backup and migrate the
live database (with his OK) → production environment variables with **new**
secrets → merge `platform` into `main` → health check → switch services on one
at a time after **Test connection** → watch a week. Undo: turn a service off,
pause booking, or promote the previous deployment.
