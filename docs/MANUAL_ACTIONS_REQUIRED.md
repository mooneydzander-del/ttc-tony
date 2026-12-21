# Manual actions required

In dependency order. The short version is [OWNER_SETUP_CHECKLIST.md](OWNER_SETUP_CHECKLIST.md).
Never write a secret in this file.

## Consolidated checklist (2026-12-21) — what is still open

| # | Action | Who | Needs |
|---|---|---|---|
| 1 | Sign in once on the hosted Manager (owner) and agency page to run the staff side of one booking (A5) | You | the passwords in `.local/demo-credentials.hosted.json` |
| 2 | Business decisions (section B) | Tony | nothing |
| 3 | Provider accounts; test payments with `npm run dev:sandbox` first (section D) | Tony + you | his sign-ins |
| 4 | Live database migrations and merge to `main` (section C) | Tony's OK | his approval |
| 5 | Optional tidying: Vercel duplicates (A6, A4), revoke the n8n API key after training, delete the stale 2026-12-15 credentials file | You | Vercel / n8n sign-in |

Everything for the online demo and its automation (A1–A3, A7, A9, A10) is **done**.

## A. Finish the online demo (about 10 minutes, no cost)

### A1. Correct the demo database password (done 2026-12-20, 22:10)
- **Done:** the preview reaches tc-tacos-demo; `/api/health` answers 200 with schema 0010.
- **Where:** supabase.com → `tc-tacos-demo` → Connect → Transaction pooler; then vercel.com → `ttc-tony` → Settings → Environment Variables. Steps: [VERCEL_SETUP.md](VERCEL_SETUP.md).
- **Setting:** `DATABASE_URL`, **Preview only**, for all preview branches. **Why:** the saved one was refused (wrong password, code 28P01) and was saved once per old branch, so the `platform` preview has none. Exact steps: "Correct the Preview settings" in [VERCEL_SETUP.md](VERCEL_SETUP.md).
- **Needs:** your Supabase and Vercel sign-in. No payment.
- **Unlocks:** the whole demo online. **Check:** `/api/health` on the preview answers 200.

### A2. Bring the demo database up to date (done 2026-12-20)
- **Done through the Supabase connector:** migration 0010 applied to tc-tacos-demo only; its schema was compared with the local rehearsal (columns, constraints, policies, triggers, indexes, grants, functions: identical) and the ledger holds 10 migrations with matching checksums. Demo data added with inserts only (no reset): agency account, demo booking rules, simulated connections, demo agreement, price rules, code DEMO10, one $50 entry per paid booking, one new request. Existing accounts and passwords kept.
- The steps below are only needed to redo it from this computer.
- **Where:** PowerShell in the project folder, with the same string in a git-ignored `.env.local` as `DATABASE_URL`.
- **Action:** `$env:APP_ENV = "demo"`, then `npm run db:migrate`, then `npm run demo:provision`. This rebuilds fictional demo data and writes new demo passwords to `.local/`.
- **Why:** the hosted demo has migrations 1–9; the booking platform is migration 10.
- **Checked 2026-12-20:** the hosted ledger matches the files (9 of 9 checksums). 0010 only widens four check constraints (supersets of the current ones) and adds tables, columns and policies; the hosted data has nothing it would reject. Rehearsed on a copy of the pre-platform local demo: applied in 0.4 s, all users, bookings and payments kept.
- **Check:** `npm run db:status` shows 10 applied. Remove `DATABASE_URL` from `.env.local` afterwards to return to the local demo.

### A3. Allow the platform preview address (done)
- **Done:** requests from the preview address are accepted (a booking request was sent online).
- **Done 2026-12-20:** `platform` is pushed; its preview is https://ttc-tony-git-platform-mooneydzander-dels-projects.vercel.app (Vercel login).
- **Action:** add that address to `APP_ORIGINS` (Preview), then redeploy.
- **Check:** sign in at `/manager` on the preview with the demo owner account.

### A5. Sign in once on the preview so the online transaction can finish
- **Where:** the preview `/manager`, in the browser pane of this app, with the demo **owner** account from `.local/demo-credentials.hosted.json` (password manager or copy from the file; never paste it into chat).
- **Why:** sending the quote and the refund are staff actions; the assistant does not type passwords into hosted sites.
- **Then:** the assistant sends the quote for request no. 5, accepts, signs and pays the simulated deposit in the portal, checks the $50 commission, refunds, and checks the agency page (that last check needs the agency account signed in the same way).

### A6. Tidy the Vercel settings (optional)
- Delete the 17 old per-branch Preview `DATABASE_URL` entries and the duplicate `APP_ORIGINS` entry; keep one all-preview entry of each plus the `platform` ones.

### A4. Check the Production `DATABASE_URL`
- **Where:** Vercel → Environment Variables. It was saved together with the demo one and may hold the demo string.
- **Action:** delete it until step C3. Also delete the three unused `NEXT_PUBLIC_…` entries.

## B. Decisions from TC Tacos (no account needed)

| Decision | Where it goes | Until then |
|---|---|---|
| Opening hours, public phone and email | Manager → Website | Not shown |
| Guest limits, notice, event length, setup time | Manager → Booking rules | No limit shown; Tony reviews |
| Prices beyond the three packages, travel, extras | Manager → Price rules, Packages | Tony sets each quote |
| When the balance is due, refund and cancellation policy | Manager → Booking rules | Blank, not shown |
| Agreement text (have a lawyer read it) | Manager → Agreement | No agreement can be sent live |
| $50 commission agreement between agency and TC Tacos | Manager → Agency commission → Approve | No commission is recorded |

## C. Go live (needs your explicit approval at each step)

### C1. Choose a Supabase plan
Free projects go to sleep after idle days, which would stop bookings. **Where:** supabase.com → organization → Billing. **Paid subscription**, your decision.

### C2. Back up and update the live database
- **Action:** take a copy of the live rows, then with the live string: `$env:APP_ENV = "live"`, `npm run db:migrate` (adds 0009 and 0010), `npm run db:seed-catalog`.
- **Check:** `npm run db:status` shows 10 applied; `/api/content` matches the website.

### C3. Production settings
**Vercel → Production only:** `APP_ENV` = `live`, `DATABASE_URL` = the **tc-tacos** pooler string, `APP_ORIGINS` = `https://ttc-tony.vercel.app` (plus any own domain).

### C4. Create the real accounts
`npm run users:create -- --role owner --email <email> --name "<name>"`, and the same with `--role agency`. Each prints a temporary password once.

### C5. Publish
Merge `platform` into `main`. This removes the test Calendly link, so first decide: turn on online requests (Manager → Booking rules) or let customers use the chat.

## D. Connect services (any order, after C)

| # | Service | Where | What to do | Cost / approval |
|---|---|---|---|---|
| D1 | n8n schedule | Vercel + n8n | See [AUTOMATION_REGISTRY.md](AUTOMATION_REGISTRY.md), "Switch on" | Existing n8n account |
| D2 | Email | resend.com | Verify the sending domain, create an API key: `EMAIL_API_KEY`, `EMAIL_FROM` | Free tier; needs an own domain |
| D3 | Stripe Connect | dashboard.stripe.com | Agency account with Connect; TC Tacos joins as a connected account (its own identity check). Webhook for **connected accounts** to `https://<site>/api/webhooks/stripe`: `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `checkout.session.expired`, `charge.refunded` | Client account and Stripe approval; fees per payment |
| D4 | PayPal (instead of Stripe) | developer.paypal.com | REST app in TC Tacos' business account; webhook to `/api/webhooks/paypal`: `CHECKOUT.ORDER.APPROVED`, `PAYMENT.CAPTURE.COMPLETED`, `PAYMENT.CAPTURE.DENIED`, `PAYMENT.CAPTURE.REFUNDED` | Client account; commission is invoiced, not split |
| D5 | Texts | twilio.com | Number plus US business texting registration (A2P 10DLC) | Paid; approval can take days |
| D6 | Phone notifications | PowerShell | `npx web-push generate-vapid-keys`; `VAPID_SUBJECT` is `mailto:` plus a contact address | Free |
| D7 | Google Calendar | console.cloud.google.com | Enable Calendar API, create a service account key, share TC Tacos' calendar with its address ("Make changes to events") | Free; client's calendar |
| D8 | Assistant | platform.openai.com | API key with a spending limit | Paid by use |
| D9 | Ads | Google Ads, Meta Events Manager | Copy the tag and pixel IDs into Connections | Client accounts |

**Check for each:** Manager → Connections shows "On" and nothing missing, then
run one small real test before announcing it (D3/D4: use test mode first).

### D10. Update the chat assistant
The live chat workflow `YwuMiZDr3Q6JVrZU` still has fixed prices and mentions
the old booking calendar. The database-driven assistant (`/api/assistant`) is
ready and tested on the demo. At C5 either point `chat.js` at it for live (one
line) or update the workflow prompt; add any new domain to its allowed addresses.

## A7. Automation secrets into Vercel and n8n (done 2026-12-21)
Values are in the git-ignored `.local/automation-secrets.demo.json` (never printed).
The Vercel CLI here is not signed in and the n8n connector cannot create credentials,
so these steps are yours: docs/INTEGRATION_SETUP_GUIDE.md → n8n, Steps A–D
(Vercel Preview env, n8n Crypto + Bearer credentials, protection-bypass decision, test then publish).

## A8. Hosted demo credentials rotated (done 2026-12-20)
- **Done:** all 7 hosted demo accounts have new passwords; every hosted session
  and portal link was revoked. Only hashes went to `tc-tacos-demo` (inside a
  block that refuses any database not stamped `demo`). The new passwords are only
  in `.local/demo-credentials.hosted.json`.
- **Your action:** sign in again with the new owner password; delete the stale
  `.local/demo-credentials.hosted.2026-12-15.json` when convenient.
- Migration 0011 (commission settlement) is applied to `tc-tacos-demo` and
  the local databases; live stays at 0008.

## A9. n8n credentials assigned (done 2026-12-21)
- **Done:** "TC Tacos Demo - Automation" (Bearer) on all 7 HTTP Request nodes of
  the four workflows; "TC Tacos Demo - Signing Secret" (Crypto) on the event
  receiver's signature node; the placeholder address replaced with the
  `platform` preview. All four stay **unpublished**.
- **Verified:** the n8n signing secret equals the website's `N8N_WEBHOOK_SECRET`
  (execution 49: genuine signed event accepted, stops before any commission
  call; execution 50: forged signature refused).
- **Blocked:** the preview answers n8n with Vercel's sign-in wall (401 from
  Vercel, not from the app), so the Bearer secret and the scheduled jobs cannot
  reach the demo yet; the three Vercel variables could not be read because the
  Vercel connector needs team access approved.
- **Your action:** (1) approve Vercel team access for the connector when asked;
  (2) Vercel → `ttc-tony` → Settings → Deployment Protection → Protection
  Bypass for Automation → create one; then in n8n change "TC Tacos Demo -
  Automation" to type **Custom Auth** with
  `{"headers":{"Authorization":"Bearer <AUTOMATION_SECRET>","x-vercel-protection-bypass":"<bypass value>"}}`
  (or tell me and I switch the nodes to a new Custom Auth credential you create).

## A10. Hosted automation token (done 2026-12-21)
- **Done 10:00:** credential corrected through the n8n REST API with a one-time
  API key (stored only in `.local/`), limited to the preview domain; all four
  workflows tested against the hosted demo and published (demo only).
  Details: FINAL_ACCEPTANCE_REPORT → Hosted acceptance.
- **Done:** Custom Auth credential "TC Tacos Demo - Hosted Automation" on all 7
  HTTP Request nodes; Vercel bypass works; Preview variables present.
- **Blocked:** the app answers `401 bad_secret`: the Bearer value in that
  credential differs from Vercel's `AUTOMATION_SECRET`.
- **Your action:** edit the credential so the header reads
  `Authorization: Bearer <AUTOMATION_SECRET>` with exactly the Vercel value.
  Workflows stay unpublished until it passes.
- **2026-12-21 08:52 retest** after the secret update and redeploy `e4d965a`:
  still `401 bad_secret` (executions 53–55). Next: run `scripts/hosted-check.mjs`
  with `VERCEL_BYPASS` (FINAL_ACCEPTANCE_REPORT, Remaining actions) to find
  which side differs. Workflows stay unpublished.
- **2026-12-21 09:3x:** Vercel `platform` secret corrected in place by CLI and
  redeployed (`7ebfb5f`); direct check through `vercel curl` passes (200). The
  remaining mismatch is the token inside the n8n credential. Paste
  `.local/n8n-hosted-automation-credential.json` into it (replace only the
  bypass placeholder).
