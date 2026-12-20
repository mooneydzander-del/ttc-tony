# Integration registry

State on 2026-12-20. "Verified" means against our own tests with simulated
answers; **no real provider has been contacted**.

| Integration | Code | Demo | Live | Tested | Still to verify with the provider |
|---|---|---|---|---|---|
| Stripe Connect | `server/integrations/payments.ts` | Simulated | Off | Signatures, replay, duplicates, fee once, refund | Connected account, real test-mode payment |
| PayPal | `server/integrations/payments.ts` | Simulated | Off | Forged webhook, single capture, refund, commission owed | Sandbox payment |
| Email (Resend) | `server/integrations/outbound.ts` | Outbox only | Off | Retries, no duplicates | Domain and delivery |
| Texts (Twilio) | `server/integrations/outbound.ts` | Outbox only | Off | Opt-in and outbox only; the Twilio call itself has no test | Registration, the call, delivery |
| Google Calendar | `server/integrations/outbound.ts` | Simulated | Off | Demo copy added and removed with the booking; the Google call itself has no test | Service account access, the call |
| Web Push | `server/integrations/push.ts` | Simulated | Off | Encryption | Delivery to a real phone |
| n8n events | `server/integrations/outbound.ts` | Simulated | Off | Signature matches the workflow's formula | A real delivery |
| Assistant | `server/domain` (assistant) | Built-in answers | Existing n8n chat | Built-in answers; the OpenAI call itself has no test | The call, with a model of your choice |
| Ads | `booking.js` (`TCAds`) | Never | Off | Loads only when on; skips opted-out visitors | Events arriving at Google or Meta |
| Calendly | – | Removed on this branch | Still on production until merged | – | – |

Rules enforced by the server and the database: demo never goes live, live never
simulates, secrets are refused in the Manager, and a missing setting keeps a
service off even if it is switched on.
