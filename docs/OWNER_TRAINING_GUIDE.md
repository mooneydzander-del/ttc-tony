# Owner training guide

For you, the person who built and maintains the platform. Each part says what
to do, what you should see, and what to do when you don't.

## 1. Run it on your computer

```powershell
cd "C:\Users\3bros\Desktop\tct page"
npm install
npm run dev
```

Open http://localhost:3457. This uses the local demo database
`.local/pgdata-demo` and never touches a hosted database.

- **Expected:** the website, `/book`, `/manager`, `/portal`, `/agency` all open; a green
  "Demo" bar appears in the Manager.
- **Passwords for local demo accounts** are in `.local/demo-credentials.local-demo.json`
  (git-ignored). Open it in your editor; never paste it anywhere.
- **Port already in use:** another `npm run dev` is running. Close it, or stop
  the "tc-tacos-demo" preview in the Claude app.

## 2. Sign in to the Manager

Open `/manager`, enter the owner email and password.

![Sign in](screenshots/01-manager-sign-in.png)

- **"Too many sign-in attempts"**: wait 15 minutes. It protects against guessing.
- A customer who opens `/manager` is sent to `/portal`; that is correct.

## 3. Daily work, as Tony will do it

| Task | Where | Expected result |
|------|-------|-----------------|
| Answer a new request | Home → "Requests to answer" → open → check the suggested lines → **Send quote** | Status "Quote sent"; the customer gets a portal link (in the demo, listed under Sent messages) |
| See who still has to pay | Home → "Waiting for the customer" | Accepted quotes whose deposit is not paid |
| Close a day | Calendar → choose day → **Block this day** (or a single truck) | The date shows as closed on `/book` within a minute |
| Pause website booking | Home → "Website bookings" → **Pause or change** | `/book` shows "Online booking opens soon"; requests answer 503 |
| Record cash/Zelle/check | Bookings → booking → Record a payment | Balance goes down; the same click twice counts once |
| Refund | Bookings → booking → Refund | Cannot exceed what was paid; a full refund reverses the $50 commission and asks for a decision |
| Instant booking on/off | Settings → Online requests → **Instant booking for standard events** | On: fully priced standard events are reserved and paid online without a quote; holds expire on their own; unpaid ones show under attention. Off: every request comes to you |
| Mark the event done | Bookings → booking → **Mark completed** | Status "Completed" |

![Bookings](screenshots/05-bookings.png)

## 4. Edit the website

More → Website / Announcements / Menu / Packages / FAQ. Changes appear on the
public site at once (the pages read `/api/content`). Always fill English **and**
Spanish. Prices are in dollars on screen and stored in cents.

## 5. Connections (outside services)

More → Connections. Each service shows one status:

| Status | Meaning | Next step |
|--------|---------|-----------|
| Not configured | A server setting or a required option is missing | Follow "How to connect" in the service |
| Configured, not tested | Everything is set, never tested (or changed since) | Press **Test connection** |
| Demo mode | The demo database, simulated; nothing real happens | Nothing; normal in the demo |
| Connected | The last test passed, the service is not switched on | Switch Status to On (live only) |
| Connection failed | The last test failed | Read the message, fix, test again |
| Live and on | Switched on, settings present, last test passed | Nothing |

![Connections](screenshots/09-connections.png)

Tests only read: no payment, email, text, calendar entry or AI answer is
created. "Automatic work" on the same screen shows waiting, retrying and stuck
work; **Try stuck work again** (owner only) puts stuck work back in the queue.

## 6. The agency commission

More → Agency commission, and the agency's own page `/agency`.

![Commission](screenshots/12-commission-statement.png)

- In the demo every entry says **"Simulated, no money moved"**. It is a line in
  the database, not a transfer. No bank, Stripe or PayPal account is touched.
- In live: Stripe takes the $50 automatically from each card payment
  ("Collected by Stripe automatically"). PayPal cannot split, so the $50 is
  **"Owed"** until TC Tacos pays the agency by hand.

Each commission shows one state: **Owed**, **Paid, recorded by hand**,
**Collected by Stripe automatically**, **Payment failed, owed again**,
**Reversed: refunded before payment** or **Refunded after payment: the agency
owes it back**.

**Recording a payment you made (owner only):**
1. Send the money first (PayPal, Zelle, check…) and check it left your account.
2. Agency commission → **Record a payment to the agency**. Tick the commissions
   it covers; the amount follows. Choose how it was sent, type the reference
   (PayPal transaction ID, check number) and the date sent → **Record payment**.
3. The record shows who recorded it and when. It says **"Recorded by hand. Not
   a verified transfer."** The app moves no money and checks nothing at PayPal.

The app refuses: a commission that is already paid or collected, an amount that
does not equal the ticked commissions, a future date, and a reference already
used. A payment that bounced → **Mark failed** (with the reason): its
commissions are owed again. Entered by mistake → **Void**. Nothing is deleted;
every step stays in the history (`app.audit_records`).

![Record a payment](screenshots/18-commission-record-payment.png)
![After a failed payment](screenshots/20-commission-failed.png)
  There is no screen yet to mark a hand payment as done (see FINAL_ACCEPTANCE_REPORT, part D).

## 7. Tests: how to know nothing broke

```powershell
npm test
npm run typecheck
```

- **Expected:** `pass 119, fail 0` (the number grows as tests are added) and no typecheck output.
- `npm test` first checks every Manager text has Spanish. If it lists missing
  texts, add them to `manager/es.js`.
- Browser test with every role (local only, needs `npm run dev` running):

```powershell
$env:PLAYWRIGHT_CORE="$env:LOCALAPPDATA\npm-cache\_npx\9833c18b2d85bc59\node_modules\playwright-core"; node scripts/role-test.cjs
```

## 8. Changing code safely

1. Work on branch `platform` (or a new branch), never on `main`.
2. Website CSS/JS changed → bump `?v=` in `index.html`, run `node scripts/build-pages.js`.
3. Manager files changed → bump `CACHE` in `manager/sw.js`.
4. Server (`server/`, `api/*.ts`) changed → `npm run build:api` and commit `api/index.mjs`.
5. Database change → a **new** file in `supabase/migrations/` (never edit an applied
   one), `npm run db:migrate`, `npm run db:types`.
6. `npm test`, `npm run typecheck`, then commit and push. Vercel builds a preview.

## 9. Troubleshooting

| Symptom | Likely cause | Fix |
|---------|--------------|-----|
| `/api/health` answers 503 | `DATABASE_URL` missing, or `APP_ENV` does not match the database | Check Vercel env for that environment |
| `/api/health` 500, code 28P01 | Wrong database password | Copy the connection string again from Supabase |
| Manager shows old screens | Service worker cache | Bump `CACHE` in `manager/sw.js`; reload twice |
| Messages stuck "Waiting" | n8n schedule not connected | INTEGRATION_SETUP_GUIDE → n8n |
| A status says "Connection failed" | Wrong key, missing permission, unshared calendar | Read the message; it says which |
| Preview asks for Vercel login | Deployment protection (intended) | Sign in with a Vercel team account |
| Customer says the link expired | Portal links last 7 days | Requests or Bookings → open → **Get their private link** |
