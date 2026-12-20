/* ============================================================
   TC TACOS — LIVE CONTENT   content.js
   ------------------------------------------------------------
   The database is the source of the site's business content.
   data/*.js is the fallback copy, so a page always renders.

     1. A recent copy from this browser (max 24 h) is applied
        before first paint, so returning visitors see no change.
     2. GET /api/content brings the published content. Only the
        parts that differ are re-rendered (event `tc:content`).
     3. If the API can't be reached the page keeps working, prices
        are labelled as recent rather than current, and the booking
        status is treated as unknown.

   Text helpers (also used by scripts/build-pages.js):
     tokens(text, lang)  fills {deposit} {from} {places} {packages}
                         {price:<package>}
     rich(text, lang)    escapes HTML, then allows [text](/link)
     <data value="deposit|from|places|places-dot|places-count">
                         page copy that follows the database
   ============================================================ */
(function (root) {
  'use strict';
  var B = root.TC_BUSINESS, MENU = root.TC_MENU, PK = root.TC_PACKAGES, FAQ = root.TC_FAQ;

  /* ── Formatting ───────────────────────────────────── */
  function money(dollars) {
    var n = Number(dollars), whole = Math.round(n * 100) % 100 === 0;
    return '$' + n.toLocaleString('en-US', whole ? { maximumFractionDigits: 0 } : { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  function tr(o, lang) { return o ? (o[lang] || o.en || '') : ''; }
  function join(list, lang) {
    if (list.length < 2) return list.join('');
    return list.slice(0, -1).join(', ') + (lang === 'es' ? ' y ' : ' and ') + list[list.length - 1];
  }
  function sortedPackages() { return PK ? PK.packages.slice().sort(function (a, b) { return a.order - b.order; }) : []; }
  function lowest() {
    var p = sortedPackages().map(function (x) { return x.startingPrice; });
    return p.length ? Math.min.apply(null, p) : null;
  }
  function value(key, lang) {
    if (key === 'deposit') return money(B.depositCents / 100);
    if (key === 'from') return lowest() === null ? '' : money(lowest());
    if (key === 'places') return join(B.serviceArea, lang);
    if (key === 'places-dot') return B.serviceArea.join(' · ');
    if (key === 'places-count') return String(B.serviceArea.length);
    if (key === 'packages') return join(sortedPackages().map(function (p) { return money(p.startingPrice) + ' (' + tr(p.name, lang) + ')'; }), lang);
    if (key.indexOf('price:') === 0) {
      var p = sortedPackages().filter(function (x) { return x.id === key.slice(6); })[0];
      return p ? money(p.startingPrice) : value('from', lang);
    }
    return null;
  }
  function tokens(text, lang, filter) {
    return String(text == null ? '' : text).replace(/\{([a-z-]+(?::[a-z0-9-]+)?)\}/g, function (all, key) {
      var v = value(key, lang);
      return v === null ? all : filter ? filter(v) : v;
    });
  }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  /* Links we are willing to render: this site, an anchor, or https */
  function safeHref(u) { return typeof u === 'string' && /^(\/(?![\/\\])|#[A-Za-z]|https:\/\/)[^\s"'<>\\]*$/.test(u) ? u : null; }
  function rich(text, lang) {
    return esc(tokens(text, lang))
      .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, function (all, label, href) {
        var u = safeHref(href.replace(/&amp;/g, '&'));
        if (!u) return label;
        return '<a href="' + esc(u) + '"' + (u.indexOf('https://') === 0 ? ' target="_blank" rel="noopener"' : '') + '>' + label + '</a>';
      })
      .replace(/Tri-Cities/g, '<span class="nowrap">Tri-Cities</span>');
  }

  /* ── Content model: one shape for fallback and database ── */
  var IMG_RE = /^assets\/(menu|photos)\/[a-z0-9-]+$/;
  function pair(o) { return o && o.en ? { en: String(o.en), es: String(o.es || o.en) } : null; }
  function category(c) { return { id: c.id, name: pair(c.name), blurb: pair(c.blurb) }; }
  function item(i) {
    var base = i.image && IMG_RE.test(i.image.base) ? i.image.base : null;
    return { id: i.id, category: i.category, name: pair(i.name), description: pair(i.description), ingredients: pair(i.ingredients),
             dietary: (i.dietary || []).slice(), cateringEligible: !!i.cateringEligible,
             image: base ? { base: base, alt: pair(i.image.alt) || pair(i.name) } : null };
  }
  function inclusion(x) { return { id: x.id, title: pair(x.title), body: pair(x.body) }; }
  function pack(p, all) {
    return { id: p.id, order: p.order, featured: !!p.featured,
             startingPrice: p.startingPriceCents != null ? p.startingPriceCents / 100 : p.startingPrice,
             name: pair(p.name), idealFor: pair(p.idealFor), included: (p.included || all || []).map(inclusion) };
  }
  function addon(a) {
    var per = { per_guest: { en: ' per guest', es: ' por invitado' }, per_hour: { en: ' per hour', es: ' por hora' } }[a.pricingUnit] || { en: '', es: '' };
    var priced = a.priceCents != null;
    return { id: a.id, approved: true, name: pair(a.name), description: pair(a.description),
             priceNote: priced ? { en: money(a.priceCents / 100) + per.en, es: money(a.priceCents / 100) + per.es } : (a.priceNote || null) };
  }
  function question(q) {
    var o = { id: q.id, category: q.category, q: pair(q.q), a: pair(q.a) };
    if (q.home) o.home = q.home;
    if (q.event) o.event = q.event;
    if (q.chatLink) o.chatLink = true;
    return o;
  }
  function business(b) {
    return { name: b.name, serviceArea: b.serviceArea.slice(), depositCents: b.depositCents, email: b.email || null, phone: b.phone || null,
             instagram: b.instagram || null, facebook: b.facebook || null, hours: b.hours && b.hours.length ? b.hours : null, status: b.status || null };
  }
  function union(packages) {                                // every distinct inclusion, in order
    var seen = {}, out = [];
    packages.forEach(function (p) { p.included.forEach(function (x) { if (!seen[x.id]) { seen[x.id] = 1; out.push(x); } }); });
    return out;
  }

  var api = {
    state: 'fallback',                                      // fallback | live | offline
    announcements: [],
    money: money, tokens: tokens, rich: rich, esc: esc, safeHref: safeHref, value: value
  };
  root.TCContent = api;

  if (PK) PK.packages = PK.packages.map(function (p) { return pack(p, PK.included); });
  if (MENU) { MENU.categories = MENU.categories.map(category); MENU.items = MENU.items.map(item); }
  if (FAQ) FAQ.items = FAQ.items.map(question);

  /* Scripts below this line are browser-only */
  if (typeof document === 'undefined') return;

  var STORE = 'tc-content', MAX_AGE = 24 * 3600e3, FRESH = 10 * 60e3, TIMEOUT = 6000;
  function read() {
    try {
      var s = JSON.parse(localStorage.getItem(STORE) || 'null');
      return s && Date.now() - s.at >= 0 && Date.now() - s.at < MAX_AGE && valid(s.data) ? s.data : null;
    } catch (e) { return null; }
  }
  function write(data) { try { localStorage.setItem(STORE, JSON.stringify({ at: Date.now(), data: data })); } catch (e) {} }
  function valid(d) {
    return !!(d && d.version === 1 && d.business && Array.isArray(d.business.serviceArea) && d.business.serviceArea.length &&
      typeof d.business.depositCents === 'number' && d.menu && Array.isArray(d.menu.items) && Array.isArray(d.menu.categories) &&
      Array.isArray(d.packages) && Array.isArray(d.addOns) && Array.isArray(d.faq) && Array.isArray(d.announcements));
  }

  /** Replace a section only when it really changed. */
  function swap(target, key, next) {
    if (!target || JSON.stringify(target[key]) === JSON.stringify(next)) return false;
    target[key] = next;
    return true;
  }
  function apply(d) {
    var changed = {}, was = [JSON.stringify(B), JSON.stringify(api.announcements)];
    var packages = d.packages.map(function (p) { return pack(p); });
    changed.menu = swap(MENU, 'categories', d.menu.categories.map(category));
    changed.menu = swap(MENU, 'items', d.menu.items.map(item)) || changed.menu;
    changed.packages = swap(PK, 'packages', packages);
    if (packages.length) changed.packages = swap(PK, 'included', union(packages)) || changed.packages;
    changed.packages = swap(PK, 'addons', d.addOns.map(addon)) || changed.packages;
    changed.faq = swap(FAQ, 'items', d.faq.map(question));
    Object.assign(B, business(d.business));
    api.announcements = d.announcements;
    changed.business = JSON.stringify(B) !== was[0];
    changed.announcements = JSON.stringify(api.announcements) !== was[1];
    return changed;
  }
  /* Search and sharing descriptions. The static page never states a price;
     prices are added only while the database confirms them, and removed
     again if it can't be reached. */
  var DESC = 'meta[name="description"],meta[property="og:description"],meta[name="twitter:description"]', plain = null;
  function describe() {
    var main = document.querySelector('meta[name="description"][data-live]');
    if (!main) return;
    if (plain === null) plain = main.getAttribute('content');
    var ok = api.state === 'live' && sortedPackages().length > 0;
    var text = ok ? tokens(main.getAttribute('data-live'), 'en') : plain;
    document.querySelectorAll(DESC).forEach(function (m) { m.setAttribute('content', text); });
  }
  function announce(changed) {
    describe();
    document.dispatchEvent(new CustomEvent('tc:content', { detail: { changed: changed, state: api.state } }));
  }

  /* 1. Recent copy, before the renderers run */
  var recent = read();
  if (recent) apply(recent);

  /* 2. Published content */
  var last = 0;
  function finish(state, changed) {
    changed = changed || {};
    changed.state = api.state !== state;
    api.state = state;
    announce(changed);
  }
  function load() {
    last = Date.now();
    var ctrl = 'AbortController' in window ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, TIMEOUT);
    return fetch('/api/content', { headers: { Accept: 'application/json' }, signal: ctrl ? ctrl.signal : undefined })
      .then(function (r) {
        root.TC_ENV = r.headers.get('x-app-environment') || '';   // 'demo' keeps the chat inside the demo
        if (!r.ok) throw new Error('HTTP ' + r.status);
        var now = Date.parse(r.headers.get('date') || '') || Date.now();
        return r.json().then(function (d) {
          if (!valid(d)) throw new Error('unexpected content');
          clearTimeout(timer);
          write(d);
          // The CDN may serve an older copy while the database is down: usable, but not "current".
          finish(now - Date.parse(d.generatedAt) > FRESH ? 'offline' : 'live', apply(d));
        });
      })
      .catch(function () { clearTimeout(timer); finish('offline'); });
  }
  // Wait for the other deferred scripts, so every listener is in place
  document.addEventListener('DOMContentLoaded', load);
  // A tab left open picks up changes when the visitor comes back to it
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden && Date.now() - last > 60e3) load();
  });
})(typeof window !== 'undefined' ? window : this);
