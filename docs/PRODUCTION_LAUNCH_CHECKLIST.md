# Production launch checklist

Nothing here may start without Tony's written OK. Do the steps in order; each
has a check. Stop at the first failed check.

## 1. Decisions from Tony (before any technical step)

- [ ] Prices, package inclusions, deposit, balance due days, cancellation policy, notice days, guest limits.
- [ ] Agreement text (reviewed by a lawyer), English and Spanish.
- [ ] Payment service: Stripe, PayPal or both. Agency commission terms.
- [ ] Which emails/texts customers receive (templates under More → Message wording).

## 2. Accounts connected in **test/sandbox** mode on the demo

Follow [INTEGRATION_SETUP_GUIDE.md](INTEGRATION_SETUP_GUIDE.md) with test keys on
Preview (`platform`). Check: each service shows **Connected** after Test connection.
- [ ] Stripe test mode: a full booking with card `4242 4242 4242 4242` reaches "Confirmed".
- [ ] PayPal sandbox: same with a sandbox buyer.
- [ ] Email to your own inbox; text to your own phone; event appears in a test Google calendar.
- [ ] n8n workflows published for the demo; "Automatic work" shows nothing stuck after a day.

## 3. Live database `tc-tacos`

Today it is at migration 0008; the platform needs 0009, 0010 and 0011.
- [ ] Backup: Supabase → `tc-tacos` → Database → Backups (confirm a recent one exists).
- [ ] With Tony's OK only: `DATABASE_URL=<live> APP_ENV=live npm run db:migrate`.
      Check: `npm run db:status` lists 0001–0011, environment `live`.
- [ ] `npm run db:seed-catalog` (first load only; never overwrites).
- [ ] Create the real owner account: `npm run users:create` (Tony sets his own password at first sign-in).
- [ ] Enter Tony's real rules in Manager → More → Booking rules. Live keeps none of the demo rules.

## 4. Vercel **Production** environment variables

- [ ] `APP_ENV=live`, `DATABASE_URL` (live, transaction pooler 6543), `APP_ORIGINS=https://ttc-tony.vercel.app` (+ custom domain).
- [ ] `AUTOMATION_SECRET` and `N8N_WEBHOOK_SECRET`: **new** values, not the demo ones.
- [ ] Live provider keys (`sk_live_…`, PayPal live, Resend, Twilio, Google, VAPID, OpenAI) as connected.
- [ ] Remove the three old `NEXT_PUBLIC_*` entries.

## 5. Merge and deploy

- [ ] `npm test`, `npm run typecheck`, `node scripts/role-test.cjs` (local) all pass on `platform`.
- [ ] Checkpoint tag on `main`: `git tag checkpoint/pre-platform-launch`.
- [ ] Merge `platform` into `main`, push. Vercel deploys production.
- [ ] `https://ttc-tony.vercel.app/api/health` → `"environment":"live","database":"connected"`.

## 6. Switch on, one service at a time

Manager → Connections → each service → Test connection → **Connected** → Status **On** → **Live and on**.
- [ ] Payments last. Check them with one real booking by a friendly customer (the deposit is the smallest charge), then refund it.
- [ ] n8n: live credentials, site address, publish. The chat workflow CORS list includes every site domain.

## 7. Watch for a week

- [ ] Daily: Home and Connections → "Automatic work": nothing stuck.
- [ ] Sent messages: emails/texts show "Sent".
- [ ] Payments and commission statement match the Stripe/PayPal dashboards. Hand payments to the agency are recorded with their PayPal/bank reference.
- [ ] Live chat: point `chat.js` at `/api/assistant` for live (or keep the n8n prompt's prices current). Ask it the price, deposit, a date and the cancellation policy.

## Undo

- Turn any service Off in Connections (immediate).
- Pause website booking: Home → Website bookings → Pause.
- Roll back the site: Vercel → Deployments → previous production → **Promote**.
  The database keeps its data; migrations are additive and stay.
