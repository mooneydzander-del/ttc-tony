# Client demonstration script (25 minutes)

A rehearsable walk-through of the TC Tacos website and booking platform for
the meeting with Tony. Everything shown is **fictional demo data**: customers
are marked "(Demo Customer)" or "(Demo)", emails end in `@demo.tctacos.invalid`,
every payment and commission is **simulated**, and no email or text leaves the
system.

Sign-ins and direct links are in the private file `.local/DEMO-ACCESS.md`
(git-ignored; open it in your editor, never on a shared screen).

## The night before (15 minutes)

1. Open `.local/DEMO-ACCESS.md`. Sign in to Vercel in your browser, then open
   **System health**. **Expected:** `"database":"connected","environment":"demo"`.
2. Open the Manager link and sign in as **owner**. In a second browser profile
   (or a private window), sign in to the **Agency dashboard** as **agency**.
3. Install the Manager on your phone (open the Manager link → Share → **Add to
   Home Screen** on iPhone, or ⋮ → **Install app** on Android) and sign in as owner.
4. **Do not press "Reset the demo".** A reset restores only the base records and
   removes the completed event, the commission history and the recorded hand
   settlement that the script uses.
5. Charge the laptop and phone. Have the backup ready (end of this page).

## What is in the hosted demo

| Record | Use it to show |
|---|---|
| Request #4, Carla Gómez (Demo Customer), Feb 18 | A **new catering request** waiting for Tony |
| Quote #5, Diego Morales (Demo Customer), Feb 10 | An **outstanding quote**, sent, not answered yet |
| Booking #2, Ben Carter (Demo Customer), Jan 29 | A **booking awaiting the deposit** (truck held, payment pending) |
| Booking #1, Ana Rivera (Demo Customer), Jan 14 | A **confirmed booking**, $200 deposit paid (simulated) |
| Booking #3, Carla Gómez (Demo Customer), Jan 4 | The next **upcoming event** on the calendar |
| Booking #5, Elena Ruiz (Demo Customer), Dec 6 | A **completed event**, deposit and balance paid (simulated) |
| Agency commission entries 1–5 | **Simulated $50 commissions**, one reversed after a refund |
| Payment to the agency #1, reference `DEMO-ZELLE-0001` | A **manual commission settlement** (recorded by hand, simulated) |
| Upcoming reminder emails (6) | **Scheduled reminders**, held as simulated |
| "Online Test (Demo)", "Acceptance Check (Demo)" | Test records from the acceptance runs, clearly labelled |

## The script

Times add up to 25 minutes. **Say** lines are suggestions; keep them short.

### 1. Website and customer experience (2 min)
Screen: Website (laptop), then on your phone.
- Scroll the home page: menu, packages, gallery, FAQ. Press **ES** to switch to Spanish, then **EN**.
- **Say:** "Everything a customer reads, in English and Spanish. The package prices
  and the $200 deposit come from your settings, not from fixed text."

### 2. A customer submits a catering request (3 min)
Screen: **Check Your Date & Get a Quote** (or the Booking planner link).
- Pick an open date at least a week out, about 60 guests, a package, a Tri-Cities address.
- Name `Meeting Demo (Demo)`, email `meeting@demo.tctacos.invalid`. Send.
- **Expected:** a confirmation with a link to the customer's private page.
- **Say:** "The calendar only offers dates when a truck is free. The customer gets an
  estimate, not a final price: you always review and confirm."
- **Instant booking (demo has it switched on):** with a package and a Tri-Cities city the
  ticket shows **Instant booking**, "Your total", "Deposit today" and the balance, and the
  button reads **Reserve my date**. After sending: "Your date is held" → **Sign and pay
  now** → sign → **Simulate a successful payment** → "Your date is reserved". Choose
  **No package yet** to show the special-event path: it stays a request for Tony.
- **Say:** "Standard events book themselves when your prices cover everything. The date
  is only confirmed when the deposit really arrives. Anything unusual still comes to you."
  (Instant booking is a setting: Manager → Settings → Online requests.)

### 3. Tony manages the request from his phone (3 min)
Screen: Manager on your phone (installed app).
- **Home** shows the new request. Open **Requests** → the new request.
- **Say:** "This is your app. It installs like a normal app and works in Spanish too
  (More → language)."

### 4. Tony sends a quote (2 min)
- In the request, check the suggested quote, adjust a line if you like, press **Send quote**.
- **Say:** "You decide the final number. The customer gets a link, no account to create."

### 5. Customer accepts and signs (2 min)
Screen: the private page link from step 2 (laptop).
- **Accept this quote** → **Sign the agreement** (type the name, tick the box).
- **Say:** "The agreement text shown here is a placeholder. Yours will be the
  text you approve, ideally checked by a lawyer."

### 6. Customer pays a simulated deposit (1 min)
- Press **Simulate a successful payment**. **Expected:** "Working…", then Confirmed, $200 paid.
- **Say clearly:** "This button only exists in the demo. Nothing was charged. In
  real use this is a Stripe or PayPal payment page."

### 7. Tony receives the booking (1 min)
Screen: Manager → **Bookings** (phone).
- The booking is **Confirmed** with the deposit paid. Open it: customer, event, payments, messages.

### 8. Truck availability and calendar (2 min)
Screen: Manager → **Calendar**.
- Show trucks per day (three trucks, up to three events a day) and the new booking.
- **Say:** "When all three trucks are booked, the website stops offering that day by itself."

### 9. Tony changes availability and website settings (3 min)
- Calendar → a free day → **Block this day** (e.g. "Day off"). Refresh the website
  planner on the laptop: the day is no longer offered. Unblock it.
- Home → **Website bookings** card → **Pause or change** (pause, reopen, hours,
  contact, deposit) → choose **Paused** and save. The website planner now says
  bookings are paused. Then **Reopen bookings**.
- More → **Announcements** → **New announcement**, publish one line; it appears on the website. Remove it.
- **Say:** "You change this yourself, in seconds, without calling anyone."

### 10. Automated messages and reminders (2 min)
Screen: More → **Sent messages**.
- Show confirmation and reminder entries marked **Simulated** and the upcoming reminders.
- **Say:** "Confirmations, deposit and balance reminders, and event reminders go out
  automatically once your email and text accounts are connected. Today they are
  recorded, never sent. A background service checks every 5 minutes and alerts you
  in the app if something fails."

### 11. Payments and reporting (1 min)
Screen: **Payments**, then More → **Reports**.
- Deposits, balances and refunds per booking; totals for a period.

### 12. Agency commission management (2 min)
Screen: More → **Agency commission** (owner), then the Agency dashboard (second browser).
- Point out: each paid booking creates one $50 line, a full refund reverses it,
  and the agency sees amounts and dates but no customer details.
- Show payment #1 `DEMO-ZELLE-0001`: a **hand settlement**.
- **Say:** "These $50 lines are simulated. With Stripe Connect the $50 can be taken
  automatically on each deposit. With PayPal it stays owed until it is paid by hand,
  then recorded here. A recorded payment is your record, not a bank transfer."

### 13. Connecting Tony's real accounts (1 min)
Screen: More → **Connections**.
- Every service shows **Simulated** or **Off**. **Say:** "When you're ready, we
  connect your Stripe or PayPal, email, texts and calendar, test each one in test
  mode first, and only then switch it on. Your passwords never come to us."

### 14. What happens after the meeting (1 min)
- Hand over [CLIENT_QUICK_START.md](CLIENT_QUICK_START.md) and walk through
  [CLIENT_ONBOARDING_CHECKLIST.md](CLIENT_ONBOARDING_CHECKLIST.md) section A.
- **Say:** "Next: your decisions and accounts, then test-mode checks, then you approve going live."

## Backup demonstration (if internet, sign-in or the hosted demo fails)

| Problem | Do |
|---|---|
| First page is slow | The demo database wakes up after a pause; wait 10 seconds and reload |
| Vercel asks to sign in | Sign in with your Vercel account; the protection stays on |
| Manager sign-in refused | Copy the password again from `.local/DEMO-ACCESS.md`; after 5 failures wait 15 minutes, or use the **admin** account |
| No open dates in the planner | Choose a later month (demo rules need notice) |
| Hosted demo unreachable | Run the **local backup**: `npm run dev`, open http://localhost:3457, sign in with the local accounts in `.local/DEMO-ACCESS.md`. Same app, own fictional data, no internet needed after loading |
| No laptop server either | Show the screenshots in order: `docs/screenshots/10-website-home.png` → `11-book-planner.png` → `17-customer-portal-phone.png` → `16-manager-phone.png` → `02-manager-home.png` → `03-requests.png` → `04-calendar.png` → `05-bookings.png` → `06-booking-detail.png` → `07-payments.png` → `13-sent-messages.png` → `14-booking-rules.png` → `12-commission-statement.png` → `18-commission-record-payment.png` → `19-commission-settled.png` → `15-agency-earnings.png` → `09-connections.png` |

## Words to avoid

Don't say "it takes payments" or "it sends texts" without "once connected".
Don't quote prices beyond the starting prices. Don't promise dates for
A2P texting or Stripe approval: those depend on the providers.
