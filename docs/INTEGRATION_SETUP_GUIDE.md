# Integration setup guide

How to connect every outside service. The pattern is always the same:

1. Create the account or key **at the provider** (Tony signs in himself for his own accounts).
2. Put secret values in **Vercel → Project `ttc-tony` → Settings → Environment
   Variables**, for the right environment (Preview `platform` for the demo,
   Production for live). Never in the Manager, git, chat or screenshots.
3. Redeploy (push a commit, or Vercel → Deployments → Redeploy).
4. Manager → More → **Connections** → the service → fill the non-secret option
   (account ID, calendar ID, model) → **Test connection**.
5. Live only: set Status to **On**. The demo can only use "Simulated"; the live
   system refuses "Simulated". **Test connection** only reads, so it also works
   on the demo with test/sandbox keys; a real test-mode *payment* cannot run on
   the demo. For that use the provider sandbox below.

Tests only read: they never take a payment, send a message, write a calendar
entry or ask the AI a question. A passing test in sandbox/test mode says so.

![Connection detail](screenshots/09b-connection-detail.png)

Abbreviation: **Env** = Vercel environment variable.

---

## n8n (scheduled jobs and the event receiver): your own infrastructure

Workflows in the n8n instance (all **unpublished** today):

| Workflow | ID | Does |
|----------|----|------|
| TC Tacos: event receiver | `AjuF4BByMQK5tsEI` | Accepts signed website events, refuses forged or older than 5 minutes |
| TC Tacos: events and messages | `H2CgV60wdCzYxvLr` | Every 5 minutes: sends due messages, retries, alerts when work is stuck |
| TC Tacos: daily upkeep | `qPE6Ehc8Pex8PPQ8` | 8:00 daily: reminders, follow-ups, expiries, commission check; weekly summary |
| TC Tacos: failure alerts | `9XZlObJLl7WomxPr` | Any workflow failure becomes an alert in the Manager |

Secrets were generated on 2026-12-20 into the git-ignored file
`.local/automation-secrets.demo.json` (two independent 64-character values).
Open it in your editor; copy each value straight into the field below.

**Step A: Vercel (Preview, branch `platform`)**
- Env `AUTOMATION_SECRET` = the file's `AUTOMATION_SECRET`.
- Env `N8N_WEBHOOK_SECRET` = the file's `N8N_WEBHOOK_SECRET`.
- Env `N8N_WEBHOOK_URL` = `https://devoted-cedar-831191.hostingersite.com/webhook/tc-tacos-events`
  (the event receiver's Production URL; it answers only after the workflow is published).
- Mark the first two **Sensitive**. Redeploy.

**Step B: n8n credentials** (n8n → Credentials → Create)
1. Type **Crypto** ("HMAC secret"), name `TC Tacos demo event secret`, secret =
   `N8N_WEBHOOK_SECRET`. Open "TC Tacos: event receiver" → node **Work out the
   signature** → select this credential.
2. Type **Header Auth / Bearer Auth** ("HTTP Bearer"), name `TC Tacos demo
   automation`, token = `AUTOMATION_SECRET`. Select it in every **HTTP Request**
   node of the four workflows.
3. In the same HTTP Request nodes replace `https://YOUR-SITE-ADDRESS` with the site
   address (demo: the preview address; live: `https://ttc-tony.vercel.app`).

**Step C: let n8n through the preview protection (your decision).**
The demo preview requires a Vercel login, which n8n cannot do. Options:
- *Vercel → Settings → Deployment Protection → Protection Bypass for Automation*:
  creates a secret that n8n sends as the header `x-vercel-protection-bypass`.
  Protection stays on for people; only requests carrying the secret pass.
  Add it to the HTTP Request nodes as a header (store it as an n8n credential).
- Or test n8n only against production after launch (no bypass needed: production is public).

**Step D: test, then publish.** In n8n run "TC Tacos: events and messages"
once by hand. **Expected:** "Process events and send messages" answers 200 with
counts. In the Manager press **Test connection** on n8n. **Expected:** "n8n
accepted a signed test event." Then publish the workflows (demo first).

Already proven (2026-12-20, n8n executions 46–48, simulated input): a genuine
recent event is accepted and triggers the commission check; a forged signature
and a 13-minute-old event are refused. Executions 42–45 proved the schedule,
stuck-work alert and failure-alert paths. Replays inside the 5-minute window
are harmless: the website ignores repeated events (idempotency keys) and the
commission check only reads.

**Changing an n8n credential later (2026-12-21 state):** the credential
"TC Tacos Demo - Hosted Automation" (Custom Auth, allowed domain: the preview
only) was written through n8n's REST API (`PATCH /api/v1/credentials/<id>`)
with an n8n API key kept in `.local/n8n-api-key.txt`. All four workflows are
published for the demo. For production, create a separate credential for the
production address; never reuse the demo one.

---

## Stripe (cards, Apple Pay, Google Pay)

Model: **Stripe Connect, direct charges.** Customers pay TC Tacos' own Stripe
account; the agency's $50 is taken as an application fee by Stripe automatically.

1. The platform Stripe account (the account that runs the website) → Developers →
   API keys → secret key. Start with **test mode** (`sk_test_…`).
   Env `STRIPE_SECRET_KEY`.
2. Tony creates or connects his Stripe account to the platform (Connect →
   Accounts → "Create" or an onboarding link) and finishes onboarding (bank,
   identity). Copy his account ID `acct_…`.
3. Developers → Webhooks → Add endpoint `https://<site>/api/webhooks/stripe`,
   **"Listen to events on Connected accounts"**, events:
   `checkout.session.completed`, `checkout.session.async_payment_succeeded`,
   `checkout.session.async_payment_failed`, `checkout.session.expired`,
   `charge.refunded`. Signing secret → Env `STRIPE_WEBHOOK_SECRET`.
4. Manager → Connections → Stripe Connect → Stripe account ID → **Test connection**.
   **Expected:** "Stripe test mode: the account is reachable and can take test payments."
   "Cannot take card payments yet" means onboarding is unfinished.
5. Connections → Payment processor → choose Stripe → On (live).
6. Wallets: Stripe Dashboard → Settings → Payment methods → Apple Pay / Google Pay on.
   They appear on Stripe's payment page automatically; nothing to set here.

## PayPal (PayPal, Venmo in the US)

1. developer.paypal.com → Apps & Credentials → **Sandbox** → Create App.
   Env `PAYPAL_CLIENT_ID`, `PAYPAL_CLIENT_SECRET`.
2. In the app → Webhooks → Add `https://<site>/api/webhooks/paypal`, events
   `CHECKOUT.ORDER.APPROVED`, `PAYMENT.CAPTURE.COMPLETED`, `PAYMENT.CAPTURE.DENIED`,
   `PAYMENT.CAPTURE.REFUNDED`. Webhook ID → Env `PAYPAL_WEBHOOK_ID`.
3. Connections → PayPal → Environment `sandbox` → Test connection.
   **Expected:** "PayPal sandbox: the app keys work."
4. For live, repeat with the **Live** app and Environment `live`.
5. PayPal cannot split money: each paid booking adds the agency's $50 as
   **"Owed, not paid yet"**. TC Tacos pays the agency separately.

## Email (Resend)

1. resend.com → Domains → add the sending domain → add the DNS records it shows → wait for **Verified**.
2. API Keys → create (Sending access is enough). Env `EMAIL_API_KEY`.
3. Env `EMAIL_FROM` = `TC Tacos Catering <bookings@your-domain>`.
4. Connections → Transactional email → Replies go to (Tony's inbox) → Test connection.
   **Expected:** "domain is verified", or with a sending-only key "Resend accepted the key".

## Text messages (Twilio)

1. twilio.com → buy a number that can send SMS; for US numbers complete **A2P 10DLC** registration (takes days).
2. Env `SMS_ACCOUNT_ID` (Account SID `AC…`), `SMS_API_KEY` (Auth Token), `SMS_FROM` (`+1509…`).
3. Connections → Text messages → Test connection. **Expected:** "Twilio: the account is active."
   A trial account says texts reach only verified numbers.
4. Customers receive texts only if they ticked texts in their portal preferences.

## Google Calendar (one way: confirmed events copied to Tony's calendar)

1. console.cloud.google.com → new project → enable **Google Calendar API**.
2. IAM → Service accounts → create → Keys → Add key → JSON. Env
   `GOOGLE_SERVICE_ACCOUNT_JSON` = the whole file content.
3. Tony: Google Calendar → his calendar → Settings → Share with specific people →
   the service account email → **Make changes to events**. Copy the Calendar ID
   (Integrate calendar section).
4. Connections → Google Calendar → Calendar ID → Test connection.
   **Expected:** "the calendar is shared and reachable". "Cannot see that calendar" = step 3 missing.

## Phone notifications (web push)

1. Generate keys once on your computer:
   ```powershell
   npx web-push generate-vapid-keys
   ```
2. Env `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (`mailto:` + Tony's email).
3. Connections → Phone notifications → Test connection (checked on the server, no alert sent).
4. On the phone: install the Manager to the home screen, open it from there →
   More → Notifications → turn on alerts. iPhone needs iOS 16.4 or later.

## OpenAI (smarter chat answers, optional)

1. platform.openai.com → Billing → set a monthly limit → API keys → create.
   Env `OPENAI_API_KEY`.
2. Connections → Catering assistant (AI) → AI model (a current model name from
   OpenAI's model list) → Test connection. **Expected:** "the key works and model … is available."
3. Without it the chat still answers from the database (prices, deposit, real
   dates, announcements, hours, booking rules). With it, the model gets only
   those same facts and may only rephrase them.

## Ad conversion tracking (optional)

Connections → Ad conversion tracking → Google tag ID (`G-…`/`AW-…`) and/or Meta
pixel ID. No secret. Live only.

---

## Testing real providers safely (provider sandbox)

The demo database refuses live connections and the live database must never
hold test payments. So real Stripe test-mode and PayPal sandbox payments run in
a **third, local-only database** on this computer:

1. Create `.local/sandbox.env` (git-ignored) with the **test** values, e.g.
   `STRIPE_SECRET_KEY=sk_test_…`, `STRIPE_WEBHOOK_SECRET=whsec_…` (from
   `stripe listen`), `PAYPAL_CLIENT_ID=…`, `PAYPAL_CLIENT_SECRET=…`,
   `PAYPAL_WEBHOOK_ID=…`.
2. `npm run sandbox:setup` once (database `.local/pgdata-sandbox`, stamped
   `live`, prices and menu only, no people).
3. `$env:TCT_SANDBOX="1"; npm run users:create -- --role owner --email you@example.com --name "Sandbox Owner"`
   (prints a one-time password).
4. `npm run dev:sandbox` → http://localhost:3458. In the Manager: Connections →
   Stripe / PayPal → Test connection → On; Payment processor → Stripe or PayPal.
5. Stripe webhooks: `stripe listen --forward-to localhost:3458/api/webhooks/stripe`.
   Then book a date, accept the quote in the portal and pay with Stripe's test
   card `4242 4242 4242 4242`, or a PayPal sandbox buyer.

Guards (tested): live Stripe keys (`sk_live_`/`rk_live_`) and `DATABASE_URL`
are refused; PayPal always calls its sandbox API; email, text, push, Google
Calendar, n8n and OpenAI settings are dropped, so nobody receives anything.
Results there are "verified in provider test mode", never "live".

## Adding credentials needs no new code

Every service above is fully built. Adding the settings and pressing Test is
enough. Exceptions:
- **Live chat via n8n** (`YwuMiZDr3Q6JVrZU`) still holds fixed prices in its
  prompt. At launch either point `chat.js` to `/api/assistant` for live as well
  (one line), or update that workflow's prompt when prices change.
- **Paying out PayPal-owed commission** is done outside the app (PayPal,
  Zelle, check) and then recorded in Manager → Agency commission → Record a
  payment. That record is the owner's word, never a verified transfer.

## Automatic $50 transfers to the agency: exact remaining requirements

**Stripe (already built in code: direct charge with an application fee).**
1. The agency (or whoever receives the $50) owns a **Stripe platform account**
   with **Connect** enabled, business verification complete and payouts on.
2. Tony's Stripe account is **connected** to that platform (Standard
   connected account, OAuth or account link). His account ID `acct_…` goes in
   Connections → Card payments (Stripe) → Stripe account; the platform secret
   key in Vercel `STRIPE_SECRET_KEY`.
3. Webhook endpoint `https://<site>/api/webhooks/stripe` with events
   `checkout.session.completed`, `checkout.session.async_payment_succeeded`,
   `checkout.session.async_payment_failed`, `checkout.session.expired`,
   `charge.refunded`; secret in
   `STRIPE_WEBHOOK_SECRET`.
4. Written agreement between Tony and the agency for $50 per paid booking
   (Manager → Agency commission → Approve the agreement).
5. Proof run in Stripe **test mode**: one $200 deposit → the dashboard shows a
   $50 application fee on the platform; a full refund returns the fee. Then the
   statement must read "Collected by Stripe automatically".

**PayPal.** Ordinary PayPal checkout cannot split a payment. Automatic $50
needs one of: PayPal **Commerce Platform / Multiparty (partner) approval** with
platform fees, or **Payouts API** approval for the agency's account. Both are
applications PayPal reviews; neither is built. Until then PayPal commissions are
owed and paid by hand, then recorded.
- Real provider behavior (bank declines, A2P approval, Google sharing) is only
  proven once real accounts exist. All tests so far use simulated answers.
