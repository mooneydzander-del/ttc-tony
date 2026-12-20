# Demo guide

Fictional customers, no real money or messages.

## Start
```powershell
npm install
npm run dev
```
Open http://localhost:3457. Demo sign-ins are in
`.local/demo-credentials.local-demo.json` on this computer (never in git). If the
file is missing, stop the demo and run `npm run demo:setup`.

## Walk through a booking (about 5 minutes)
1. **Customer:** `/book`. Pick an open date, answer the questions, send the request.
2. **Tony:** open `/manager` in another browser window, sign in as the owner. Requests → the new one → Prepare quote → Send quote.
3. **Customer:** back in the first window, open `/portal`. Accept, sign, pay the deposit, press the simulated Pay button.
4. **Result:** "Your date is reserved". In the Manager: Bookings (truck assigned), Calendar, Payments, More → Sent messages.
5. **Agency:** `/agency`, sign in with the agency account. One $50 entry.
6. **Refund:** booking → refund. The $50 is reversed and the booking asks for attention.

## Also worth showing
- More → Website → pause bookings, then reload `/book`.
- Spanish: EN/ES on the site, language choice in the Manager.
- The chat button: in the demo it answers locally.

## Start over
Manager → More → Connections → Reset the demo. Works only in the demo.

## The online demo
Address (Vercel login required):
https://ttc-tony-git-platform-mooneydzander-dels-projects.vercel.app — pages
`/book`, `/portal`, `/manager`, `/agency`. It shows the pages but has no
database yet: steps A1–A3 in
[MANUAL_ACTIONS_REQUIRED.md](MANUAL_ACTIONS_REQUIRED.md).

### Demo sign-ins, safely
- The sign-ins live only in `.local/demo-credentials.hosted.json` (online demo)
  and `.local/demo-credentials.local-demo.json` (this computer). Both are
  git-ignored and never leave this machine.
- Give a password to someone through a password manager or in person, never by
  email, chat or a shared document.
- They work only on the demo database. To revoke them all, run
  `npm run demo:provision` against the demo: new passwords, old ones stop working.
- The online demo has an agency account since 2026-12-20; its password was added
  to `.local/demo-credentials.hosted.json`. The other six kept their passwords.
