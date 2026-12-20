# Final acceptance report (2026-12-20, branch `platform`)

Production (`main`, https://ttc-tony.vercel.app) and the live database
`tc-tacos` were not changed. No real payment, email, text or calendar entry was made.

Checks on the final commit: `npm test` 121/121, `npm run typecheck` clean,
`node --check` on every tracked JS file, `scripts/role-test.cjs` 36/36 on the local
demo, `scripts/hosted-check.mjs` 9/11 on the local demo (the two automation
checks need `AUTOMATION_SECRET`, which is set only in Vercel). Hosted database
`tc-tacos-demo` at migration 0011 (`20261220001100`), checked through the
Supabase connector. The hosted **preview** itself has not been re-checked
since commit `d447b34`: it is behind Vercel login (see Remaining actions).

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
- n8n event receiver: genuine / forged / 13-minute-old events tested with pinned input (executions 46–48); the HMAC credential itself is not yet set, so the live signature computation inside n8n is unproven. Schedule, stuck alert and failure alert: executions 42–45 with simulated site answers.

## C. Needs client credentials or authorization

| Item | Who | Where described |
|------|-----|-----------------|
| Put `AUTOMATION_SECRET`, `N8N_WEBHOOK_SECRET`, `N8N_WEBHOOK_URL` in Vercel Preview | You | INTEGRATION_SETUP_GUIDE → n8n, Step A (values in `.local/automation-secrets.demo.json`) |
| Create the n8n Crypto and Bearer credentials, set the site address | You | Step B |
| Decide on a Vercel "Protection Bypass for Automation" so n8n can reach the protected preview | You | Step C |
| Publish the four n8n workflows after their test | You | Step D |
| Stripe platform key, Tony's connected account, webhook | You + Tony | Stripe section |
| PayPal app and webhook | Tony | PayPal section |
| Resend domain + key; Twilio number + A2P registration; Google service account + calendar sharing; VAPID keys; OpenAI key | Tony (accounts), you (settings) | Respective sections |
| Prices, inclusions, deposit, policies, agreement text, commission terms | Tony | CLIENT_QUICK_START |
| Migrations 0009–0011 on the live database, merge to `main` | Tony's OK | PRODUCTION_LAUNCH_CHECKLIST |
| Automatic $50 via Stripe Connect or PayPal partner approval | Agency + Tony | INTEGRATION_SETUP_GUIDE → Automatic $50 transfers |

## D. Needs additional development (small)

None open. Status of the items reported earlier:

| Earlier item | Status |
|---|---|
| PayPal commission payout record | **Resolved**: Record a payment, Mark failed, Void (migration 0011) |
| Live chat prices fixed in the n8n prompt | **Ready, not switched**: `/api/assistant` is database-driven and tested; production keeps the n8n chat until launch is approved (one line in `chat.js` at launch) |
| "1 bookings" grammar | **Resolved** |
| Hosted demo passwords seen during testing | **Resolved 2026-12-20**: all 7 rotated, all hosted sessions and portal links revoked; new values only in `.local/demo-credentials.hosted.json` |
| n8n cannot reach the protected preview | **Open, owner decision** (Step C) |
| Hosted preview not re-checked after `d447b34` | **Open**: needs your sign-in or a bypass value, then `scripts/hosted-check.mjs` |

## E. Known bugs, risks and limitations

- Real provider behavior (declines, disputes, A2P approval, Google sharing mistakes) is unproven until real accounts exist.
- n8n cannot reach the protected preview without a bypass secret (Step C).
- Supabase free-plan backups are short; confirm a backup plan before launch.
- The agreement and policies are demo text; a lawyer must review Tony's real text.
- The agency page was checked locally and through role tests, not by an agency person on the hosted preview.
- iPhone push alerts need iOS 16.4+ and the app installed to the home screen; not tried on a physical phone.
- 17 old per-branch `DATABASE_URL` entries and a duplicate `APP_ORIGINS` remain in Vercel (harmless; tidy later).
- `.local/demo-credentials.hosted.2026-12-15.json` holds older demo passwords that no longer work; delete it when convenient.

## Remaining actions (the only list)

Yours, before the training:
- [ ] Vercel → `ttc-tony` → Settings → Environment Variables → **Preview**: `AUTOMATION_SECRET`, `N8N_WEBHOOK_SECRET`, `N8N_WEBHOOK_URL` (values in `.local/automation-secrets.demo.json`), then redeploy `platform`.
- [ ] n8n: create the Crypto (HMAC) and Bearer credentials with the same values; set the site address in the four workflows (INTEGRATION_SETUP_GUIDE Step B).
- [ ] Decide on a Vercel Protection Bypass for Automation (Step C). Without it, n8n and `scripts/hosted-check.mjs` cannot reach the preview.
- [ ] Then tell me: I run `node scripts/hosted-check.mjs <preview>` and test all four workflows against the hosted demo (event receiver, events and messages, daily upkeep, failure alerts), and only then publish them.
- [ ] Sign in to the hosted Manager once by hand (owner, new password from the `.local` file) to check Connections, Try stuck work again, the commission screen and one customer booking cycle; I drive the rest.

Tony's, at or after the training:
- [ ] Business decisions (CLIENT_QUICK_START): prices, inclusions, booking rules, cancellation text, agreement, commission terms and how the agency is paid.
- [ ] Accounts: Stripe (and Connect, if the $50 should be automatic), PayPal, Resend, Twilio, Google, OpenAI.
- [ ] OK for migrations 0009–0011 on the live database and the merge to `main` (PRODUCTION_LAUNCH_CHECKLIST).

## F. Client meeting instructions

Follow [CLIENT_DEMO_GUIDE.md](CLIENT_DEMO_GUIDE.md): health check, owner sign-in
from `.local/demo-credentials.hosted.json`, optional **Reset the demo**, then the
six-step script (website → request → Tony's phone → customer portal → money and
agency → decisions). Hand Tony [CLIENT_QUICK_START.md](CLIENT_QUICK_START.md).
Say explicitly that every payment and commission in the demo is simulated.

## G. Production activation instructions

Follow [PRODUCTION_LAUNCH_CHECKLIST.md](PRODUCTION_LAUNCH_CHECKLIST.md) in order:
Tony's decisions → test-mode connections on the demo → backup and migrate the
live database (with his OK) → production environment variables with **new**
secrets → merge `platform` into `main` → health check → switch services on one
at a time after **Test connection** → watch a week. Undo: turn a service off,
pause booking, or promote the previous deployment.
