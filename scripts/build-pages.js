#!/usr/bin/env node
/* ============================================================
   build-pages.js — regenerate secondary pages from index.html
   ------------------------------------------------------------
   The site has no build step on Vercel. This dev-time script keeps
   /menu and /packages in sync with the homepage: it copies the
   homepage <head> assets, header, footer, mobile bar and scripts,
   and drops in each page's own <main> from pages/<name>.main.html.

   Run after changing the shared header/footer/scripts in index.html
   or any pages/*.main.html, then commit the generated *.html:
       node scripts/build-pages.js
   Each pages/*.main.html starts with:
       <!-- page: {"path":"/x","title":"…","description":"…","ogTitle":"…","navActive":"/x","ogImage":"/assets/…"} -->
   Optional: "noindex":true, "css":["flow.css"], "js":["book.js"].
   "description" must not contain prices: the static HTML can't know the
   current ones. Put them in an optional "descriptionLive" with tokens
   ({from}, {deposit}, {packages}); content.js uses it once the database
   has confirmed today's prices.
   Event landing pages (/catering/<slug>) come from ONE template,
   pages/_event.main.html, filled from each record in data/events.js.
   {{html:x}} placeholders are pre-rendered (English) with the same
   components landing-render.js uses in the browser.
   ============================================================ */
'use strict';
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8').replace(/\r\n/g, '\n');
const src = read('index.html');
const vm = require('vm');
const SITE = 'https://ttc-tony.vercel.app';

/* Load the data files + landing components exactly as the browser does */
const sandbox = { window: {} };
sandbox.window.window = sandbox.window;
vm.createContext(sandbox.window);
['data/business.js', 'data/packages.js', 'data/faq.js', 'data/events.js', 'content.js', 'landing-render.js']
  .forEach(f => vm.runInContext(read(f), sandbox.window, { filename: f }));
const W = sandbox.window, L = W.TCLanding;
if (!L || !W.TC_EVENTS || !W.TC_FAQ) throw new Error('landing data failed to load');

function between(a, b) {
  const i = src.indexOf(a); if (i < 0) throw new Error('index.html is missing ' + a);
  const j = src.indexOf(b, i); if (j < 0) throw new Error('index.html is missing ' + b);
  return src.slice(i, j + b.length);
}
const HOME_IDS = new Set([...src.matchAll(/ id="([^"]+)"/g)].map(m => m[1]));
const toHome = s => s
  .replace(/href="#(home|top)"/g, 'href="/"')
  .replace(/href="#([a-z][\w-]*)"/g, (m, id) => id === 'book' ? 'href="/book"' : (id !== 'chat' && HOME_IDS.has(id)) ? `href="/#${id}"` : m)
  .replace(/ data-book="[^"]*"/g, '');                    // booking buttons link to /book instead

/* Fill {{…}} placeholders; fail loudly on anything left over */
function fill(main, ctx, file) {
  const out = main
    .replace(/\{\{html:(\w+)\}\}/g, (m, k) => {
      if (ctx.ev) {
        if (k === 'links') return L.html.links(ctx.ev.id, 'en');
        if (k === 'imageTag') return L.html.imageTag(ctx.ev, 'en');
        if (L.html[k]) return L.html[k](ctx.ev, 'en');
      }
      if (k === 'eventLinks') return L.html.links(null, 'en');
      if (k === 'faqPage') return L.html.faqPage('en');
      if (k === 'faqToc') return L.html.faqToc('en');
      throw new Error(file + ': unknown placeholder ' + m);
    })
    .replace(/\{\{text:(\w+)\}\}/g, (m, k) => {
      if (!ctx.ev || !ctx.ev[k]) throw new Error(file + ': unknown placeholder ' + m);
      return L.t(ctx.ev[k], 'en');
    })
    .replace(/\{\{(id|suggestedPackage)\}\}/g, (m, k) => ctx.ev[k]);
  if (/\{\{/.test(out)) throw new Error(file + ': unfilled placeholder');
  return out;
}

function page(file) {
  const raw = read(path.join('pages', file));
  const metaMatch = raw.match(/^<!-- page: (\{.*\}) -->\n/);
  if (!metaMatch) throw new Error(file + ': missing page meta comment');
  const meta = JSON.parse(metaMatch[1]);
  const main = fill(raw.slice(metaMatch[0].length).trim(), {}, file);
  return build(meta, main, path.basename(file, '.main.html') + '.html', file);
}

function eventPage(ev) {
  const raw = read('pages/_event.main.html').replace(/^<!-- template:.*-->\n/, '');
  const meta = { path: L.eventPath(ev), title: ev.meta.title, description: ev.meta.description, descriptionLive: ev.meta.descriptionLive, ogTitle: ev.meta.ogTitle,
                 ogImage: '/assets/photos/og-' + ev.image.base + '.jpg', ogImageAlt: ev.image.alt.en };
  return build(meta, fill(raw.trim(), { ev }, '_event.main.html'), path.join('catering', ev.slug + '.html'), '_event.main.html + data/events.js (' + ev.id + ')');
}

function build(meta, main, out, source) {
  const url = SITE + meta.path;
  for (const k of ['title', 'description', 'ogTitle']) if (/\$\d|\{/.test(meta[k] || '')) throw new Error(`${source}: "${k}" must not contain a price or token (use descriptionLive)`);
  const live = meta.descriptionLive ? ` data-live="${meta.descriptionLive.replace(/&/g, '&amp;').replace(/"/g, '&quot;')}"` : '';

  let head = src.slice(0, src.indexOf('</head>') + 7)
    .replace(/<title>[\s\S]*?<\/title>/, `<title>${meta.title}</title>`)
    .replace(/<meta name="description"[^>]*>/, `<meta name="description" content="${meta.description}"${live}>`)
    .replace(/<link rel="canonical" href="[^"]*">/, `<link rel="canonical" href="${url}">`)
    .replace(/<meta property="og:url" content="[^"]*">/, `<meta property="og:url" content="${url}">`)
    .replace(/<meta property="og:title" content="[^"]*">/, `<meta property="og:title" content="${meta.ogTitle || meta.title}">`)
    .replace(/<meta property="og:description" content="[^"]*">/, `<meta property="og:description" content="${meta.description}">`)
    .replace(/<meta property="og:image" content="[^"]*">/, m => meta.ogImage ? `<meta property="og:image" content="${SITE + meta.ogImage}">` : m)
    .replace(/<meta property="og:image:width" content="[^"]*">/, m => meta.ogImageSize ? `<meta property="og:image:width" content="${meta.ogImageSize[0]}">` : m)
    .replace(/<meta property="og:image:height" content="[^"]*">/, m => meta.ogImageSize ? `<meta property="og:image:height" content="${meta.ogImageSize[1]}">` : m)
    .replace(/<meta property="og:image:alt" content="[^"]*">/, m => meta.ogImageAlt ? `<meta property="og:image:alt" content="${meta.ogImageAlt}">` : m)
    .replace(/<meta name="twitter:card" content="summary_large_image">/, m => `${m}\n  <meta name="twitter:title" content="${meta.ogTitle || meta.title}">\n  <meta name="twitter:description" content="${meta.description}">`)
    .replace(/\s*<!-- Hero image is the LCP element: fetch it first -->\s*<link rel="preload" as="image"[\s\S]*?fetchpriority="high">/, '')
    .replace(/\s*<script type="application\/ld\+json">[\s\S]*?<\/script>/, '')
    .replace(/(href|src)="(?!\/|https?:|#|data:)([^"]+)"/g, '$1="/$2"');

  if (meta.noindex) head = head.replace('<link rel="canonical"', '<meta name="robots" content="noindex">\n  <link rel="canonical"');
  // Extra stylesheets and scripts for one page, with the site's cache tag
  const tag = (src.match(/styles\.css(\?v=[\w]+)/) || [, ''])[1];
  if (meta.css) head = head.replace(/(  <link rel="stylesheet" href="\/styles\.css[^>]*>\n)/, (m) => m + meta.css.map(f => `  <link rel="stylesheet" href="/${f}${tag}">\n`).join(''));

  const header = toHome(between('<header class="site-header" id="top">', '</header>'))
    .replace(/<a href="([^"]+)"( data-i18n="[^"]+">)/g, (m, href, rest) =>
      href === meta.navActive ? `<a href="${href}" class="is-active" aria-current="page"${rest}` : m);
  const footer = toHome(between('<footer class="footer">', '</footer>'));
  const mobileBar = toHome(between('<div class="mobile-bar" id="mobileBar">', '</div>'));
  let scripts = (src.match(/  <script src="booking\.js[\s\S]*?<\/body>/) || [])[0];
  if (!scripts) throw new Error('index.html: scripts block not found');
  // Only ship the menu data + renderer to pages that have a menu mount.
  if (!/data-calendar[\s=>]/.test(main) && !(meta.js || []).includes('book.js')) scripts = scripts.replace(/  <script src="calendar\.js[^"]*" defer><\/script>\n/, '');
  if (meta.js) scripts = scripts.replace(/(  <script src="main\.js)/, (m) => meta.js.map(f => `  <script src="${f}${tag}" defer></script>\n`).join('') + m);
  if (!/data-menu(-page|-reel|-tabs)?[\s=>]/.test(main) && !(meta.js || []).includes('book.js')) scripts = scripts.replace(/  <script src="(data\/menu|menu-render)\.js[^"]*" defer><\/script>\n/g, '');
  const abs = s => s.replace(/(src|href)="(?!\/|https?:|#|mailto:|tel:)([^"]+)"/g, '$1="/$2"');

  const html = `${head}
<body>
  <a class="skip-link" href="#main">Skip to content</a>

  <!-- ════════ GENERATED by scripts/build-pages.js from index.html + pages/${source} — do not edit by hand ════════ -->
  ${abs(header)}

  ${main}

  ${abs(footer)}

  ${abs(mobileBar)}

${abs(scripts)}
</html>
`;
  fs.mkdirSync(path.dirname(path.join(root, out)), { recursive: true });
  fs.writeFileSync(path.join(root, out), html);
  return out;
}

const files = fs.readdirSync(path.join(root, 'pages')).filter(f => f.endsWith('.main.html') && !f.startsWith('_'));
files.forEach(f => console.log('built', page(f)));
W.TC_EVENTS.events.forEach(ev => console.log('built', eventPage(ev)));
