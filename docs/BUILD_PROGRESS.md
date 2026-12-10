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
