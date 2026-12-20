# Automation registry

Four workflows exist in the n8n instance. **None is published**: they have a
placeholder address and no credential, because n8n cannot reach a computer or a
login-protected preview. Importable copies are in [`n8n/`](../n8n).

| Workflow | ID | Runs | Does |
|---|---|---|---|
| TC Tacos: events and messages | `H2CgV60wdCzYxvLr` | Every 5 minutes | Handles request, quote, booking and payment events, sends due messages, retries, raises an alert if anything is stuck |
| TC Tacos: daily upkeep and weekly summary | `qPE6Ehc8Pex8PPQ8` | 8:00 Pacific | Reminders, follow-ups, expiries, commission check; Monday summary to the team |
| TC Tacos: event receiver | `AjuF4BByMQK5tsEI` | On each signed event | Refuses unsigned or old calls (401); checks commission after payments and booking changes |
| TC Tacos: failure alerts | `9XZlObJLl7WomxPr` | When one of the others fails | Tells the team in the Manager, once per workflow and day |
| TC Tacos site chat support | `YwuMiZDr3Q6JVrZU` | Live chat | Existing and published. Not changed |

**Tested in n8n with simulated answers:** normal run, stuck event raises an
alert, daily path, genuine event accepted, forged event refused, alert path.
**Not tested:** a call from n8n to the real site.

## How it fits together

The website records every event in its own database in the same transaction as
the change, so nothing is lost if n8n is down. It handles them right away; n8n
is the safety net and the clock. All jobs can run twice without duplicate
messages or commission. Answers to n8n contain counts and totals, never
customer details.

`POST /api/automation/run` with `{"job": …}` and a bearer secret:
`events`, `upkeep`, `reconcile`, `report`, `status`, `alert`.

## Switch on

1. Create two long random values. In Vercel set `AUTOMATION_SECRET` and
   `N8N_WEBHOOK_SECRET`; set `N8N_WEBHOOK_URL` to the receiver's production
   address shown in its first node. Redeploy.
2. In n8n create a **Bearer Auth** credential "TC Tacos automation secret" and a
   **Crypto** credential "TC Tacos event signing secret" (HMAC) with the same values.
3. In each workflow replace `YOUR-SITE-ADDRESS`, choose the credentials.
4. Publish "failure alerts" first, then the other three.
5. Manager → Connections → n8n: On. "Automatic work" should show nothing stuck.

When importing from `n8n/`, also choose "failure alerts" as the error workflow
in each workflow's settings.
