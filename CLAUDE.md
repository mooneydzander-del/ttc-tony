# TC Tacos Catering — project instructions

TC Tacos Catering is a taco catering business in the Tri-Cities, Washington
(Kennewick, Pasco, Richland). This repository is its public website, being
rebuilt in a **30-section development project**. Progress lives in
[docs/BUILD_PROGRESS.md](docs/BUILD_PROGRESS.md).

## Permanent project rules

1. **Complete only the currently assigned work.** (The owner's 2026-12-20
   directive covered all remaining sections at once; that work is on branch
   `platform`, see `docs/EXECUTION_QUEUE.md`.)
2. **Read the persistent project documentation before each section**: this
   file and `docs/BUILD_PROGRESS.md`.
3. **Preserve previously completed functionality.** Every section ends with
   the rest of the site still working.
4. **Build a premium cinematic catering website**: authentic, editorial,
   restrained. No generic AI-template look, excessive glow, glassmorphism,
   heavy gradients or animation for its own sake.
5. **Support English and Spanish** for all visitor-facing text.
6. **No Calendly.** The native booking system on `platform` replaces it;
   production keeps the old embed until the merge.
7. **Booking is native** (`/book`, `/portal`).
8. **TC Tacos Manager** is the installable app at `/manager`.
9. **No Leads module or sales CRM pipeline in the Manager.**
10. **Use one shared backend and database** for the website and the Manager.
11. **Use actual n8n workflows when assigned.**
12. **Keep unavailable external integrations disabled or simulated** in an
    isolated demo environment, never wired to production.
13. **Never fabricate business facts or production records** (prices, reviews,
    stats, policies, ingredients, history, availability).
14. **Never expose secrets** (API keys, tokens, credentials) in code, commits,
    docs or client-side files.
15. **Run applicable tests after each section.**
16. **Update progress documentation and stop after completing the assigned
    section.**

## Verified business facts (use only these)

- Service area: Kennewick, Pasco, Richland (Tri-Cities, WA).
- Cooked fresh on-site from food trucks; three trucks, up to three events per day.
- Menu: Asada / Al Pastor / Pollo tacos and quesadillas, Quesabirria, Taco Boxes,
  Sodas. Options may vary by event.
- Packages (starting prices): Small $1,000, Standard $2,000, Large $3,000.
  Final price depends on guest count, menu, location and event details.
- $200 deposit reserves a date; Tony reviews each booking and confirms the total.
  (Instant booking, on `platform`, lets fully priced standard events skip that review;
  it is off in live until Tony approves guest pricing. Do not claim it on the live site.)
- Instagram https://www.instagram.com/tctacoscatering/ ·
  Facebook https://www.facebook.com/TCTacosCatering/
- Unverified — do not state: Tony as owner, package inclusions, deposit payment
  method, company history, reviews, years in business.

## Current architecture

- Static site plus one API function, no build step on Vercel, deployed from `main`
  (production: https://ttc-tony.vercel.app). Other branches get protected
  Vercel preview URLs.
- `index.html` (homepage), plus generated pages `menu.html`, `packages.html`,
  `about.html`, `gallery.html`, `contact.html`, `faq.html` and the event
  landing pages `catering/<slug>.html` (`/catering/weddings` etc.) —
  `cleanUrls` in `vercel.json`. **Never edit the generated pages by hand:**
  edit `pages/<name>.main.html` (page body + meta), the shared event template
  `pages/_event.main.html`, `data/events.js` / `data/faq.js`, or the shared
  header/footer/scripts in `index.html`, then run
  `node scripts/build-pages.js` and commit the output. `pages/` and `scripts/`
  are excluded from deploys. `styles.css`, `main.js` (UI/motion),
  The build script only includes `data/menu.js` + `menu-render.js` on pages with a menu mount. `booking.js` (booking links, attribution, `track()`, ad tags), `chat.js`
  (support chat), `lang.js` (EN/ES — English lives in the HTML, Spanish in
  `TC_ES`; every `data-i18n` key needs a Spanish entry).
- Chat support: n8n workflow "TC Tacos site chat support" (ID
  `YwuMiZDr3Q6JVrZU`). Tony's phone/email are revealed only after the chat
  hands off; they are not in the page markup. Its system prompt describes the
  site's buttons — update it when visible labels it mentions change. Its CORS
  allow-list must include every site domain.
- **Website content comes from the database (Section 09).** `content.js`
  fetches `/api/content`; `data/menu.js`, `packages.js`, `faq.js` and
  `business.js` are the verified starting content and the fallback. The records
  described below are that fallback shape. Renderers re-render on
  `tc:content`; `notices.js` shows announcements, booking status and hours.
  Escape database text (`TCContent.rich` / `textContent`). Prices, deposit and
  cities in copy use tokens (`{deposit}`) or `<data value="deposit">`, never
  fixed text. Page `description`s never contain a price: use
  `descriptionLive` with tokens. The chat assistant still uses fixed prices
  until Section 27. See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).
- **Menu data lives only in `data/menu.js`** (`window.TC_MENU`, JSDoc-typed,
  shaped like future database records). `menu-render.js` renders the homepage
  reel + tabs and the /menu page from it; never hand-write dishes in HTML.
  Ingredients/dietary fields hold verified info only (dietary is empty).
- **Package data lives only in `data/packages.js`** (`window.TC_PACKAGES`:
  packages, verified inclusions, comparison rows, customization, price factors,
  quote steps, add-ons). `packages-render.js` renders cards, the comparison
  table, lists, add-ons (only `approved: true`) and the booking-section package
  reminder. Package names are configurable there; prices stay $1,000 / $2,000 /
  $3,000 starting prices. No per-person prices, guest limits or quantities.
- **Event landing pages live only in `data/events.js`** (`window.TC_EVENTS`):
  one record per occasion (copy, real photo, benefits, suggested package,
  FAQ ids). The build script fills one template per record and pre-renders the
  English HTML with `landing-render.js`; in the browser the same components
  re-render for Spanish. To add an occasion, add a record (and a sitemap
  entry, footer link and `og-<photo>.jpg` share image) — never copy a page.
- **All FAQ content lives only in `data/faq.js`** (`window.TC_FAQ`): the
  homepage FAQ (`home` order), `/faq` (grouped by category) and each event
  page's questions render from it. Answers use verified facts only.
- `lang.js` also translates attributes: `data-i18n-alt`, `data-i18n-label`,
  `data-i18n-caption` (gallery captions).
- Fonts are self-hosted in `assets/fonts`; media in `assets/photos`,
  `assets/menu`, `public/videos`.
- **Shared backend + database (Section 07)** — details in
  [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) and
  [docs/DATABASE.md](docs/DATABASE.md). Supabase project `tc-tacos`
  (ref `ucqtwzywzspwkgsiqmgz`), private schema `app`, RLS on with no
  policies. Money in integer cents, `timestamptz`, business timezone
  America/Los_Angeles. Migrations in `supabase/migrations/` — never edit an
  applied one; add a file, run `npm run db:migrate`, regenerate
  `server/db/database.types.ts`. Server code in `server/` (TypeScript run
  directly by Node, `.ts` imports), endpoints in `api/`. Without
  `DATABASE_URL` the tools use local PGlite (`.local/pgdata`). The
  connection string is a secret and is not set anywhere yet. Only the
  generated bundle `api/index.mjs` is deployed: after changing `server/` or
  `api/*.ts`, run `npm run build:api` and commit it. Never edit it by hand.
  `npm run dev` runs the site + API on the local demo database.
  `npm run db:seed-catalog` is a first load and never overwrites.
  Provider sandbox (Stripe test / PayPal sandbox keys): `npm run sandbox:setup`,
  `npm run dev:sandbox` on its own local database `.local/pgdata-sandbox`
  (`server/sandbox.ts`; refuses live keys and `DATABASE_URL`).
- **Auth + environments (Section 08)** — [docs/AUTH.md](docs/AUTH.md).
  Roles owner/admin/staff/customer; own scrypt passwords + hashed session
  tokens; per-request RLS as role `app_user` via `withPrincipal`. Two
  databases: LIVE `tc-tacos` and DEMO `tc-tacos-demo`
  (ref `chjxhlkqzhbslwaivphn`), each stamped in `app.environment`;
  `APP_ENV` must match or the server answers 503. Demo data/accounts only
  via `demo:provision` / `demo:reset` (refused in live; no reset routine
  lives in any database; migrations stay additive); passwords go to
  git-ignored `.local/`, never to git. Live gets no fictional records and
  no simulated payments or integrations.

- **Booking platform** — flow in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).
  `book.js`/`calendar.js` (planner), `portal.js`, `manager/` (vanilla JS app;
  every `t('…')` needs Spanish in `manager/es.js`, checked by `npm test`; bump
  `CACHE` in `manager/sw.js` when its files change), `agency/`. Domain code in
  `server/domain`, messages in `server/messaging`, providers in
  `server/integrations`. Unapproved business rules stay empty in live. n8n
  workflow copies in `n8n/`, registry in `docs/AUTOMATION_REGISTRY.md`.

## Working rules

- **Cache busting:** bump the `?v=` tag on `styles.css` / `*.js` in
  `index.html` whenever CSS or JS changes.
- **Motion:** transform / opacity / clip-path only; everything must respect
  `prefers-reduced-motion`.
- **Checks after each section** (no site build step or linter):
  `node --check` on every JS file, link/ID/translation checks, desktop + mobile
  browser test, mobile Lighthouse. Backend: `npm test` and
  `npm run typecheck`.
- Work on a branch per section; production changes only with the owner's OK.
  Checkpoint tags: `checkpoint/pre-section-NN`.
