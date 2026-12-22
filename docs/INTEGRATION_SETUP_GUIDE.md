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

Workflows in the n8n instance (all four **published for the demo only**, 2026-12-21; they call only the platform preview):

| Workflow | ID | Does |
|----------|----|------|
| TC Tacos: event receiver | `AjuF4BByMQK5tsEI` | Accepts signed website events, refuses forged or older than 5 minutes |
| TC Tacos: events and messages | `H2CgV60wdCzYxvLr` | Every 5 minutes: sends due messages, retries, alerts when work is stuck |
| TC Tacos: daily upkeep | `qPE6Ehc8Pex8PPQ8` | 8:00 daily: reminders, follow-ups, expiries, commission check; weekly summary |
| TC Tacos: failure alerts | `9XZlObJLl7WomxPr` | Any workflow failure becomes an alert in the Manager |

**Current demo setup (done, verified 2026-12-21/22).**
- Vercel Preview (`platform`) holds `AUTOMATION_SECRET`, `N8N_WEBHOOK_SECRET`
  and `N8N_WEBHOOK_URL`; the git-ignored `.local/automation-secrets.demo.json`
  holds the same two secrets.
- n8n credential **"TC Tacos Demo - Hosted Automation"** (Custom Auth) sends the
  Bearer secret plus the Vercel `x-vercel-protection-bypass` header, and is
  **restricted to the preview domain** (allowed domains). The HMAC credential
  signs and checks events.
- Proven on the hosted demo: scheduled runs every 5 minutes (257 successful runs
  in the first day, none failed), the 8:00 daily upkeep, signed events accepted,
  forged and 15-minute-old events refused, a wrong secret answered 401, and a
  deliberate failure retried 3 times and alerted 4 team members in the Manager.

**For production later (do not reuse the demo credential):**
1. Generate two new 64-character secrets; put them in Vercel **Production**
   (`AUTOMATION_SECRET`, `N8N_WEBHOOK_SECRET`, `N8N_WEBHOOK_URL`), marked Sensitive.
2. In n8n create a **new** Custom Auth credential with only the Bearer header
   (production is public, no bypass) and allowed domain `ttc-tony.vercel.app`
   (or the final domain), and a new Crypto credential for the event secret.
3. Duplicate the four workflows as "(live)", point their HTTP Request nodes at
   the production address and the new credentials, unpublish the demo copies,
   run each live copy once by hand, then publish.
4. Manager (live) → Connections → n8n → Test connection.
   **Expected:** "n8n accepted a signed test event."
5. Common errors: 401 = the Bearer secret differs from Vercel (re-copy, redeploy);
   403/HTML login page = the preview bypass header is missing (demo only);
   "Domain not allowed" in n8n = the credential's allowed domains omit the address;
   event receiver 401 = `N8N_WEBHOOK_SECRET` differs between Vercel and n8n.

Replays inside the 5-minute window are harmless: the website ignores repeated
events (idempotency keys) and the commission check only reads.

**Changing an n8n credential later (2026-12-21 state):** the credential
"TC Tacos Demo - Hosted Automation" (Custom Auth, allowed domain: the preview
only) was written through n8n's REST API (`PATCH /api/v1/credentials/<id>`)
with a temporary n8n API key. The local copy of that key was deleted on
2026-12-22; revoke the key itself in n8n → Settings → n8n API (it is not used by
the workflows). Create a new key only when a credential must change again. For production, create a separate credential for the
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

## Reference card: every service at a glance

"Test" = Manager → More → Connections → the service → **Test connection** (reads
only). "E2E" = the end-to-end proof to run in the provider sandbox
(`npm run dev:sandbox`) or, for messaging, on the live site after launch with
Tony's own phone/email as the only recipient. Secrets go only into Vercel
environment variables (or `.local/sandbox.env` for the local sandbox).

| Service | Account needed (who owns it) | Exact credential names | Where to get them | Permissions | E2E proof and expected result | Common errors → fix |
|---|---|---|---|---|---|---|
| **Stripe Connect** (cards) | Platform Stripe account with Connect (agency/platform owner) + Tony's Stripe account, onboarded and connected | `STRIPE_SECRET_KEY` (`sk_test_`/`sk_live_`), `STRIPE_WEBHOOK_SECRET` (`whsec_`); Connections: Stripe account ID `acct_…` | Dashboard → Developers → API keys / Webhooks; Connect → Accounts | Secret key of the platform; webhook "Listen to events on Connected accounts" | Sandbox: book → accept → pay with `4242 4242 4242 4242` → booking Confirmed, $200 paid, Stripe shows a $50 application fee; full refund returns the fee and the statement shows the reversal | "Cannot take card payments yet" = onboarding unfinished; webhook 400 = wrong `whsec_`; no fee = Tony's account not connected to the platform |
| **PayPal** | Tony's PayPal Business account; developer app | `PAYPAL_CLIENT_ID`, `PAYPAL_CLIENT_SECRET`, `PAYPAL_WEBHOOK_ID`; Connections: Environment `sandbox`/`live` | developer.paypal.com → Apps & Credentials (Sandbox, later Live) → app → Webhooks | App with Checkout; webhook events listed above | Sandbox buyer pays the deposit → Confirmed; commission shows **Owed, not paid yet**; sandbox refund → reversal | 401 = sandbox keys with Environment `live` (or the reverse); webhook ignored = wrong webhook ID |
| **Apple Pay / Google Pay** | Comes with Stripe (no separate account) | none | Stripe Dashboard → Settings → Payment methods | Apple Pay needs Stripe's domain verification for the live domain (Stripe does this for its hosted page) | On an iPhone/Android with a card in the wallet, the Stripe payment page shows the wallet button | Button missing = wallet disabled in Stripe, or the device has no card |
| **Resend email** | Resend account + a domain Tony controls | `EMAIL_API_KEY`, `EMAIL_FROM`; Connections: reply-to address | resend.com → Domains (DNS records) → API Keys | Sending access | After launch: a test request with Tony's email → the confirmation arrives, from the verified domain, not in spam | "Domain not verified" = DNS records missing/propagating; 403 = key lacks sending access |
| **Twilio SMS** | Twilio account, SMS number, **A2P 10DLC** registration (days) | `SMS_ACCOUNT_ID` (`AC…`), `SMS_API_KEY` (Auth Token), `SMS_FROM` (`+1…`) | console.twilio.com → Account info; Phone numbers; Messaging → Regulatory compliance | Number with SMS capability | After A2P approval: a booking for Tony's own number with texts ticked → the text arrives | Error 30034/30007 = A2P not approved/filtered; trial accounts reach only verified numbers |
| **Google Calendar** | Google Cloud project + service account; Tony's Google Calendar | `GOOGLE_SERVICE_ACCOUNT_JSON` (whole key file); Connections: Calendar ID | console.cloud.google.com → Calendar API → Service accounts → Keys | Calendar shared with the service account: **Make changes to events** | Confirm a booking → the event appears in Tony's calendar; cancel → it disappears | "Cannot see that calendar" = sharing missing; 403 = API not enabled |
| **Phone push** | none (keys generated locally) | `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (`mailto:…`) | `npx web-push generate-vapid-keys` | Browser permission on the phone | Manager installed to the home screen → More → Notifications on → a new request makes the phone buzz | Nothing on iPhone = iOS < 16.4 or the app was not opened from the home screen |
| **OpenAI** (optional) | OpenAI platform account with billing and a monthly limit | `OPENAI_API_KEY`; Connections: model name | platform.openai.com → API keys | Project key with model access | Chat: "How much does it cost?" → answer quotes the database prices, nothing invented | 401 = wrong key; 404 model = model name not available to the key; 429 = limit reached |
| **n8n** | The existing n8n instance (Hostinger) | Vercel: `AUTOMATION_SECRET`, `N8N_WEBHOOK_SECRET`, `N8N_WEBHOOK_URL`; n8n: Custom Auth + Crypto credentials | Generated (64 random characters); see the n8n section | Credential limited to the site's domain | Run "events and messages" by hand → 200 with counts; Manager Test → "n8n accepted a signed test event" | See the n8n section |

What is **verified** today: n8n against the hosted demo (real runs). What is
**not verified with a real provider**: Stripe, PayPal, Apple/Google Pay,
Resend, Twilio, Google Calendar, push, OpenAI — no accounts exist yet; their
code passes tests against simulated provider answers only.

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
