# Start here

This folder explains the TC Tacos website and booking platform: what it is, how
to run it, how to show it to Tony, and how to switch it on for real. Read the
documents in this order.

| # | Document | When you need it |
|---|----------|------------------|
| 1 | [SYSTEM_OVERVIEW.md](SYSTEM_OVERVIEW.md) | First. The parts and how they fit, in plain words. |
| 2 | [OWNER_TRAINING_GUIDE.md](OWNER_TRAINING_GUIDE.md) | To run, check, fix and update the platform yourself. |
| 3 | [CLIENT_DEMO_SCRIPT.md](CLIENT_DEMO_SCRIPT.md) | Before meeting Tony: the 25-minute demo, screen by screen, with a backup plan. |
| 3b | [CLIENT_ONBOARDING_CHECKLIST.md](CLIENT_ONBOARDING_CHECKLIST.md) | Sitting with Tony: decisions, accounts, credentials, sandbox tests, launch approval. |
| 4 | [CLIENT_QUICK_START.md](CLIENT_QUICK_START.md) | One page to hand to Tony. |
| 5 | [INTEGRATION_SETUP_GUIDE.md](INTEGRATION_SETUP_GUIDE.md) | Connecting Stripe, PayPal, email, texts, Google Calendar, phone alerts, OpenAI and n8n. |
| 6 | [PRODUCTION_LAUNCH_CHECKLIST.md](PRODUCTION_LAUNCH_CHECKLIST.md) | The day it goes live. |
| 7 | [MAINTENANCE_GUIDE.md](MAINTENANCE_GUIDE.md) | Weekly checks, updates, backups. |
| 7b | [TROUBLESHOOTING_AND_RECOVERY.md](TROUBLESHOOTING_AND_RECOVERY.md) | Symptom → check → fix, and recovery after an incident. |
| 8 | [FINAL_ACCEPTANCE_REPORT.md](FINAL_ACCEPTANCE_REPORT.md) | What is proven, what is only simulated, what waits for Tony. |

Older, more technical references (still accurate): [ARCHITECTURE.md](ARCHITECTURE.md),
[DATABASE.md](DATABASE.md), [AUTH.md](AUTH.md), [QA_REPORT.md](QA_REPORT.md),
[CREDENTIALS_REQUIRED.md](CREDENTIALS_REQUIRED.md), [AUTOMATION_REGISTRY.md](AUTOMATION_REGISTRY.md),
[VERCEL_SETUP.md](VERCEL_SETUP.md), [BUILD_PROGRESS.md](BUILD_PROGRESS.md).

## The three places it runs

| Where | Address | Database | Real money or messages? |
|-------|---------|----------|-------------------------|
| Production (the public site today) | https://ttc-tony.vercel.app | none yet (the booking platform is not merged) | No: the old site, untouched |
| Demo preview (protected) | https://ttc-tony-git-platform-mooneydzander-dels-projects.vercel.app | `tc-tacos-demo` | Never. Everything is simulated |
| Your computer | http://localhost:3457 (`npm run dev`) | `.local/pgdata-demo` | Never |

The preview asks for a Vercel sign-in first. That protection stays on; only
people on the Vercel team can open it.

## Five rules that keep you safe

1. Demo and live are separate databases. The server refuses to start when
   `APP_ENV` and the database disagree.
2. Secrets (keys, passwords, connection strings) live only in Vercel settings,
   n8n credentials or the git-ignored `.local/` folder. Never in git, chat or screenshots.
3. Nothing goes to `main` (production) without Tony's OK.
4. The live database gets no fictional records and no simulated services.
5. Business facts (prices, policies, agreement text) come from Tony. Demo rules
   say "demo" in their names.

What is left to do lives in one list: [MANUAL_ACTIONS_REQUIRED.md](MANUAL_ACTIONS_REQUIRED.md).

**Demo access:** direct links and every demo sign-in (hosted and local) are in
the private, git-ignored file `.local/DEMO-ACCESS.md`. It is never copied into
git or the handover ZIP. Hosted demo passwords were rotated on 2026-12-20.
