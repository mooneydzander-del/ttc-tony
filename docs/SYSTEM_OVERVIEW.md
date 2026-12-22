# System overview

## What a customer experiences

1. **Website** (`/`, `/menu`, `/packages`, `/catering/<occasion>`, `/faq`): menu,
   packages from $1,000 / $2,000 / $3,000, English and Spanish.
2. **Booking planner** (`/book`): picks an open date (the calendar is live:
   trucks, closures and rules come from the database), guests, package, place,
   and sends a request. Nothing is charged.
3. **Customer portal** (`/portal`): opened from a private link Tony's system
   sends. Shows the request, the quote (accept or decline), the agreement
   (typed-name signature), the $200 deposit and later the balance, and messages.
4. **Chat** (bubble on every page): answers from the database: packages and
   prices, deposit, real date availability, service area, menu, trucks,
   current announcements, opening hours, booking status and the booking rules
   Tony has set. A rule he has not set is never guessed: it says Tony answers
   it personally. In production the old n8n chat stays until launch.

![Booking planner](screenshots/11-book-planner.png)

## What Tony experiences: the Manager app (`/manager`)

An installable app (add to home screen) for phone and laptop.

| Screen | Route | What it does |
|--------|-------|--------------|
| Home | `#/` | New requests, quotes waiting for the customer, decisions needed, next events |
| Calendar | `#/calendar` | Events, trucks, closures; close a day or a truck |
| Requests | `#/requests` | Every request; open one to write and send a quote (a suggested price is pre-filled) |
| Bookings | `#/bookings` | Confirmed events; move, assign crew, cancel, record or refund payments |
| Payments | `#/payments` | Every payment, refund and its status |
| Messages | `#/messages` | Conversations with customers |
| More → Website, Announcements, Menu, Packages, FAQ | `#/website` … | Edit the public website text and prices |
| More → Booking rules | `#/rules` | Notice days, guest limits, deposit, cancellation wording |
| More → Agency commission | `#/commission` | $50 per paid booking statement |
| More → Sent messages | `#/sent` | Every email/text/alert and whether it really left |
| More → Connections | `#/connections` | Status and test of every outside service |
| More → Accounts | `#/accounts` | Staff, admin and owner accounts |

Roles: **owner** (everything), **admin** (everything except Connections),
**staff/crew** (only their own schedule), **agency** (`/agency`, commission
statement only, never customer details), **customer** (only their own portal).

![Manager home](screenshots/02-manager-home.png)

## The pieces behind it

```
Browser ──> Vercel (static pages + one API function api/index.mjs)
                │
                ├──> Supabase Postgres  (demo: tc-tacos-demo  ·  live: tc-tacos)
                │       private schema "app", row level security on every table
                │
                ├──> Payment providers (Stripe / PayPal)  — off until connected
                ├──> Email (Resend), texts (Twilio), Google Calendar, phone push — off until connected
                └──> n8n (scheduled jobs + signed event receiver)  — demo copies published, calling only the protected preview
```

- One backend and one database serve the website, portal, Manager and agency page.
- Every request runs with the signed-in person's permissions inside the
  database (`withPrincipal`), so a bug in a screen cannot show another
  customer's data.
- Money is stored in cents; times in the Tri-Cities time zone.
- After every action, messages and events are sent right away. Reminders,
  follow-ups, expiring holds and retries need the n8n schedule
  (`POST /api/automation/run`, protected by `AUTOMATION_SECRET`).

## The booking life cycle

request → quote sent → quote accepted → agreement signed → $200 deposit →
**confirmed** (a truck is held) → balance due → event → **completed**.
A full refund reverses the agency's $50 and flags the booking "Needs your decision".

## Demo versus live

| | Demo | Live |
|---|---|---|
| Database | `tc-tacos-demo` | `tc-tacos` |
| Customers | Fictional "(Demo Customer)" names, `@demo.tctacos.invalid` | Real |
| Payments | "Simulate a successful payment" button | Stripe or PayPal only |
| Email/text | Stored under Sent messages, never sent | Sent when connected |
| Commission | `simulated` entries, no money; recorded payments say "Demo record" | `collected` (Stripe) or owed until the owner records a hand payment (`manual`, never "verified") |
| Reset | "Reset the demo" button or `npm run demo:reset` | Not possible, by design |
