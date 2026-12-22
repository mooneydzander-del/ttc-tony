# Maintenance guide

## Every week (10 minutes)

1. Manager → More → Connections → **Automatic work**: "Gave up" and "Messages failed"
   should be 0. If not, read the reason under Sent messages, fix it, then **Try stuck work again**.
2. n8n → Executions: no red runs. The failure-alert workflow also puts failures in the Manager.
3. Payments: compare the week with the Stripe/PayPal dashboard.
4. Supabase → `tc-tacos` → Advisors (security and performance): no new warnings.

## Every month

- Update dependencies on a branch: `npm outdated`, update, `npm test`, `npm run typecheck`, push, check the preview.
- Supabase backups exist (Database → Backups). Free plan keeps few days; consider the paid plan before launch.
- Rotate any key that was shared with someone who left.

## Changing things

| Change | How |
|--------|-----|
| Prices, menu, FAQ, announcements, rules | Manager → More (no code) |
| Agreement or message wording | Manager → More → Agreement / Message wording |
| Website design or text in HTML | Edit `pages/*.main.html` or `index.html`, bump `?v=`, `node scripts/build-pages.js` |
| Manager screens | Edit `manager/*.js`, Spanish in `manager/es.js`, bump `CACHE` in `manager/sw.js` |
| Server logic | Edit `server/`, `npm run build:api`, commit `api/index.mjs` |
| Database | New migration file, `npm run db:migrate` (demo first), `npm run db:types` |

Always: `npm test` + `npm run typecheck`, push to a branch, check the preview, then merge.

## Rotating a secret

1. Make a new value at the provider (or `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"` for `AUTOMATION_SECRET` / `N8N_WEBHOOK_SECRET`; print it only in your own terminal).
2. Put it in Vercel (and the matching n8n credential), redeploy.
3. Test connection. Revoke the old value at the provider.

## Demo upkeep

- Restore the demo: Manager → More → Connections → **Reset the demo**, or locally `$env:APP_ENV="demo"; npm run demo:reset`.
- New demo passwords: `npm run demo:provision` (demo only; writes them to `.local/`).
- Hosted demo passwords were rotated on 2026-12-20: new scrypt hashes written to
  `tc-tacos-demo` only, every session and portal link revoked. The passwords are
  only in `.local/demo-credentials.hosted.json`. To rotate again, repeat that:
  generate locally with `generatePassword()`/`hashPassword()` from
  `server/auth/password.ts`, update `app.user_credentials` inside a block that
  first checks `app.current_environment() = 'demo'`, then revoke sessions.
- Hosted check after any deployment: `node scripts/hosted-check.mjs <preview address>`
  (read-only; refuses the production address; set `VERCEL_BYPASS` in your own
  terminal if the preview is protected).
- Both refuse to run against a database stamped `live`.

## Troubleshooting map

Full symptom list: [TROUBLESHOOTING_AND_RECOVERY.md](TROUBLESHOOTING_AND_RECOVERY.md).

| Where it fails | Look at |
|----------------|---------|
| Whole site down | Vercel → Deployments (build failed?) and `/api/health` |
| API errors | Vercel → project → Logs (filter `/api/`) |
| Database | Supabase → Logs → Postgres; `/api/health` code |
| Messages | Manager → Sent messages (error text per message) |
| Payments | Stripe/PayPal → Webhooks → recent deliveries (must be 2xx) |
| n8n | n8n → Executions of the four TC Tacos workflows |

## Recovery after an incident

- A payment provider was down: the customer's payment shows "Did not go through"; they can pay again from the portal. Nothing is charged twice (idempotency keys).
- Automations were down: events wait in the queue and are retried with growing gaps (up to 6 tries); after that use **Try stuck work again**.
- A bad deploy: Vercel → previous deployment → Promote.
