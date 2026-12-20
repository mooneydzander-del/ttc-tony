# Client demo guide (meeting with Tony)

A 20-minute walk-through on the protected demo. Everything is fictional:
customers are named "(Demo Customer)", emails end in `@demo.tctacos.invalid`,
payments are simulated and no message leaves the system.

## Before the meeting (15 minutes, the day before)

1. Open the demo: https://ttc-tony-git-platform-mooneydzander-dels-projects.vercel.app
   and sign in to Vercel when asked (protection stays on).
2. Open `/api/health`. **Expected:** `"database":"connected","environment":"demo"`.
3. Sign in to `/manager` with the hosted owner account from
   `.local/demo-credentials.hosted.json` (open it in your editor, don't share it).
4. Optional clean start: More → Connections → **Reset the demo**. It restores
   the fictional records and removes test requests. It works only on the demo
   database; the live database refuses it.
5. On Tony's phone: he must be added to the Vercel team, or you show it on your
   phone. Install the Manager: open `/manager` in Safari/Chrome → Share → Add to Home Screen.

## What the demo contains

| Record | Shows |
|--------|-------|
| Carla Gómez, graduation, 120 guests, Richland | A **new request** waiting for a quote |
| Diego Morales, anniversary, 70 guests, Pasco | A **quote sent**, waiting for the customer |
| Ben Carter, birthday, Pasco | A **quote accepted**, deposit not paid yet (truck held) |
| Ana Rivera, wedding, Kennewick, Truck 1 | **Confirmed**, $200 deposit paid (simulated) |
| Carla Gómez, corporate lunch, Richland, Truck 2 | **Confirmed**, Spanish customer |
| Elena Ruiz, birthday two weeks ago | **Completed**, deposit + balance paid (simulated) |
| Demo Agency | $50 **simulated** commission per paid booking |
| Calendar | Open dates, a truck in maintenance, demo pricing rules marked "(demo rule)" |

## The script

**1. The website (3 min)**: `/` then **Check Your Date & Get a Quote**.
Switch EN/ES. Point out: prices and the $200 deposit come from his settings,
not fixed text. ![Planner](screenshots/11-book-planner.png)

**2. A customer request (3 min)**: on `/book` pick an open date, 60 guests, a
package, a Tri-Cities address, and send. Use a fictional name and an
`@demo.tctacos.invalid` email. **Expected:** a confirmation with a demo link to the portal.

**3. Tony's phone (5 min)**: Manager Home shows the new request. Open it,
check the suggested quote, **Send quote**. Show Calendar (trucks per day) and
Bookings. ![Manager on a phone](screenshots/16-manager-phone.png)

**4. The customer side (4 min)**: open the portal link from step 2. Accept the
quote, sign the agreement (type the name), **Simulate a successful payment**.
**Expected:** "Working…" then the booking shows Confirmed, $200 paid.
Show it in Spanish on a phone. ![Portal on a phone](screenshots/17-customer-portal-phone.png)

**5. Money and the agency (3 min)**: Payments; More → Agency commission. Say
clearly: *"These $50 lines are simulated records. In real use Stripe can take the
$50 automatically; with PayPal it stays owed until you pay the agency and record
it here."* Show **Record a payment to the agency** with a made-up reference such as
`DEMO-PAYPAL-0001`, then **Mark failed**: the commission is owed again. Say: *"This
is your record, not a bank transfer. The app never moves the money."*

Optional: open the chat bubble and ask "How much does it cost?", "Do I need a
deposit?" and a date. The demo assistant answers from the same database he
edits; a question it has no approved answer for goes to him.

**6. What he needs to decide (2 min)**: hand him
[CLIENT_QUICK_START.md](CLIENT_QUICK_START.md) and go through the list of
accounts and approvals.

## If something goes wrong in front of him

| Problem | Say / do |
|---------|----------|
| A page is slow the first time | The demo server sleeps when unused; the second load is fast |
| Sign-in refused | Use the hosted file's password; after 5 failures wait 15 minutes |
| No open dates | Pick a later month; demo rules need 3 days' notice |
| Things look messy from earlier tests | More → Connections → Reset the demo |

## After the meeting

Write down every decision (prices, deposit, cancellation policy, agreement
text, which payment service) in `docs/OWNER_SETUP_CHECKLIST.md`.
