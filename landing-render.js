/* ============================================================
   TC TACOS — LANDING & FAQ COMPONENTS   landing-render.js
   ------------------------------------------------------------
   Reusable, string-based components for the event landing pages
   (data/events.js) and every FAQ list (data/faq.js). The same
   functions run twice:
     • at build time (scripts/build-pages.js) to pre-render the
       English HTML into the generated pages, and
     • in the browser, to re-render on the EN/ES switch (tc:lang).
   Mount points:
     <main data-event="<id>">         event page context
     [data-ev-text="<field>"]         eyebrow | title | lede | benefitsTitle | infoLede | ctaTitle | name
     [data-ev-alt]                    hero image alt text
     [data-landing="benefits|info|guide|faq|links"]
     [data-faq-list="home"]           homepage FAQ (items with `home`)
     [data-faq-page]                  /faq, grouped by category
     [data-event-links]               links to every event page
   Event copy comes from our own data file and may hold simple
   inline HTML. FAQ text is editable in the database, so it is
   always escaped: only [text](/link) links and {tokens} work
   (TCContent.rich). Loads after content.js.
   ============================================================ */
(function (root) {
  'use strict';

  var UI = {
    en: { chat: 'Chat with us', otherEvents: 'Other occasions we cater', suggested: 'Suggested starting point',
          from: 'Starting at', comparePk: 'Compare all packages' },
    es: { chat: 'Chatea con nosotros', otherEvents: 'Otros eventos que atendemos', suggested: 'Punto de partida sugerido',
          from: 'Desde', comparePk: 'Comparar todos los paquetes' }
  };

  function data() {
    return { faq: root.TC_FAQ || { categories: [], items: [] }, events: root.TC_EVENTS || { events: [], info: [] }, packages: root.TC_PACKAGES };
  }
  var C = root.TCContent;
  /* Our copy may hold HTML; the values filled into it come from the database and are escaped */
  function t(o, lang) { return o ? C.tokens(o[lang] || o.en || '', lang, C.esc) : ''; }
  function rich(o, lang) { return o ? C.rich(o[lang] || o.en || '', lang) : ''; }
  function attr(s) { return String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;'); }
  function eventById(id) { return data().events.events.filter(function (e) { return e.id === id; })[0]; }
  function eventPath(ev) { return (data().events.basePath || '/catering/') + ev.slug; }
  function faqById(id) { return data().faq.items.filter(function (i) { return i.id === id; })[0]; }
  function sorted(list) { return list.slice().sort(function (a, b) { return a.order - b.order; }); }

  /* ── FAQ ──────────────────────────────────────────── */
  function faqItem(item, lang) {
    var a = rich(item.a, lang);
    if (item.chatLink) a = '<span>' + a + '</span> <a href="#chat" class="faq-chat-link" data-contact="chat" data-track-location="faq_answer">' + UI[lang].chat + '</a>';
    return '<details id="faq-' + item.id + '"><summary>' + rich(item.q, lang) + '</summary><div class="faq-a"><p>' + a + '</p></div></details>';
  }
  function faqList(items, lang) {
    return items.filter(Boolean).map(function (i) { return faqItem(i, lang); }).join('');
  }
  function homeFaq(lang) {
    var items = data().faq.items.filter(function (i) { return i.home; }).sort(function (a, b) { return a.home - b.home; });
    return faqList(items, lang);
  }
  function faqPage(lang) {
    var d = data();
    return d.faq.categories.map(function (c) {
      var items = d.faq.items.filter(function (i) { return i.category === c.id; });
      if (!items.length) return '';
      var head = '<h2 class="faq-cat-title" id="faq-cat-' + c.id + '">' + t(c.title, lang) + '</h2>';
      if (c.id === 'events') {
        // Group occasion questions under their event, linking to its page
        var groups = sorted(d.events.events).map(function (ev) {
          var evItems = items.filter(function (i) { return i.event === ev.id; });
          if (!evItems.length) return '';
          return '<h3 class="faq-sub-title"><a href="' + eventPath(ev) + '">' + t(ev.name, lang) + '</a></h3><div class="faq-list">' + faqList(evItems, lang) + '</div>';
        }).join('');
        return '<section class="faq-cat" aria-labelledby="faq-cat-' + c.id + '">' + head + groups + '</section>';
      }
      return '<section class="faq-cat" aria-labelledby="faq-cat-' + c.id + '">' + head + '<div class="faq-list">' + faqList(items, lang) + '</div></section>';
    }).join('');
  }

  function faqToc(lang) {
    var d = data();
    return d.faq.categories.filter(function (c) {
      return d.faq.items.some(function (i) { return i.category === c.id; });
    }).map(function (c) {
      return '<li><a href="#faq-cat-' + c.id + '">' + t(c.title, lang) + '</a></li>';
    }).join('');
  }

  /* ── Event page components ────────────────────────── */
  function benefits(ev, lang) {
    return '<ol class="ev-benefits">' + ev.benefits.map(function (b, i) {
      return '<li class="ev-benefit reveal"><span class="ev-benefit-num" aria-hidden="true">0' + (i + 1) + '</span>' +
             '<h3>' + t(b.title, lang) + '</h3><p>' + t(b.body, lang) + '</p></li>';
    }).join('') + '</ol>';
  }
  function info(ev, lang) {
    return '<ul class="pkg-list ev-info">' + data().events.info.map(function (it) {
      return '<li class="pkg-list-item"><div><h3 class="pkg-list-title">' + t(it.title, lang) + '</h3><p class="pkg-list-body">' + t(it.body, lang) + '</p></div></li>';
    }).join('') + '</ul>';
  }
  function guide(ev, lang) {
    var pk = data().packages, p = null;
    if (pk) p = pk.packages.filter(function (x) { return x.id === ev.suggestedPackage; })[0];
    var html = '';
    if (p) {
      html += '<p class="ev-guide-pick"><span class="ev-guide-label">' + UI[lang].suggested + '</span> ' +
              '<strong>' + rich(p.name, lang) + '</strong> · ' + UI[lang].from + ' ' + C.money(p.startingPrice) + '</p>';
    }
    return html + '<p class="ev-guide-body">' + t(ev.packageGuide, lang) + '</p>';
  }
  function faq(ev, lang) { return faqList(ev.faqs.map(faqById), lang); }
  function links(currentId, lang) {
    return sorted(data().events.events).map(function (ev) {
      var cur = ev.id === currentId;
      return '<li><a href="' + eventPath(ev) + '"' + (cur ? ' aria-current="page"' : '') + '>' + t(ev.name, lang) + '</a></li>';
    }).join('');
  }
  function imageTag(ev, lang) {
    var b = '/assets/photos/' + ev.image.base;
    return '<img src="' + b + '-1600.webp" srcset="' + b + '-800.webp 800w, ' + b + '-1600.webp 1600w" sizes="(min-width: 961px) 46vw, 100vw"' +
           ' width="' + ev.image.width + '" height="' + ev.image.height + '" alt="' + attr(t(ev.image.alt, lang)) + '" data-ev-alt fetchpriority="high" decoding="async">';
  }

  var html = { faqItem: faqItem, faqList: faqList, homeFaq: homeFaq, faqPage: faqPage, faqToc: faqToc,
               benefits: benefits, info: info, guide: guide, faq: faq, links: links, imageTag: imageTag };
  var api = { html: html, eventById: eventById, eventPath: eventPath, t: t };
  root.TCLanding = api;

  /* ── Browser rendering ────────────────────────────── */
  if (typeof document === 'undefined') return;
  function lang() { return document.documentElement.lang === 'es' ? 'es' : 'en'; }
  function set(el, s) { if (el.innerHTML !== s) el.innerHTML = s; }

  function render(initial) {
    var L = lang();
    // Pre-rendered English needs no work on first load
    var main = document.querySelector('main[data-event]');
    var ev = main && eventById(main.getAttribute('data-event'));
    if (ev) {
      document.querySelectorAll('[data-ev-text]').forEach(function (el) { set(el, t(ev[el.getAttribute('data-ev-text')], L)); });
      document.querySelectorAll('[data-ev-alt]').forEach(function (img) { img.alt = t(ev.image.alt, L); });
      document.querySelectorAll('[data-landing]').forEach(function (m) {
        var k = m.getAttribute('data-landing');
        if (k === 'links') set(m, links(ev.id, L));
        else if (html[k]) set(m, html[k](ev, L));
      });
    }
    document.querySelectorAll('[data-faq-list="home"]').forEach(function (m) { set(m, homeFaq(L)); });
    document.querySelectorAll('[data-faq-page]').forEach(function (m) { set(m, faqPage(L)); });
    document.querySelectorAll('[data-faq-toc]').forEach(function (m) { set(m, faqToc(L)); });
    document.querySelectorAll('[data-event-links]').forEach(function (m) { set(m, links(null, L)); });
    if (!initial) document.querySelectorAll('.ev-benefit.reveal').forEach(function (li) { li.classList.add('is-in'); });
  }
  render(true);
  document.addEventListener('tc:lang', function () { render(false); });
  document.addEventListener('tc:content', function (e) {
    var c = e.detail.changed;
    if (c.faq || c.packages || c.business) { render(false); openHash(); }
  });

  // Opening a deep-linked question (/faq#faq-deposit)
  function openHash() {
    var id = location.hash.slice(1);
    var d = id && document.getElementById(id);
    if (d && d.tagName === 'DETAILS') d.open = true;
  }
  openHash();
  window.addEventListener('hashchange', openHash);
})(typeof window !== 'undefined' ? window : this);
