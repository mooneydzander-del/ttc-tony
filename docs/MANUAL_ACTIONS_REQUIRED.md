# Manual actions required

What only a person can do, in dependency order. To work through it with Tony,
use [CLIENT_ONBOARDING_CHECKLIST.md](CLIENT_ONBOARDING_CHECKLIST.md). Never write
a secret in this file.

## Still open (2026-12-22)

| # | Action | Who | Needs |
|---|---|---|---|
| 1 | Business decisions (section B) | Tony | nothing |
| 2 | Provider accounts, tested first in the local provider sandbox (`npm run dev:sandbox`) (section D) | Tony + you | his sign-ins; Twilio A2P and Stripe verification take days |
| 3 | Supabase plan, live database migrations 0009–0011 and the merge to `main` (section C) | Tony's OK | his approval |
| 4 | Revoke the temporary n8n API key: n8n → Settings → n8n API → delete it (the workflows do not use it; its local copy was deleted on 2026-12-22) | You | n8n sign-in |
| 5 | Optional: delete the old per-branch `DATABASE_URL` entries in Vercel and the Production `DATABASE_URL` placeholder until launch | You | Vercel sign-in |
| 6 | Optional, before the meeting: sign in once on the hosted Manager and agency page with `.local/DEMO-ACCESS.md` (the assistant does not type passwords into hosted pages; the same staff steps pass 39/39 in the local multi-role browser test) | You | that file |

Done: the hosted demo, its data, automation secrets, the n8n credential
(restricted to the preview), all four demo workflows published and running,
rotated demo passwords, and the stale credential files removed.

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
- **Action:** take a copy of the live rows, then with the live string: `$env:APP_ENV = "live"`, `npm run db:migrate` (adds 0009, 0010 and 0011), `npm run db:seed-catalog`.
- **Check:** `npm run db:status` shows 11 applied; `/api/content` matches the website.

### C3. Production settings
**Vercel → Production only:** `APP_ENV` = `live`, `DATABASE_URL` = the **tc-tacos** pooler string, `APP_ORIGINS` = `https://ttc-tony.vercel.app` (plus any own domain).

### C4. Create the real accounts
`npm run users:create -- --role owner --email <email> --name "<name>"`, and the same with `--role agency`. Each prints a temporary password once.

### C5. Publish
Merge `platform` into `main`. This removes the test Calendly link, so first decide: turn on online requests (Manager → Booking rules) or let customers use the chat.

## D. Connect services (any order, after C)

| # | Service | Where | What to do | Cost / approval |
|---|---|---|---|---|
| D1 | n8n (live copies) | Vercel + n8n | New production secrets and credential, live copies of the four workflows: [INTEGRATION_SETUP_GUIDE.md](INTEGRATION_SETUP_GUIDE.md) → n8n, "For production later" | Existing n8n account |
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
