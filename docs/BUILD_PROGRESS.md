# TC Tacos Catering — build progress

30-section development project. Read [../CLAUDE.md](../CLAUDE.md) before every
section; its permanent rules apply to all of them.

## Permanent rules (summary)

- Complete only the assigned section; read the docs first; stop when done.
- Preserve previously completed functionality.
- Premium, cinematic, authentic catering site; English + Spanish.
- No Calendly in the final architecture; native booking system later.
- Installable TC Tacos Manager app later — no Leads module or sales CRM pipeline.
- One shared backend and database.
- Real n8n workflows when assigned; unavailable integrations disabled or
  simulated in an isolated demo environment.
- Never fabricate business facts or production records; never expose secrets.
- Run applicable tests after each section; update this file.

## Baseline before Section 01

Checkpoint tag `checkpoint/pre-section-01` (commit `f9173c0`, live on
https://ttc-tony.vercel.app at the time). Already in place:

- Static single-page site (HTML/CSS/JS, no build step) on Vercel.
- EN/ES switch, menu tabs + auto-scrolling dish reel, packages, story,
  gallery with lightbox, how-it-works, FAQ, booking section.
- Booking: Calendly inline embed (temporary bridge; test event link).
- Support chat (n8n workflow `YwuMiZDr3Q6JVrZU`) that hands off Tony's
  contact only when needed.
- SEO: meta + Open Graph, JSON-LD, robots.txt, sitemap.xml, 404 page.
- Assets: no logo file (text wordmark); event photography = stills from one
  10-second video; menu photos look AI-generated.

## Section log

| # | Section | Status | Branch / commit |
|---|---------|--------|-----------------|
| 01 | Visual foundation, global navigation, homepage hero | Complete — live 2026-12-09 | `section-01` → `main` (`faec79e`) |
| 02 | Homepage marketing and conversion | Complete — live 2026-12-09 | `section-02` → `main` (`8958c35`) |
| 03 | Premium interactive food menu | Complete — live 2026-12-09 | `section-03` → `main` (`1a0e145`) |
| 04 | Catering packages, comparison and pricing | Complete — live 2026-12-09 | `section-04` → `main` (`eb35938`) |
| 05 | Supporting pages + event landing pages | Complete — live 2026-12-11 | `section-05` → `main` (`178fbff`) |
| 06 | Visual quality + mobile experience audit | Complete — live 2026-12-11 | `section-06` → `main` (`ed564b9`) |
| 07 | Central database + backend foundation | Complete — live 2026-12-11 | `section-07` → `main` (`0288745`) |
| 08 | Authentication, authorization + environment isolation | Complete — live 2026-12-15 | `section-08` → `main` (`b9089e4`) |
| 09 | Dynamic website content + business catalog | Built and tested on demo — awaiting approval for live | `section-09` |
| 10 | — | Not started — awaiting the owner's prompt | — |

## Section 01 — Visual foundation, navigation, hero

**Scope:** visual foundation, global navigation, homepage hero only. Rest of
the site unchanged and operational.

### Done
- **Checkpoint:** tag `checkpoint/pre-section-01` (pushed); work on branch
  `section-01`.
- **Docs:** `CLAUDE.md` (permanent rules, verified facts, architecture,
  working rules) and this file.
- **Visual foundation** (`styles.css` `:root`): kept the brand palette
  (charcoal, cream, terracotta, gold, olive — drawn from the trailer's black,
  flame and gold) and added documented tokens: semantic colour roles
  (`--color-*`), type scale (`--fs-*`, `--lh-*`, `--tracking-label`), spacing
  scale (`--space-1…10`), containers, radius, shadow, motion durations. Old
  variable names kept, so existing sections are untouched.
- **Global navigation:** wordmark · Home, Menu, Catering, Gallery, About ·
  EN/ES · "Check Availability" CTA. Uppercase tracked links with a gold
  active/hover rule, quiet EN | ES toggle, soft top shade over the hero that
  becomes a solid bar on scroll. Mobile: full-screen panel with numbered
  serif links, EN/ES and Instagram/Facebook; CTA stays in the header bar. The
  mobile action bar CTA is now "Check Availability" too. FAQs moved out of
  the top nav (still in the footer).
- **Hero:** "Your Event. / Our Tacos. / *Unforgettable Memories.*" (three
  staggered lines), supporting copy, primary CTA "Check Your Date & Get a
  Quote" (→ booking section), secondary "Explore Catering Packages"
  (→ packages), "Questions first? Chat with us". Existing dusk footage +
  matching poster, legibility scrim, slow drift, film grain; editorial photo
  caption on wide screens; location label splits cleanly on phones.
- **Spanish:** all new strings translated (`nav.home`, `cta.availability`,
  `cta.quote2`, `cta.packages`, `hero.title`, `hero.lede`, `hero.caption`,
  `hero.eyebrow`); unused `cta.menu` removed.
- CSS/JS cache tag bumped to `?v=s01b`.

### Tests
- No `package.json` → no build or lint scripts exist. Ran instead:
  `node --check` on all JS (pass); duplicate-ID, anchor, missing-file,
  JSON-LD, translation-coverage and markup-balance checks (all pass).
- Browser: 1440, 1024 and 375 px; mobile menu open/close; EN↔ES; all nav and
  hero links resolve; hero CTA scrolls to booking and loads the calendar;
  no horizontal scroll.
- Lighthouse mobile 96 / 100 / 100 / 100 (LCP 2.7 s, CLS 0.05);
  desktop 99 / 100 / 100 / 100 (LCP 0.6 s).
- Motion is transform/opacity only; `prefers-reduced-motion` disables it via
  the global rule (not visually emulated in this test run).

### Open items / notes for later sections
- **Chat assistant wording:** the n8n system prompt (workflow
  `YwuMiZDr3Q6JVrZU`) still tells visitors to press "Plan Your Event"; the
  header/mobile button is now "Check Availability". Update the prompt when
  this goes live (the n8n connector was not available in this session).
- "Plan Your Event" / "Reserve Your Date" remain in the footer and packages
  sections (outside this section's scope).
- Calendly is still the booking target behind "Check Availability" until the
  native booking system section.

## Section 02 — Homepage marketing and conversion

**Scope:** remaining homepage sections, benefit-led copy, sticky mobile CTA.
Navigation, hero and design system from Section 01 preserved.

### Homepage order (built)
1. **Trust** (`#trust`) — verified facts only: three food trucks / up to three
   events a day, cooked on-site, Tri-Cities local, $200 reserves the date +
   Tony confirms the total; links to real events on Instagram and Facebook.
2. **Why TC Tacos** (`#about`, keeps the nav's About link) — the four
   benefits: be a guest at your own party, fresh never reheated, we come to
   you, a moment guests remember; trailer slogan quote.
3. **Food preparation + menu** (`#menu`) — "Cooked fresh, right at your
   event", hot-pans photo, three prep points, then the dish reel and tabs.
4. **Package preview** (`#packages`) — own band, verified starting prices
   only, deposit note, CTA.
5. **Occasions** (`#services`) — weddings, birthdays/graduations, company,
   private, community; CTA added.
6. **How it works** (`#how-it-works`) — 3 steps; CTA added.
7. **Real event photography** (`#gallery`).
8. **Testimonials** (`#reviews`) — stays hidden: no verified reviews exist.
   Add real ones to `TC_REVIEWS` in `main.js` to show it.
9. **FAQ** (`#faq`).
10. **Final booking CTA** (`#book`) — "Your celebration. Our tacos. Let's
    lock in your date." + Calendly bridge + honest inquiry fallback ("Not
    ready to book yet? Ask a question" → chat) + contact card.

Consistent CTA everywhere: "Check Your Date & Get a Quote" / "Check
Availability" → `#book`.

### Other changes
- Nav highlight now clears on sections without a nav link (was stuck on the
  last matched item) — `main.js`.
- Sticky mobile bar (Chat + Check Availability): hidden over the hero and the
  booking section; `scroll-padding-bottom` keeps focused content clear of it;
  footer padding keeps the page end visible.
- Booking lede no longer says "no phone call needed" (tone rule).
- Spanish parity: 23 new strings; 5 obsolete keys removed. Cache tag `?v=s02b`.

### Claims check
Only facts from CLAUDE.md. No reviews, awards, customer counts, years in
business or urgency. Benefit copy describes the service (arrive, set up, cook
on-site, serve) without unverified promises such as cleanup.

### Tests
- `node --check` all JS; IDs, anchors, files, translations, alt text, one H1,
  no heading-level jumps, balanced markup, fake-claims scan — all pass.
- Browser 1280 + 375 px; every section, nav highlight per section, all 7
  booking CTAs, "Ask a question" → chat, EN↔ES, sticky bar behaviour, no
  horizontal scroll.
- Lighthouse mobile 97 / 100 / 100 / 100 (CLS 0).
- No package.json → no build/lint scripts; Vercel preview build is the
  production build check.

### Open items
- n8n chat prompt still references "Plan Your Event" (see Section 01).
- Testimonials need real, permission-cleared reviews.
- Calendly remains the bridge until the native booking section.

## Section 03 — Premium interactive food menu

**Scope:** a dedicated menu page, a central menu data source, reusable food
cards, category filtering, EN/ES.

### Data (single source of truth)
- `data/menu.js` → `window.TC_MENU` `{ version, categories[], items[] }`,
  JSDoc-typed (`MenuCategory`, `MenuItem`, `MenuImage`, `LocalizedText`).
  Each item: `id, category, name{en,es}, description{en,es},
  ingredients{en,es}|null, dietary[], cateringEligible, image{base, alt{en,es}}`.
  Shaped so the shared backend can return the same records later.
- 9 dishes in 4 categories, exactly the verified menu: Asada / Al Pastor /
  Pollo tacos and quesadillas, Quesabirria, Taco Boxes, Sodas.
- `ingredients` = the main filling only, as already published on the site;
  `null` for Taco Boxes and Sodas (nothing verified). `dietary` is empty for
  every dish: no dietary label is verified.
- The homepage no longer hand-writes dishes: the reel and tabbed preview render
  from the same data (21 per-dish translation keys removed from `lang.js`).

### Rendering — `menu-render.js`
- `TCMenu.foodCard(item, opts)`: the reusable card (photo, category, name,
  description, main ingredients, verified dietary tags if ever present,
  "Available for catering", "Request for your event" → booking).
- `[data-menu-reel]`, `[data-menu-tabs]` (homepage), `[data-menu-page]` (/menu).
- Language switch updates rendered text in place (`data-menu` bindings).

### /menu page (`menu.html`, clean URL via `cleanUrls`)
- Dark intro + catering CTAs; sticky chip filter rail (All / Tacos /
  Quesadillas / Specialties / Drinks, with counts) that scrolls sideways on
  phones; groups fade/slide in on filter (reduced-motion safe); deep links
  `/menu#tacos` etc.; live dish count for screen readers.
- Honest notes: no allergen/dietary details yet and no allergy guarantee;
  not an online store (choose dishes when you reserve, Tony confirms menu and
  total, packages from $1,000); chat for questions. Closing booking CTA.
- Nav "Menu" now goes to `/menu`; homepage menu section links "See the full
  menu". Sitemap updated; the old `/menu.html → /#menu` redirect replaced.

### Fixes to earlier work
- **Scroll reveals never fired for clipped elements** (live bug): headings
  and photos using clip-path reveals stayed invisible in Chromium because a
  fully clipped target never reports intersecting. They are now observed via
  their parent (`main.js`).
- Sticky mobile bar now also works on pages without a hero.

### Media
- Dish photos served as WebP 360w (17–24 KB) / 720w (53–73 KB) with
  `srcset`/`sizes`, lazy below the fold, explicit dimensions (CLS 0). PNG
  originals stay excluded by `.vercelignore`.

### Tests
- `node --check` all JS; both pages: IDs, anchors (incl. `/#…` cross-page),
  files, translations (none missing/unused), one H1, balanced markup, no phone
  or email in markup; data completeness; no dietary/allergy-safe claims.
- Browser 1280 + 375 px: filter by click, keyboard and deep link; aria-pressed
  state; Spanish (chips, cards, alt text, labels, live count); homepage tabs
  (click + arrow keys), reel, Spanish; nav highlight; all reveals fire; no
  console errors; no horizontal scroll.
- Lighthouse mobile — /menu 97/100/100/100, home 96/100/100/100, CLS 0.

### Open items
- Dietary/allergen info: add to `dietary` / `ingredients` only once TC Tacos
  confirms it.
- n8n chat prompt: still says "Plan Your Event"; could also mention the menu page.
- Calendly remains the bridge until the native booking section.

## Section 04 — Catering packages, comparison and pricing presentation

**Scope:** package data, package cards, comparison, pricing explanation,
quote steps, add-on component, package selection CTAs. No payments or price
calculations. Checkpoint tag `checkpoint/pre-section-04`.

### Data — `data/packages.js` (`window.TC_PACKAGES`, JSDoc-typed)
- `packages[]`: `id, order, name{en,es}, idealFor{en,es}, startingPrice,
  featured`. Names are configurable: Backyard Fiesta / Fiesta en el Patio
  ($1,000), Grand Fiesta / Gran Fiesta ($2,000), Signature Celebration /
  Celebración Signature ($3,000). "Ideal for" reuses the copy already
  published for the Small / Standard / Large tiers. `featured` is visual only;
  no "most popular" claim.
- `included[]`: only verified facts, the same for every package: cooked fresh
  on-site from the truck and served; choice from the catering menu (options
  vary); $200 deposit reserves the date; Tony reviews every booking and
  confirms the total.
- `comparison[]`: rows with typed cells (`price | idealFor | check | quote |
  text`). Guest count and food quantities/service time are `quote`
  ("Set in your quote"); nothing is invented per package.
- `customization[]`, `priceFactors[]` (guest count, menu, location, event
  details), `quoteSteps[]` (the current booking flow).
- `addons[]`: **empty**. The reusable add-on card renders only entries with
  `approved: true`; its section hides while none exist. Tested in the browser
  with an approved and an unapproved test entry: only the approved one shows.

### Rendering — `packages-render.js`
- `TCPackages.packageCard(pkg, 'full'|'compact')`, `compareTable()`,
  `addonCard()`; mount points `[data-packages-cards]`,
  `[data-packages-compare]`, `[data-packages-list]`, `[data-packages-factors]`,
  `[data-addons]`, `[data-package-choice]`. Re-renders on language change.
- **Package selection:** every "Choose …" button stores the package in
  sessionStorage and goes to the booking section (homepage: scrolls and loads
  the calendar). The booking sidebar shows "Your package · Starting at $X:
  mention it when you book, Tony confirms your final total", with
  Compare / Clear. No prices are calculated and nothing is sent to Calendly.

### /packages page (`packages.html`, generated)
Intro + CTAs → full package cards with "Starting price, not a final quote" →
disclaimer → included with every package → comparison table (`#compare`;
sticky package header; on phones each row becomes a full-width label over
three values) → make it yours → add-ons (hidden) → how your final price is set
+ what shapes your quote → how to get your personalized quote (4 steps, chat
fallback) → closing booking CTA.

### Homepage and site
- `#packages` preview now renders compact cards from the same data and adds
  "Compare packages in detail" → `/packages`. Hand-written package text and
  its 7 Spanish keys removed.
- Menu page "Explore Catering Packages" → `/packages`; footer link
  "Packages"; sitemap entry. The main nav is unchanged (Section 01 set it).
- **New dev tool `scripts/build-pages.js`:** regenerates `menu.html` and
  `packages.html` from `index.html` (head, header, footer, mobile bar,
  scripts) + `pages/*.main.html`, so shared markup can't drift. Verified it
  reproduces the previous `menu.html` exactly apart from the intended changes.

### Tests
- `node --check` all JS; all three pages: IDs, anchors, cross-page anchors,
  routes, files, translations (none missing/unused), one H1, balanced markup;
  generated pages up to date; data bilingual; prices exactly 1000/2000/3000;
  0 add-ons published; no per-person, guest-limit, quantity, "most popular"
  or urgency wording.
- Browser 1280 + 375 px: cards, comparison (sticky header on both), selection
  from /packages → /#book with reminder, homepage card → booking with
  reminder, Clear, Spanish on every element, add-on fixture, no horizontal
  scroll, 44px+ targets, no console errors.
- Lighthouse mobile — /packages 99/100/100/100 (CLS 0); home 95/100/100/100.

### Open items
- Home hero shows CLS 0–0.05 between Lighthouse runs; the same happens on
  `main` before this section (font timing in the hero). Worth a look later.
- Real package differences (inclusions, guest ranges, service length) and any
  add-ons need TC Tacos' confirmation before they're added to the data.
- Calendly can't receive the chosen package automatically yet; the native
  booking section should take it from `sessionStorage['tc-package']`.
- n8n chat prompt: still says "Plan Your Event"; package names are new.

## Section 05 — Supporting pages and event landing pages

**Scope:** About, Gallery, Contact and FAQ pages; catering landing pages for
weddings, birthdays, graduations, corporate events and private celebrations;
page metadata; bilingual; verified contact options only; no new external
integrations. Checkpoint tag `checkpoint/pre-section-05`, branch `section-05`.

### Data and components (no duplicated pages)
- **`data/events.js`** (`TC_EVENTS`): one database-ready record per occasion
  — metadata, eyebrow/H1/lede, real event photo + bilingual alt, four
  benefits, shared catering-information items, suggested starting package,
  package guidance, FAQ ids, closing CTA title.
- **`data/faq.js`** (`TC_FAQ`): 25 questions in 5 categories, now the single
  source for the homepage FAQ, `/faq` and the event pages. The homepage's
  hand-written FAQ and its 18 Spanish keys were replaced by it (same 9
  questions, same order; the pricing answer now uses the package names).
- **`landing-render.js`** (`TCLanding`): string-based components — benefits,
  info list, package guide, FAQ list, grouped FAQ page, topics list, event
  links, hero image. Used twice: by `scripts/build-pages.js` to pre-render
  English HTML (crawlable, works without JS) and in the browser to re-render
  on the EN/ES switch. Deep links like `/faq#faq-deposit` open the question.
- **One template** `pages/_event.main.html` → `catering/<slug>.html` for every
  record. Sections: hero (H1, lede, quote + chat CTAs, photo) → benefits →
  "What to know before you book" → package guidance + compact package cards
  (`data-packages-suggest` highlights the suggested package) → event FAQs →
  closing CTA + links to the other occasions.
- `packages-render.js`: optional `data-packages-suggest` on compact card rows.

### Pages
- **/about** — what TC Tacos does (verified facts only), 3 trucks · up to 3
  events a day · 3 cities · $200 deposit, how we cater, links to every
  occasion page, Instagram/Facebook, CTA. No history, owner title or reviews.
- **/gallery** — 8 real event photos (all from the one filmed event, said
  plainly) with the existing lightbox; translated captions and alt text.
- **/contact** — chat (primary), Call/Text/Email Tony (open the chat first,
  exactly like the rest of the site; no number or email in the markup),
  Instagram, Facebook, service area, booking and FAQ links. No form.
- **/faq** — all questions grouped (booking, pricing, food, service area,
  by occasion), sticky topic list, chat + booking CTAs.
- **/catering/weddings, /birthdays, /graduations, /corporate-events,
  /private-celebrations** — event-specific headline, benefits, catering
  info, package guidance (pointing only to each package's existing "ideal
  for" wording), 4 relevant FAQs, quote/availability and chat CTAs.

### Site-wide
- Nav: Gallery → `/gallery`, About → `/about` (the homepage sections stay).
- Homepage: "Plan by occasion" links under the occasions list, "More about
  TC Tacos", "See the full gallery", "See all questions".
- Footer: FAQs → `/faq`, new Contact link, new "Catering for" column.
- Metadata: unique title, description, canonical, `og:*` and new
  `twitter:title/description` on every generated page; each event page has
  its own 1200×630 share image (`assets/photos/og-*.jpg`, cropped from the
  real event photos). Sitemap lists all 13 URLs.
- `lang.js`: attribute translations (`data-i18n-alt/-label/-caption`);
  `main.js`: gallery hover captions follow the language. 97 new Spanish
  strings; none missing or unused.
- `?v=s05c`.

### Tests
- `node --check` all JS; all 12 pages: duplicate IDs, anchors, cross-page
  anchors, routes, files (src/srcset/lightbox), translations, one H1 each,
  balanced markup, no leftover placeholders, canonical = og:url, og image
  exists; every event FAQ id and package id resolves; all data bilingual;
  only $1,000 / $2,000 / $3,000 / $200 appear; no per-person, guest-count,
  hours, "most popular", award, owner or guarantee wording.
- Browser 1024 desktop: every page renders, EN↔ES on event pages, FAQ,
  gallery captions/lightbox, homepage FAQ and occasion links; suggested
  package highlighted; chat opens from Contact's Call button; no console
  errors. 360 px: no horizontal scroll on any page.
- **Bug caught and fixed:** the 4-column footer rule overrode the mobile
  breakpoints and widened every page on phones; now scoped to ≥821px.
- Lighthouse mobile: weddings 97/100/100/100, faq 98, gallery 95, about 98,
  contact 98 (all 100 accessibility/best practices/SEO, CLS 0); home
  95/100/100/100 after fixing one new low-contrast link.

### Open items
- All photography comes from one event; no wedding, graduation or office
  photos exist yet. Event pages use those real photos with honest alt text.
- Suggested packages follow the existing "ideal for" wording; TC Tacos should
  confirm they match how Tony quotes each occasion.
- n8n chat prompt doesn't know the new pages (still says "Plan Your Event").
- `privacy.html` and `404.html` are hand-written and keep their own nav.

## Section 06 — Visual quality and mobile experience audit

Full report with test results: [docs/audits/section-06-visual-audit.md](audits/section-06-visual-audit.md).

- Scanned 12 pages at 320 / 390 / 768 / 1024 / 1440 / 1920 px (72 runs):
  no overflow, no text under 12 px, one H1 per page, no skipped headings.
- Touch targets: every standalone link/control ≥ 44 px on phones and touch
  screens (footer, header CTA, logo, chat and "see all" links, FAQ occasion
  links, language buttons). Small labels raised to ≥ 12 px. Package buttons
  on one line; mobile footer link lists in two columns.
- Motion: static film grain; hero photo drift stops under the video; booking
  spinner paused until loading; hamburger/tabs/occasion list/quote no longer
  animate layout properties.
- Performance: italic font preloaded (fixed /menu CLS 0.136 → 0–0.03); menu
  scripts only on `/` and `/menu` (build script); hero videos re-encoded
  −7% / −21%.
- Keyboard and reduced-motion verified; Lighthouse mobile 95–98 performance,
  100 accessibility / best practices / SEO on 8 pages.
- Cache tag `s06a`. No new functionality, copy or business facts.

## Section 07 — Central database and backend foundation

Details: [ARCHITECTURE.md](ARCHITECTURE.md) and [DATABASE.md](DATABASE.md).

### Done
- **Database:** new free Supabase project `tc-tacos` (ref
  `ucqtwzywzspwkgsiqmgz`, us-west-1, Postgres 17, $0/month). Nothing existed
  before, so there was nothing to preserve. A local PGlite database
  (`.local/pgdata`) runs the same migrations for development and tests.
- **Schema `app`, 27 tables:**
  - roles, users, staff members, trucks
  - business settings (single row), integration settings (all disabled)
  - menu categories and items, packages and inclusions, add-ons, pricing rules
  - customers, customer requests (short status, not a pipeline)
  - availability blocks, reservation holds, resource allocations
  - quotes and lines, bookings, payments, contracts
  - messages, notifications, automation events (outbox), audit records

  Consolidated:
  - one `messages` log for every channel
  - one `availability_blocks` table for business, truck and staff
  - one `resource_allocations` table for trucks and staff
  - one generic, trigger-based audit table
- **Integrity:**
  - 199 primary-key, foreign-key, unique, check and exclusion constraints.
  - Integer cents with `>= 0` and arithmetic checks.
  - The booking/hold local date is checked against the America/Los_Angeles
    date of its start time.
  - GiST exclusion constraints stop double-booking a truck, a staff member
    or an active hold.
  - Indexes on lookups, queues and active rows.
  - `updated_at` triggers; append-only audit with actor/request context.
- **Migrations:** 6 versioned files in `supabase/migrations/`, with a
  checksum ledger that refuses edited migrations. Applied identically to
  local and Supabase: both have the same structural fingerprint and the same
  ledger.
- **Reference data (verified only):**
  - 3 roles, 3 trucks
  - $200 deposit, 3 events/day, Kennewick/Pasco/Richland
  - integrations disabled

  The catalog was synced from `data/menu.js` / `data/packages.js` (4
  categories, 9 dishes, 3 packages at 100000/200000/300000 cents, 12
  inclusions). Hold duration, public contact details, add-ons and pricing
  rules stay empty.
- **Code:**
  - `server/db/client.ts`: Postgres or PGlite behind one typed interface,
    with transactions and audit context.
  - `migrate.ts` and the `cli.ts` commands.
  - Generated `database.types.ts`.
  - `tables.ts`: typed CRUD helpers.
  - `server/api/validate.ts`: validators, America/Los_Angeles business date.
  - `server/api/errors.ts`: shared API error format.
  - `server/api/handler.ts`.
  - `api/health.ts`.
- **Secrets:** no connection string or key anywhere in the repo. `.env*` is
  git-ignored and `.env.example` names `DATABASE_URL` only. RLS is on and
  public Supabase roles have no access. The `app` schema is not exposed
  through the API.
- **Deploys unchanged:** backend folders and `package*.json` are in
  `.vercelignore`, so production remains the same static site.

### Tests
- `npm test`: **30/30 pass** on a fresh in-memory Postgres.
  - Migrations apply, re-run as a no-op and reject edited files.
  - Connectivity and timezone; RLS on all 27 tables.
  - All money columns are integer `*_cents` and there are no naive
    timestamps.
  - Verified reference data; catalog sync is idempotent with prices in cents.
  - Constraints: single settings row, contactable customer, unique email,
    FK rejection, quote and line math, fractional cents rejected, booking
    local date around midnight in PDT/PST, booking time/confirm/cancel rules.
  - Overlaps: truck allocation overlap → 23P01 (back-to-back allowed,
    released ignored); active hold overlap.
  - Payments; pricing-rule, add-on, availability, notification, automation,
    contract and integration checks.
  - `updated_at` trigger; audit actor context and append-only enforcement.
  - Typed helpers and identifier allow-list.
  - Validators, including DST dates; error mapping with no leaked internals.
  - Handler: 405, `X-Request-Id`, `no-store`.
  - `/api/health` → 503 `SERVICE_UNAVAILABLE` without a database.
- `npm run typecheck` (TypeScript 7): clean.
- **Supabase, live:**
  - Migration ledger matches local checksums; timezone America/Los_Angeles.
  - Constraint smoke test inside a rolled-back block: local date, truck
    overlap, quote math, zero payment and audit immutability, 5/5 rejected
    as expected.
  - Security advisor: only the intended "RLS enabled, no policy" notices
    (3 search-path warnings fixed by migration 0006).
- Site: `node --check` on all JS, page build unchanged, static
  link/ID/translation check passes.

### Open items
- `DATABASE_URL` is not set anywhere: local tools use PGlite. To use the
  hosted database from code, copy the Supabase connection string into a
  git-ignored `.env.local` (and later into Vercel env vars).
- No API endpoint is deployed yet. The API section must split static output
  from source before deploying `api/` (see ARCHITECTURE.md).
- Truck names are placeholders ("Truck 1–3"). Hold duration, add-ons,
  pricing rules and the payment processor await TC Tacos' confirmation.

## Section 08 — Authentication, authorization and environment isolation

Details: [AUTH.md](AUTH.md).

### Done
- **Roles:** owner, admin (Administrator), staff, customer. `manager` from
  Section 07 became `admin`. Customer accounts link to their customer record.
- **Authentication (own, server-side):**
  - scrypt password hashes; password policy; generic sign-in errors with
    equal timing.
  - 5-failure account lockout (15 min) and per-IP throttling; every attempt
    logged in `app.auth_events`.
  - Opaque session tokens stored only as SHA-256, in a `__Host-` HttpOnly,
    Secure, SameSite=Lax cookie. Idle and absolute expiry per role group.
  - Sign-out, password change (ends other sessions), account disable (ends
    all sessions), forced change of temporary passwords.
  - Origin allow-list for every state-changing request; named error states.
- **Authorization, twice:**
  - Code: permission matrix (`server/auth/authz.ts`) checked by `apiHandler`.
  - Database: RLS policies for the restricted role `app_user`, entered per
    request with the user's claims. Customers see only their own records;
    staff see only their assignments through `app.staff_assignments`
    (operational fields, no money or customer tables); only the owner
    manages administrators and integrations. Credentials, sessions and the
    sign-in log are unreachable from `app_user`.
- **Environments:**
  - DEMO database: new free Supabase project `tc-tacos-demo`
    (ref `chjxhlkqzhbslwaivphn`, us-west-1, $0/month). LIVE stays `tc-tacos`.
    Locally: `.local/pgdata-demo` and `.local/pgdata-live`.
  - Each database is stamped once (`app.environment`, immutable). The server
    refuses to run when `APP_ENV` does not match (503 `environment_mismatch`).
  - Triggers: live refuses simulated payments and simulated integrations;
    demo refuses real providers; an unstamped database refuses all payments.
  - Demo data: fictional, visibly labelled customers ("(Demo Customer)",
    `.invalid` emails, 555-01xx phones), test requests/quotes/bookings,
    simulated deposits, test messages and an internal note, truck/crew
    allocations, a hold, a maintenance block, notifications, a skipped
    automation event.
  - `demo:provision` (accounts with new random passwords, saved only to
    git-ignored `.local/`), `demo:reset` and `POST /api/demo/reset`; all
    refused in live by code and by the stamp check inside the generated SQL.
    No reset routine is installed in any database; audit records stay
    append-only everywhere.
  - Live: no fictional records, no accounts; integrations are reported as
    disconnected. The first real account is created with `users:create`.
- **Endpoints:** `/api/auth/login|logout|session|password`,
  `/api/admin/users`, `/api/admin/integrations`, `/api/demo/reset`;
  `/api/health` now reports the environment.
- **Migrations:** 0007 `auth_rls`, 0008 `environment` — rewritten before
  any hosted apply to be purely additive (owner review, 2026-12-14): no
  DELETE/DROP/REVOKE/UPDATE/CREATE OR REPLACE, no security-definer
  functions, `manager` role retired instead of deleted, explicit per-table
  grants instead of grant-all-then-revoke.
- **Hosted demo (2026-12-15):** `tc-tacos-demo` was down (Supabase-side
  Postgres stop on 2026-12-14); the owner restarted it. Applied 0001–0008
  through the connector with ledger rows matching the local checksums,
  loaded the catalog (4 categories, 9 items, 3 packages, 12 inclusions),
  stamped it `demo`, and loaded the demo data with the new insert-only
  `demo-sql --accounts --first-load` (no DELETE/UPDATE). Passwords exist
  only in git-ignored `.local/demo-credentials.hosted.json`.
- **Types:** `server/db/database.types.ts` regenerated from the hosted
  schema (adds credentials, sessions, auth events, environment,
  `staff_assignments` and the claim functions).
- **Docs:** `AUTH.md` (roles, sessions, error states, environments, env
  variables), `.env.example` (`APP_ENV`, `DATABASE_URL`, `APP_ORIGINS`, no
  values), DATABASE.md, ARCHITECTURE.md, CLAUDE.md.

### Tests
- `npm test`: **53/53 pass** (30 earlier + 23 new) on fresh in-memory demo
  and live databases.
  - Hashing and policy; sign-in for every role; tokens stored only as hashes.
  - Same error for unknown email and wrong password; lockout; IP throttling.
  - Session states: missing, unknown, idle/absolute expiry, signed out,
    disabled account. Cookie flags.
  - Password change rules; temporary passwords blocked from admin endpoints.
  - Permission matrix; administrators cannot create administrators/owners
    or disable them; staff and customers cannot manage accounts.
  - RLS cross-account: customer A cannot read, change or create customer B's
    records, cannot see internal notes, cannot pay, cannot raise their own
    role, cannot read credentials/sessions. Staff see one assignment with no
    money/email columns and none of the customer tables. Admins see all
    operational data but not owner accounts; only the owner changes
    integrations. Audit records who acted.
  - Environments: stamps immutable, mismatch and missing `APP_ENV` refused,
    live refuses simulated payments/integrations, demo refuses real ones,
    demo seed/reset refused in live, live holds no fictional records.
    Demo labels, simulated payments, reset restores data and keeps accounts.
  - HTTP: sign-in, cookie, origin blocking, role gates on admin and demo
    endpoints, sign-out; demo reset is 404 in live; a demo session token and
    demo accounts mean nothing to live; mismatched `APP_ENV` answers 503.
- `npm run typecheck`: clean.
- CLI run on local databases: migrate → stamp → catalog → demo provision
  (6 accounts, 3 customers, 3 bookings, 3 payments, 4 messages) → reset;
  `demo:reset` with `APP_ENV=live` refused.
- Site: unchanged (`node --check`, static checks).
- Hosted demo (`tc-tacos-demo`), as each role inside rolled-back
  transactions:
  - Reads: owner sees 6 accounts, admin 5 (not the owner), each customer
    only their own customer/booking/payment and non-internal messages,
    staff no customers/bookings/payments and exactly one assignment; no
    claims = nothing; credentials unreadable for every role.
  - Writes: customer editing another's booking, staff editing bookings,
    admin promoting themself, admin changing an integration → 0 rows;
    customer filing a request for another customer → 42501.
  - Environment: real-provider payment and live integration refused
    (23514), stamp change refused (P0001), sessions unreachable (42501).
  - Ledger 0001–0008 matches local checksums.
- Supabase advisors (demo): security — only INFO "RLS enabled, no policy"
  on `user_credentials`, `sessions`, `auth_events`, `schema_migrations`,
  which is intended (server-only, no `app_user` grant = deny). Performance —
  WARN multiple permissive policies (owner/admin + own-row policies; speed
  only, merging them would need DROP POLICY, left as is), INFO unindexed
  foreign keys and unused indexes (new database).

### Pre-live verification (2026-12-15)
- Preview for `ab89145`: Vercel status success. The Vercel connector had
  lost team access, so the protected preview URL was not opened directly;
  `git diff main..section-08` touches no deployed file (all changes are in
  `.vercelignore`d paths), so the preview's static files equal production.
- The preview and production run no backend: no `api/` functions are
  deployed and no database variables are set in Vercel, so neither can
  reach the demo or the live database. Production returns 200 for every
  public page and asset and 404 for `/api/*`, `server/`, `supabase/`,
  `docs/`, `package.json`, `.env.example` and `.local/` files.
- Site: `node --check` on all JS and the page/link/translation checks pass.
- Hosted demo sign-in: for all 6 accounts the hash stored in
  `tc-tacos-demo` matches the one generated with the saved password, the
  saved password verifies with `server/auth/password.ts`, a wrong one is
  rejected; every account is active, unlocked, linked to its customer or
  staff record, and has no open sessions. (A full HTTP sign-in against the
  hosted database needs `DATABASE_URL`, which is not set; the HTTP flow is
  covered by `npm test` on local databases.)
- 0007/0008: unchanged since `45c629d`; checksums equal the demo ledger;
  executable SQL has no DROP/DELETE/TRUNCATE/REVOKE/UPDATE/CREATE OR
  REPLACE/SECURITY DEFINER (keyword hits are FK `on delete` rules, grant
  privileges, a `for delete` policy and a trigger that blocks deleting the
  stamp).
- Live compatibility (read-only): Postgres 17.12, connect role `postgres`
  (same as demo), ledger 0001–0006 with matching checksums, none of the new
  tables/columns/constraints/functions/policies/role present, 0 users, 0
  customers/bookings/payments/messages, no demo records.
- Backup: Supabase free plan has no automatic daily backups. A read-only
  snapshot of every live `app` row (27 tables) was saved to git-ignored
  `.local/live-snapshot-2026-12-15-pre-0007.json`; the schema is rebuilt
  from migrations 0001–0006. Rollback plan in DATABASE.md.

### Live database migration (2026-12-15, owner-approved)
- Preflight, right before applying: project `tc-tacos`
  (`ucqtwzywzspwkgsiqmgz`), ledger 0001–0006 with matching checksums, none
  of the new objects present, 0 users/customers; the payloads were the
  committed 0007/0008 files byte for byte (checksums `b44034e5…`,
  `e651b96b…`). Between 0007 and 0008, live data matched the pre-0007
  snapshot (last row change 2026-12-11), so the snapshot is current.
- Applied 0007 `auth_rls` and 0008 `environment`, each with its ledger
  row, then `insert into app.environment (name) values ('live')`. Ledger:
  8 rows; 55 policies; role `app_user` present.
- Verified on live as `app_user` with test claims (no data changed):
  no claims → no catalog rows; customer → catalog only (0 customers,
  integrations, audit, trucks); staff → trucks only (0 integrations,
  0 assignments); admin → 5 integrations, 9 audit rows; owner →
  credentials, sessions and the migration ledger denied (42501). Changing
  the stamp → P0001; a simulated payment or simulated integration → 23514.
- No fictional records: 0 users, customers, bookings, payments, messages,
  staff, credentials, sessions; catalog/settings/trucks/audit unchanged.
  All 5 integrations still `disabled` (payments, email, SMS, n8n, Calendly
  not activated).
- Advisors on live match demo: security only INFO rls_enabled_no_policy on
  the 4 server-only tables (intended); performance 23 WARN
  multiple_permissive_policies (kept, fixing needs DROP POLICY), 19 INFO
  unindexed FKs, 36 INFO unused indexes (empty tables).
- Production site after the migration: all public pages/assets 200;
  `/api/*`, `server/`, `.env.example`, `package.json`, `.local/` 404.
  `npm test` 53/53, `npm run typecheck` clean.

### Go-live (2026-12-15, owner-approved)
- Pre-merge: clean tree, `section-08` = `origin/section-08`, `main` an
  ancestor (fast-forward, no conflicts). No tracked `.local/`, credential,
  snapshot or database files; none of the 6 hosted demo passwords appears
  in any tracked file or in git history; `.env.example` holds names only.
  The only test passwords in the diff are throwaway accounts on the
  reserved `.invalid` domain, created inside the tests' temporary local
  databases.
- `main` fast-forwarded `da93430` → `b9089e4` and pushed; Vercel production
  deployment succeeded. No deployed file changed (all 30 changed paths are
  `.vercelignore`d).
- Production: 23 public pages/assets 200; `/api/*`, `server/`,
  `supabase/`, `tests/`, `docs/`, `CLAUDE.md`, `package.json`,
  `.env.example` and `.local/` files 404; homepage has no demo or
  credential text; page/link/translation checks pass.
- Databases after the merge: live and demo ledgers identical (0001–0008,
  same checksums), 55 policies each. Live stamp `live`, 0 users /
  customers / bookings / payments / messages. Demo stamp `demo`, demo
  records only, payments `simulated` only. Every integration `disabled`
  in both (no payments, email, SMS, Calendly, n8n or Google Calendar).
- Recovery: branch `section-08` kept at `b9089e4`; tag
  `checkpoint/pre-section-09` marks the state before Section 09; live data
  snapshot in `.local/` (pre-0007).

### Open items
- Hosted integration tests run through the connector only; `npm test`
  against a hosted database needs `DATABASE_URL`, which is not set.
- No real accounts exist. TC Tacos creates the owner account with
  `users:create` (temporary password, changed at first sign-in).
- The backend is still not deployed (see ARCHITECTURE.md); `APP_ENV`,
  `DATABASE_URL` and `APP_ORIGINS` are not set in Vercel.
- No sign-in screens yet; they arrive with the Manager app and the customer
  booking sections.

## Section 09 — Dynamic website content and business catalog

Branch `section-09` from `main` (`8d78dec`); recovery tag
`checkpoint/pre-section-09`. How it works: ARCHITECTURE.md "Website content".

### Done
- Migration 0009 `public_content` (additive): see DATABASE.md. Reuses the
  existing settings and catalog tables; new tables only for FAQs and
  announcements.
- `GET /api/content`, `/api/admin/content`, `/api/admin/settings` and the
  services behind them (`server/content/`). No dashboard.
- Website reads menu, photos, packages, prices, add-ons, contact, cities,
  hours, FAQs, announcements and status from the database, in English and
  Spanish, with a fallback. Design unchanged; new parts are the announcement
  strip, the booking status notice and the hours block (hidden until hours
  are confirmed).
- The API deploys as one generated file, `api/index.mjs`.
- `db:seed-catalog` became insert-only, because the database is now the
  authority.

### Tests (2026-12-15)
- `npm test` 71/71 (18 new; 76/76 after the corrections below), `npm run typecheck` clean, `node --check` on
  every script, page/link/translation checks pass. The project has no linter.
- Browser, against the local demo database through the real admin API: 12
  pages × EN/ES × 375/768/1366 px (72 views) with a changed price, changed
  deposit, hidden dish, hours, announcement and paused bookings; then 48 views
  with normal content. No overflow, stale price, unfilled token or console
  error. An announcement left an open page when it expired.
- No API at all: site renders from the fallback, prices labelled as recent.
- Mobile Lighthouse (local) on / and /packages: 99 / 100 / 100 / 100, CLS 0.
- `vercel build` (CLI 48): one function, no server source in static output.
- Hosted demo: 0009 applied; content fingerprints equal a local build;
  65 policies (55 + 10); security advisor unchanged. Visitor test with
  temporary `zz-test-` records, rolled back: only the live announcement and
  active package visible, 0 writable tables, nothing left behind.
- Found and fixed while testing: long strip covering the mobile headline;
  rewrite adding a space to the path; database city and package names not
  escaped on event pages.

### Corrections (2026-12-15, owner's review)
- **Database TLS:** the Section 07 client encrypted without verifying the
  server. It now verifies chain and host name against Supabase's root CA, and
  ignores TLS options in the connection string. Checked against the
  tc-tacos-demo pooler (handshake verified, answer from the server to a
  non-existent role); a self-signed impostor and a wrong host name are refused,
  also with `sslmode=no-verify`. A signed-in query still needs the owner's
  connection string.
- **/#book from other pages:** the browser animated about 9,000 px from the top
  of the homepage, so slow phones showed the hero first and an animation that
  did not run left visitors at the top. Arrivals now land directly. 352 clicks
  on every booking link of all 12 pages, 1366 and 390 px, first and repeat
  visit: all land on the section. Also with the real calendar, slow phone,
  background tab, late content and reduced motion. Reload and back keep the
  visitor's place.
- **Metadata:** no price in static descriptions; live price filled in from the
  database (checked with $1,150 / $250), none when the API is down.
- `npm test` 76/76, types clean.

### Open items
- **Live needs approval:** migration 0009, then the content load, after a new
  snapshot of the live rows.
- **Vercel settings.** Preview has `APP_ENV`, `APP_ORIGINS` and
  `DATABASE_URL`, but the password in `DATABASE_URL` is rejected (see below).
  Production has a `DATABASE_URL` (saved 2026-12-20 together with the Preview
  ones, so possibly the demo string; value not checked) but no
  `APP_ENV` or `APP_ORIGINS`, so its API stays off. Before merging, confirm
  that the Production value is the **tc-tacos** string, add the other two and
  update live; until then the site would run on its fallback and label prices
  as recent.
- The chat assistant still uses fixed prices and menu and does not know the
  operating status (ARCHITECTURE.md). Deferred to Section 27 by the owner.
- **Free Supabase projects go to sleep.** On 2026-12-20 tc-tacos-demo was
  hibernated after 5 idle days although its status said healthy. Connection
  attempts through the pooler did not wake it within 2.5 minutes. tc-tacos is
  on the same plan. The website then shows its fallback, but native booking
  (Section 10 on) cannot depend on a database that sleeps: decide on the plan
  before going live.
- **Hosted preview: database sign-in fails.** On 2026-12-20 the preview ran with
  `X-App-Environment: demo`, but every database request answered 500, code
  `28P01` (wrong password). To fix: re-enter `DATABASE_URL` for Preview
  (VERCEL_SETUP.md, steps 1 and 2), redeploy, then check `/api/health`.
  - Verified on that preview: 48 page views (12 pages, phone and desktop, EN and
    ES) show the fallback cleanly when the database fails; source files are not
    served.
  - Verified in tc-tacos-demo directly: all 9 migrations with matching
    checksums, 33 tables, 65 policies, row level security on every table.
  - The refused sign-ins appear in the pooler log of tc-tacos-demo, so the
    preview's string points at the demo project.
  - Not verified on the preview: live content, announcements, refusal of
    unauthorised changes with a working database. These pass locally. Not a blocker: development continues on the local
    database (`npm run dev`).
- TC Tacos to confirm: business hours, public email and phone.

## Sections 10–30: booking platform (2026-12-20, branch `platform`)

Built in one run under the owner's autonomous completion directive, which
replaced the stop-after-each-section rule for this work. Task list:
[EXECUTION_QUEUE.md](EXECUTION_QUEUE.md); test results: [QA_REPORT.md](QA_REPORT.md).

- Native booking (`/book`), customer portal (`/portal`), installable Manager
  (`/manager`), agency earnings (`/agency`), all on the shared API and database.
- Migration 0010 applied to the local databases and to the hosted demo
  (2026-12-20); live stays at 0008.
- Hosted demo verified on the `platform` preview (2026-12-20): request, quote,
  agreement, simulated deposit, one $50 commission, refund with one reversal.
  Multi-role browser run `scripts/role-test.cjs` (local demo): 36 of 36.
  Portal "Working…" notice added. Details in [QA_REPORT.md](QA_REPORT.md).
- Four n8n workflows created, unpublished ([AUTOMATION_REGISTRY.md](AUTOMATION_REGISTRY.md)).
- No external service is connected; production is unchanged.

## Handover pass — 2026-12-20 (late)
Connection center (statuses, Test connection, setup steps), provider tests with
simulated answers, stuck-work recovery, simulated-commission labels, fuller demo
scenario (local + hosted demo), owner training set (docs/START_HERE.md and eight
guides, screenshots in docs/screenshots). Report: docs/FINAL_ACCEPTANCE_REPORT.md.
Production and the live database unchanged.

## Final development pass — 2026-12-20 (night)
Commission settlement (migration 0011: hand-recorded payments, failed/void,
duplicate protection, audit), database-driven assistant extended to
announcements, hours, status and booking rules (demo only; production chat
unchanged), hosted demo passwords rotated with all sessions revoked,
`scripts/hosted-check.mjs` for the preview. Remaining actions:
docs/FINAL_ACCEPTANCE_REPORT.md. Production and the live database unchanged.

### 2026-12-21: hosted acceptance and provider sandbox
- n8n credential corrected through the n8n REST API (domain-restricted to the
  preview); all four workflows tested against the hosted demo and published
  (demo only): signatures, expiry, retries, failure alerts, schedules.
- Hosted: check 11/11, pages 16/16, public booking cycle 14/14.
- New `npm run sandbox:setup` / `npm run dev:sandbox` (`server/sandbox.ts`):
  real Stripe test / PayPal sandbox payments on a separate local database;
  refuses live keys and `DATABASE_URL`, drops all messaging settings.
- Tests 123/123, typecheck clean. Details: FINAL_ACCEPTANCE_REPORT.md.

### 2026-12-22: client delivery sprint
- Multi-role browser test extended (hand settlement, admin cannot test
  connections, owner retries stuck work): 39/39 on the local demo.
- Hosted: checks 11/11, pages 16/16; n8n unattended runs all successful;
  simulated hand settlement `DEMO-ZELLE-0001` added to the hosted demo.
- New docs: CLIENT_DEMO_SCRIPT (25 min), CLIENT_ONBOARDING_CHECKLIST,
  TROUBLESHOOTING_AND_RECOVERY; integration guide reference card; stale
  CLIENT_DEMO_GUIDE / OWNER_SETUP_CHECKLIST removed; MANUAL_ACTIONS rewritten.
- Private demo access sheet `.local/DEMO-ACCESS.md` (git-ignored). Stale
  credential files and the local n8n API key removed (revoke the key in n8n).
- Test fix: settlement test uses the business date. Production and live DB unchanged.


### 2026-12-22 (later) — integration gap sprint

No provider test credentials exist, so no real provider was called. Added
provider-shaped tests (Stripe protocol, PayPal protocol, push delivery):
`npm test` 126/126, typecheck clean, role test 39/39. Fixed: refunds arriving
before their payment are refused with 409 so the provider re-sends them;
push subscriptions move to whoever turned alerts on last on a shared phone;
phones failing 10 times in a row are removed; demo agreements carry a
bilingual "DEMO" stamp on screen and in print. Classification of every
integration: FINAL_ACCEPTANCE_REPORT.md → "Integration status".


### 2026-12-22 — Instant self-service booking
Migration 0012 (`booking_policy.instant_booking`, `bookings.booked_instantly`),
`server/domain/instant.ts`, `bookFromQuote` shared with quote acceptance, planner
shows total / deposit today / balance and "Reserve my date", portal shows the hold
time, new `customer.instant_booking` message, Manager toggle (EN/ES). On in the demo,
off in live (no approved guest pricing). Tests 129/129, role test 39/39.


### 2026-12-22 — Manager install page
`/install` redirects to `/manager/install` (inside the app scope, so Chrome/Edge offer the install prompt there). Install button (Android, desktop), Add to Home Screen steps (iPhone, with an "open in Safari" note for other iPhone browsers), then the Manager sign-in; opened inside the installed app it goes straight to `/manager`. EN/ES. QR code: `manager/install-qr.svg` and `docs/install-qr.png` point to the platform preview URL (regenerate with segno for the production domain). Chrome installability check: no errors. Authentication and deployment protection unchanged.
