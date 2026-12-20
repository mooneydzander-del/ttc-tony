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
