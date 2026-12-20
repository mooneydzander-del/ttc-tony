# QA report

Branch `platform`, 2026-12-20, local demo database.

| Check | Result |
|---|---|
| Automated tests (`npm test`) | 105 of 105 pass |
| Type check, API bundle, script syntax | Pass |
| Manager and agency Spanish | 662 texts, none missing |
| Links, anchors, translations, headings | Pass (`/portal` draws its heading with JavaScript) |
| Full transaction, desktop English and phone Spanish | Pass |
| 31 Manager screens, desktop and phone | Load without errors; none wider than the phone |
| 50 checks through the Manager's own forms | Pass |
| Crew, agency and customer access limits | Pass |
| Manager install and offline screen | Pass; no business data stored on the phone |

## Online preview, tc-tacos-demo (2026-12-20, 22:30 Pacific)
Preview https://ttc-tony-git-platform-mooneydzander-dels-projects.vercel.app
(Vercel login), commit `98e6732`.

| Check | Result |
|---|---|
| `/api/health` | 200: database connected, environment `demo`, schema `20261220001000` (migration 0010) |
| Ledger | 10 migrations, checksums equal to the files; nothing re-applied |
| Public content, calendar, booking rules | Load from tc-tacos-demo (20–400 guests, 3 days notice) |
| Private pages without sign-in | 401 on Manager, portal, agency and admin |
| `/book` request, desktop | Pass: request no. 5 saved, `website` source, 60 guests, Pasco |
| Messages for that request | Customer email `simulated` (nothing sent); 2 in-app team alerts; automation event delivered |
| Demo portal link and `/portal` | Pass; demo banner shown; Spanish on a phone with no sideways scrolling |
| Customer session on staff pages | 403 on Manager, commissions, agency and admin; `/manager` sends a customer to `/portal` |
| Quote, deposit, $50 commission, refund online | **Waiting:** these need a staff sign-in on the preview. Passwords are not typed into hosted sites by the assistant; the owner signs in in the browser pane, then the rest is driven there. Proven on the local demo (below and `npm test`). |

## The full transaction
Request → inbox → quote → accepted → signed → $200 simulated deposit → truck
held and booking confirmed → calendar → one $50 commission → payments and agency
page updated → portal → confirmation in the outbox and reminder scheduled. A full
refund reverses the $50 and flags the booking for Tony.

## Lighthouse, mobile, local
| Page | Performance | Accessibility | Best practices | SEO |
|---|---|---|---|---|
| `/` | 100 | 100 | 100 | 100 |
| `/book` | 99 | 100 | 100 | 100 |
| `/packages` | 100 | 100 | 100 | 100 |
| `/portal` | 89 | 100 | 96 | 66 |
| `/manager` | 100 | 100 | 96 | 54 |

Portal and Manager are hidden from search on purpose. Their 96 is the normal
"not signed in yet" answer. Local speeds are better than online ones.

## Found and fixed
- Drop-down lists opened blank and blocked six Manager forms.
- The payment page was wiped when opened from a booking.
- Impossible guest limits gave the message "Invalid"; empty announcements could be saved.
- Quote lines were cramped on phones; one sign-in label was too faint.
- Advertising IDs were stored but did nothing.

## Not verified
- Anything on a hosted database or preview (password, action A1).
- The code that calls Twilio, Google Calendar and OpenAI: no test with simulated answers either.
- Any real provider: payments, email, texts, push, Google Calendar, n8n calls.
- Installing on a physical iPhone or Android phone.
- The agreement text and policies, legally.
