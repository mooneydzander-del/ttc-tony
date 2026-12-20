# Owner setup checklist

Details for every line: [MANUAL_ACTIONS_REQUIRED.md](MANUAL_ACTIONS_REQUIRED.md).

**Have ready:** Supabase, Vercel and n8n sign-ins.

Demo online
- [x] Correct the demo `DATABASE_URL` in Vercel (Preview only)
- [x] Update the demo database to migration 10
- [x] Push `platform`, add its address to `APP_ORIGINS`
- [x] Online quote, deposit, $50 commission and refund finished on the preview
- [ ] Optional: sign in as the demo agency on the preview `/agency` to see the earnings page online
- [ ] Optional: delete the 17 old per-branch `DATABASE_URL` entries
- [ ] Delete the Production `DATABASE_URL` for now

Ask TC Tacos
- [ ] Hours, public phone and email
- [ ] Guest limits, notice and travel prices
- [ ] Balance date, cancellation and refund policy
- [ ] Agreement text, read by a lawyer
- [ ] $50 commission, agreed in writing

Go live
- [ ] Supabase plan that does not sleep
- [ ] Back up, then update the live database
- [ ] Production settings and real accounts
- [ ] Decide: online requests or chat
- [ ] Approve the merge to `main`

Connect
- [ ] n8n: add the HMAC credential for the event receiver, set `AUTOMATION_SECRET`, then publish
- [ ] n8n schedule, then email
- [ ] Stripe **or** PayPal, tested in test mode first
- [ ] Optional: phone notifications, Google Calendar, texts, assistant, ads
- [ ] Update the live chat assistant's text
