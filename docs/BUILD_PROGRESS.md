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
