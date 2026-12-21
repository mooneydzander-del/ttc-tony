# Integration registry

State on 2026-12-21. "Tested" means against our own tests with simulated
answers; **no payment, message or calendar provider has been contacted**.
n8n is the exception: it is real, our own infrastructure, and tested
end-to-end against the hosted demo on 2026-12-21.

| Integration | Code | Demo | Live | Tested | Still to verify with the provider |
|---|---|---|---|---|---|
| Stripe Connect | `server/integrations/payments.ts` | Simulated | Off | Signatures, replay, duplicates, fee once, refund | Connected account, real test-mode payment |
| PayPal | `server/integrations/payments.ts` | Simulated | Off | Forged webhook, single capture, refund, commission owed | Sandbox payment |
| Email (Resend) | `server/integrations/outbound.ts` | Outbox only | Off | Retries, no duplicates | Domain and delivery |
| Texts (Twilio) | `server/integrations/outbound.ts` | Outbox only | Off | Opt-in and outbox only; the Twilio call itself has no test | Registration, the call, delivery |
| Google Calendar | `server/integrations/outbound.ts` | Simulated | Off | Demo copy added and removed with the booking; the Google call itself has no test | Service account access, the call |
| Web Push | `server/integrations/push.ts` | Simulated | Off | Encryption | Delivery to a real phone |
| n8n workflows (jobs, events, alerts) | `n8n/`, `/api/automation/run` | **Real, published, demo only** | Off | Hosted: auth, signatures, expiry, retries, failure alerts (2026-12-21) | Point at production at launch |
| n8n events (site → n8n) | `server/integrations/outbound.ts` | Simulated | Off | Signature matches the workflow's formula | A real delivery |
| Assistant | `server/domain` (assistant) | Built-in answers | Existing n8n chat | Built-in answers; the OpenAI call itself has no test | The call, with a model of your choice |
| Ads | `booking.js` (`TCAds`) | Never | Off | Loads only when on; skips opted-out visitors | Events arriving at Google or Meta |
| Calendly | – | Removed on this branch | Still on production until merged | – | – |

Rules enforced by the server and the database: demo never goes live, live never
simulates, secrets are refused in the Manager, and a missing setting keeps a
service off even if it is switched on.

Real provider tests with test keys: `npm run dev:sandbox` (INTEGRATION_SETUP_GUIDE →
Testing real providers safely). Apple Pay / Google Pay come through Stripe's
payment page and need no code; they appear once Stripe is on and the domain is
registered in Stripe.
