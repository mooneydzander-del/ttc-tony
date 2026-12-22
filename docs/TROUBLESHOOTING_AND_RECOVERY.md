# Troubleshooting and recovery

Find the symptom, do the check, apply the fix. Never paste a secret into chat,
a ticket or a screenshot while troubleshooting.

## First check, always

1. Open `/api/health` on the site in question.
   **Expected:** `"ok":true,"database":"connected"` and the right `"environment"`
   (`demo` on the preview, `live` on production).
2. If it answers **503** with an environment message: `APP_ENV` and the
   database stamp disagree. That is a safety stop, not a bug. Fix the Vercel
   variable for that environment; never change the database stamp.

## Symptoms

| Symptom | Check | Fix |
|---|---|---|
| Whole site down / blank | Vercel → Deployments: last build state | Redeploy, or promote the previous good deployment |
| Preview asks for a Vercel login | Expected: the demo is protected | Sign in with a Vercel team account; do not disable protection |
| First load is slow, then fine | Supabase free plan pauses idle projects | Wait and reload; for live, use a plan that does not pause |
| `/api/health` says `database` not connected | Supabase → project status; Vercel `DATABASE_URL` for that environment | Resume the project; correct the pooler connection string; redeploy |
| Manager sign-in refused | Right account for this site (hosted vs local passwords differ) | After 5 failures wait 15 minutes; the owner can reset a staff password; demo: passwords in `.local/DEMO-ACCESS.md` |
| Website shows no open dates | Manager → Calendar (blocked days, trucks), Home → Website bookings (Paused/Closed?), Booking rules (notice) | Unblock the day, reopen bookings, or pick a later month |
| Customer's private link does not open | Links last 7 days and can be withdrawn | Manager → the booking → send a new link |
| Quote sent but customer saw nothing | Manager → More → Sent messages (status and error per message) | Demo: messages are only recorded ("Simulated"). Live: check the email/text connection, then resend |
| Payment "did not go through" | Payments → the booking; Stripe/PayPal → Webhooks → recent deliveries | The customer can pay again from the portal; nothing is charged twice |
| Paid, but booking not confirmed | Provider webhook deliveries must be 2xx | Fix the webhook secret/ID in Vercel, redeploy, resend the event from the provider dashboard |
| Commission missing or doubled | More → Agency commission; the daily upkeep's ledger check repairs gaps | Wait for the 8:00 run or run "events and messages" in n8n; entries are never doubled (one per booking) |
| Recorded a hand settlement by mistake | Agency commission → Payments to the agency | **Void** (Void this record) with a reason; the commission is owed again |
| Settlement refused "future date" | Dates are in Pacific time | Use today's or an earlier date |
| A connection test fails | The message names the missing setting or the provider's answer | See the reference card in [INTEGRATION_SETUP_GUIDE.md](INTEGRATION_SETUP_GUIDE.md) |
| n8n alerts in the Manager | n8n → Executions of "TC Tacos: …" | 401 = automation secret differs between Vercel and n8n; 403/login page = bypass header missing (demo); fix, then rerun the workflow by hand |
| Work stuck after many retries | Manager → More → Connections → n8n section | **Try stuck work again** (owner): failed work goes back in the queue once |
| Phone gets no alerts | Manager installed to the home screen? Notifications allowed? | Reinstall from the browser, More → Notifications → on (iPhone: iOS 16.4+) |
| Spanish text missing | `npm test` reports missing translations | Add the entry to `lang.js` (site) or `manager/es.js` (Manager) |

## Recovery after an incident

- **Bad deploy:** Vercel → Deployments → the previous good one → **Promote**
  (production) or redeploy the previous commit (preview).
- **Provider outage:** payments and messages wait; events are retried with
  growing gaps (up to 6 tries), then **Try stuck work again**.
- **Leaked secret:** create a new value at the provider (or a new random value
  for `AUTOMATION_SECRET` / `N8N_WEBHOOK_SECRET`), update Vercel and the matching
  n8n credential, redeploy, test, then revoke the old one.
- **Demo looks messy:** Manager → More → Connections → **Reset the demo**
  (demo only; the live database refuses it). Note: this removes records added
  after provisioning, including the showcase completed event and settlement.
- **Live data question:** the live database keeps an audit record of every
  change; ask before restoring anything from a backup.

## Who to call

| Area | Where |
|---|---|
| Hosting and deploys | Vercel dashboard, project `ttc-tony` |
| Database | Supabase, projects `tc-tacos` (live) and `tc-tacos-demo` |
| Automations | n8n instance, workflows named "TC Tacos: …" |
| Payments | Stripe / PayPal dashboards (Tony's accounts) |
