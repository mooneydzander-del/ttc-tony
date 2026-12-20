# Credentials required

Names only. Values go into Vercel (Settings → Environment Variables) or n8n,
never into this repository, a chat or an email. Use Preview for demo values and
Production for live values. Nothing below is connected today, except the demo
database on the `platform` preview (`DATABASE_URL`, `APP_ENV`, `APP_ORIGINS`,
working since 2026-12-20).

**n8n credential missing:** the "TC Tacos event receiver" workflow needs an
HMAC (Crypto) credential holding the same value as `N8N_WEBHOOK_SECRET`; until
both exist it refuses every event. **Preview access for n8n:** n8n cannot pass
the preview's Vercel login; testing n8n → site needs either a production
address or a Vercel protection-bypass secret, which is the owner's decision.

| Service | Server settings | Set in Manager → Connections | Without it |
|---|---|---|---|
| Database | `DATABASE_URL`, `APP_ENV`, `APP_ORIGINS` | – | Website shows its built-in content; booking, portal and Manager are off |
| Scheduled jobs (n8n calls the site) | `AUTOMATION_SECRET` (32+ characters) | – | Messages still go out right after each action; timed reminders do not |
| Events to n8n | `N8N_WEBHOOK_URL`, `N8N_WEBHOOK_SECRET` | n8n: On | Site works; n8n only runs on its schedule |
| Stripe Connect | `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | Stripe account ID (`acct_…`), Payments: Stripe | No online card payment; Tony records payments by hand |
| PayPal | `PAYPAL_CLIENT_ID`, `PAYPAL_CLIENT_SECRET`, `PAYPAL_WEBHOOK_ID` | Environment, Payments: PayPal | As above |
| Email (Resend) | `EMAIL_API_KEY`, `EMAIL_FROM` | Reply-to address | Emails are kept as "not sent" |
| Texts (Twilio) | `SMS_ACCOUNT_ID`, `SMS_API_KEY`, `SMS_FROM` | – | No texts |
| Google Calendar | `GOOGLE_SERVICE_ACCOUNT_JSON` | Calendar ID | The Manager calendar still works; no copy in Google |
| Phone notifications | `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | – | Alerts only inside the app |
| Booking assistant | `OPENAI_API_KEY` | AI model | Assistant answers from the site's own facts |
| Ads | – | Google tag ID, Meta pixel ID | No ad measurement |

A connection counts as on only when the owner switched it on **and** every
setting exists. The demo database refuses live connections; the live database
refuses simulated ones.
