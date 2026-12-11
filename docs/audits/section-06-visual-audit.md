# Section 06 — Visual quality & mobile experience audit

Date: 2026-12-11 · Branch `section-06` · Scope: all 12 public pages from
Sections 01–05 (`/`, `/menu`, `/packages`, `/about`, `/gallery`, `/contact`,
`/faq`, five `/catering/*` pages).

## Method

- **Automated layout scan** (in-browser script, every page × every width):
  horizontal overflow, interactive targets under 44 px, text under 12 px,
  one H1 per page, skipped heading levels.
  Widths: 320 (small phone), 390 (large phone), 768 (tablet),
  1024 (laptop), 1440 and 1920 (desktop) = **72 page/width runs**.
- **Visual pass**: screenshots at 375 px (emulated phone) and 1024 px.
- **Keyboard**: real Tab/Enter/Escape/Arrow key presses in the browser.
- **Reduced motion**: Playwright with `prefers-reduced-motion: reduce`.
- **Lighthouse 12**, mobile profile, local server.
- Static check (links, IDs, translations, metadata, prices) and
  `node --check` on every JS file.

## Findings and fixes

| Area | Found | Fix |
|---|---|---|
| Horizontal overflow | None at any width (Section 05 footer bug already fixed) | — |
| Touch targets | Footer links 19 px tall; header CTA 40 px; logo 42 px; "Chat with us" 32 px; footer contact pills 36 px; FAQ occasion links 15 px; standalone "See all / See the full …" links 20–26 px | All standalone links/controls ≥ 44 px on phones and touch screens; footer links get 44 px rows only on touch/small screens so the desktop footer stays compact; language buttons and nav links 44 px on touch screens |
| Small text | Logo sub-label 10.6 px; package card label 11.8 px; "Suggested" flag and guide pill 11.5 px | Raised to 12–12.5 px |
| Inconsistent buttons | All buttons share 3 sizes, except "Choose Signature Celebration" wrapping to two lines (77 px) on /packages at 1280 px | Tighter inline padding + balanced wrap: all three package buttons one line |
| Mobile footer | 13 links in one column (very long scroll) | Explore / Catering for side by side on phones |
| Unnecessary animation | Film-grain overlay flickered 5×/s forever over the hero; hero photo kept drifting under the playing video; booking spinner spun off-screen before the calendar started loading | Grain is static; photo drift stops once video plays; spinner paused until loading |
| Non-compositor animation (breaks the "transform/opacity only" rule) | Hamburger icon animated `top`; menu tabs animated `padding`; occasion list animated `padding-left`; story quote animated `letter-spacing` | Hamburger uses transforms; tabs/quote change instantly; occasion arrow nudges with a transform |
| Layout shift | /menu CLS 0.136: the italic heading font arrived late and re-wrapped the H1 | Italic font preloaded (used in every page's H1) → CLS 0–0.03 |
| Unnecessary JavaScript | Menu data + renderer (~20 KB) loaded on 10 pages that have no menu | Generator only includes them on `/` and `/menu` |
| Video | Desktop 2.07 MB, mobile 1.30 MB (already lazy, skipped on Save-Data/slow connections and reduced motion) | Re-encoded (x264 veryslow, CRF 27, faststart): 1.92 MB / 1.03 MB (−7% / −21%), SSIM 0.989 / 0.984 vs original |
| Images | Already WebP with 800/1600 sources, lazy below the fold, LCP image preloaded | No change needed |
| Fonts | Self-hosted WOFF2, `font-display: swap`, roman faces preloaded | Italic face preloaded (see layout shift) |
| Loading states | Calendar has loading / slow / error / fallback-link states; chat has typing state | No change needed |
| Navigation | All nav, footer and occasion links resolve; active page marked | No change needed |

Not changed (judged fine): slow hero drift on the video (subtle, compositor
only, off under reduced motion); infinite menu reel (pauses off-screen and
under reduced motion); desktop mouse-sized nav/footer links (WCAG 2.5.8
spacing exception).

## Results after fixes

**Layout scan, 72 runs:** 0 overflow, 0 text under 12 px, 1 H1 per page,
0 skipped heading levels. At 320/390/768 px every standalone target is
≥ 44 × 44 px.

**Keyboard** (weddings page, 30 Tabs): skip link first, then logo, nav,
language, CTAs, package cards, FAQ questions, footer — logical order and
a visible focus ring on every stop. Mobile menu: Enter opens, Tab enters it,
Escape closes and returns focus to the toggle. Gallery viewer: Enter opens,
→ next photo, Escape closes and returns focus to the photo. Chat: Enter opens
with focus in the message box, Escape closes and returns focus to the button.

**Reduced motion** (homepage, emulated): 0 running animations, hero video
never loaded, all reveal content visible, reel and parallax off, smooth
scroll off.

**Lighthouse mobile** (Performance / Accessibility / Best practices / SEO):

| Page | Scores | LCP | CLS | TBT |
|---|---|---|---|---|
| Home | 95 / 100 / 100 / 100 | 2.9 s | 0 | 50 ms |
| Menu | 96 / 100 / 100 / 100 | 2.8 s | 0 – 0.029 | 0 ms |
| Packages | 98 / 100 / 100 / 100 | 2.3 s | 0 | 10 ms |
| Weddings | 98 / 100 / 100 / 100 | 2.4 s | 0 | 30 ms |
| FAQ | 98 / 100 / 100 / 100 | 2.3 s | 0 | 10 ms |
| Gallery | 96 / 100 / 100 / 100 | 2.7 s | 0 | 0 ms |
| About | 98 / 100 / 100 / 100 | 2.4 s | 0 | 20 ms |
| Contact | 98 / 100 / 100 / 100 | 2.4 s | 0 | 0 ms |

(Before fixes: /menu 91 with CLS 0.136.)

**Build/static:** generator rebuild clean; static check ALL CHECKS PASS on
12 pages; `node --check` passes on all JS; Spanish switch works on every page
with no console errors.

## Still open (outside this section)

- All photos come from one evening event; dedicated wedding/office photos
  would strengthen those pages.
- Menu photos look AI-generated; real dish photos recommended.
