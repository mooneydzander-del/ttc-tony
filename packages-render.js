/* ============================================================
   TC TACOS — PACKAGE RENDERER   packages-render.js
   ------------------------------------------------------------
   Renders every package view from window.TC_PACKAGES
   (data/packages.js). Mount points:
     [data-packages-cards="full|compact"]  package cards
       + data-packages-suggest="<id>"      (event pages) highlight one package
     [data-packages-compare]               comparison table
     [data-packages-list="included|customization|quoteSteps"]
     [data-packages-factors]               what sets the final price
     [data-addons]                         approved add-ons only;
                                           hides [data-addons-section] if none
     [data-package-choice]                 booking-section reminder
   Package buttons ([data-select-package]) remember the choice in
   sessionStorage so the booking section can show it. Nothing is
   calculated or charged here.
   ============================================================ */
(function () {
  'use strict';
  var DATA = window.TC_PACKAGES;
  if (!DATA) return;
  var KEY = 'tc-package';

  var UI = {
    en: {
      from: 'Starting at', idealFor: 'Ideal for', notFinal: 'Starting price, not a final quote.', recent: 'Recent starting price. Tony confirms current pricing in your quote.',
      choose: function (n) { return 'Choose ' + n; }, chooseShort: 'Choose this package',
      included: 'Included', quote: 'Set in your quote', caption: 'Compare catering packages',
      feature: 'What you get', addonsPrice: 'Priced in your quote',
      choiceTitle: 'Your package', choiceBody: 'Mention it when you book. Tony reviews your details and confirms your final total.',
      change: 'Compare packages', clear: 'Clear', suggested: 'Suggested for this occasion'
    },
    es: {
      from: 'Desde', idealFor: 'Ideal para', notFinal: 'Precio inicial, no es una cotización final.', recent: 'Precio inicial reciente. Tony confirma el precio actual en tu cotización.',
      choose: function (n) { return 'Elegir ' + n; }, chooseShort: 'Elegir este paquete',
      included: 'Incluido', quote: 'Se define en tu cotización', caption: 'Comparar paquetes de catering',
      feature: 'Qué incluye', addonsPrice: 'Se cotiza aparte',
      choiceTitle: 'Tu paquete', choiceBody: 'Menciónalo al reservar. Tony revisa tus detalles y confirma tu total final.',
      change: 'Comparar paquetes', clear: 'Quitar', suggested: 'Sugerido para esta ocasión'
    }
  };
  function lang() { return document.documentElement.lang === 'es' ? 'es' : 'en'; }
  var C = window.TCContent;
  function tx(o) { return o ? C.tokens(o[lang()] || o.en, lang()) : ''; }
  function ui(k) { return UI[lang()][k]; }
  var money = C.money;
  function priceNote() { return ui(C.state === 'offline' ? 'recent' : 'notFinal'); }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  var ARROW = '<svg class="btn-arrow" width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  var CHECK = '<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';

  var packages = [];
  function byId(id) { return packages.filter(function (p) { return p.id === id; })[0]; }
  var onHome = !!document.getElementById('book');
  var bookHref = onHome ? '#book' : '/#book';

  /* ── Reusable package card ─────────────────────────── */
  function packageCard(p, variant, suggest) {
    var full = variant === 'full';
    var hi = suggest ? p.id === suggest : p.featured;     // an event page's suggestion replaces the default highlight
    var card = el('article', 'pkg-card' + (full ? ' pkg-card-full' : '') + (hi ? ' is-featured' : ''));
    card.id = (full ? 'pkg-' : 'pkg-preview-') + p.id;
    var name = el('h3', 'pkg-card-name', tx(p.name));
    name.id = card.id + '-name';
    card.setAttribute('aria-labelledby', name.id);
    if (suggest && hi) card.appendChild(el('p', 'pkg-card-flag', ui('suggested')));
    card.appendChild(name);

    var price = el('p', 'pkg-card-price');
    price.appendChild(el('span', 'pkg-card-from', ui('from')));
    price.appendChild(document.createTextNode(' '));
    price.appendChild(el('strong', null, money(p.startingPrice)));
    card.appendChild(price);

    var ideal = el('p', 'pkg-card-ideal');
    ideal.appendChild(el('span', 'pkg-card-label', ui('idealFor')));
    ideal.appendChild(el('span', null, tx(p.idealFor)));
    card.appendChild(ideal);

    if (full) {
      var ul = el('ul', 'pkg-card-list');
      ul.setAttribute('aria-label', ui('included'));
      p.included.forEach(function (item) {
        var li = el('li');
        li.innerHTML = CHECK;
        li.appendChild(el('span', null, tx(item.title)));
        ul.appendChild(li);
      });
      card.appendChild(ul);
    }

    var foot = el('div', 'pkg-card-foot');
    var a = el('a', full ? 'btn btn-primary pkg-card-cta' : 'pkg-card-link');
    a.href = bookHref;
    a.setAttribute('data-select-package', p.id);
    a.appendChild(el('span', null, full ? ui('choose')(tx(p.name)) : ui('chooseShort')));
    if (!full) a.appendChild(el('span', 'sr-only', ' (' + tx(p.name) + ')'));   // visible text stays first in the accessible name
    a.insertAdjacentHTML('beforeend', full ? ARROW : ' <span aria-hidden="true">→</span>');
    foot.appendChild(a);
    foot.appendChild(el('p', 'pkg-card-note', priceNote()));
    card.appendChild(foot);
    return card;
  }

  /* ── Comparison table ─────────────────────────────── */
  /* A row about an inclusion (same id) follows what each package really includes */
  function includes(p, id) { return p.included.some(function (x) { return x.id === id; }); }
  function cellFor(row, p) {
    var spec = row.cells.type ? row.cells : (row.cells[p.id] || { type: 'quote' });
    if (spec.type === 'check' && !includes(p, row.id)) spec = { type: 'quote' };
    var td = el('td', 'pkg-cmp-cell is-' + spec.type);
    td.setAttribute('role', 'cell');
    td.setAttribute('data-package', tx(p.name));        // mobile label
    switch (spec.type) {
      case 'price':
        td.appendChild(el('span', 'pkg-cmp-from', ui('from') + ' '));
        td.appendChild(el('strong', null, money(p.startingPrice)));
        break;
      case 'idealFor': td.textContent = tx(p.idealFor); break;
      case 'check':
        td.innerHTML = CHECK;
        td.appendChild(el('span', 'sr-only', ui('included')));
        break;
      case 'quote': td.textContent = ui('quote'); break;
      default: td.textContent = tx(spec.text);
    }
    return td;
  }
  function compareTable() {
    var t = el('table', 'pkg-cmp');
    t.setAttribute('role', 'table');                      // keep semantics when CSS turns rows into grids
    var cap = el('caption', 'sr-only', ui('caption'));
    t.appendChild(cap);
    var thead = el('thead'), hr = el('tr');
    hr.setAttribute('role', 'row');
    var corner = el('th', 'pkg-cmp-corner', ui('feature'));
    corner.scope = 'col'; corner.setAttribute('role', 'columnheader');
    hr.appendChild(corner);
    packages.forEach(function (p) {
      var th = el('th', 'pkg-cmp-head' + (p.featured ? ' is-featured' : ''));
      th.scope = 'col'; th.setAttribute('role', 'columnheader');
      th.appendChild(el('span', 'pkg-cmp-name', tx(p.name)));
      th.appendChild(el('span', 'pkg-cmp-headprice', money(p.startingPrice) + '+'));
      hr.appendChild(th);
    });
    thead.appendChild(hr); t.appendChild(thead);

    var tbody = el('tbody');
    DATA.comparison.forEach(function (row) {
      if (row.cells.type === 'check' && !packages.some(function (p) { return includes(p, row.id); })) return;
      var tr = el('tr', 'pkg-cmp-row is-' + row.id);
      tr.setAttribute('role', 'row');
      var th = el('th', 'pkg-cmp-label');
      th.scope = 'row'; th.setAttribute('role', 'rowheader');
      th.appendChild(el('span', null, tx(row.label)));
      if (row.note) th.appendChild(el('span', 'pkg-cmp-note', tx(row.note)));
      tr.appendChild(th);
      packages.forEach(function (p) { tr.appendChild(cellFor(row, p)); });
      tbody.appendChild(tr);
    });
    var ctaRow = el('tr', 'pkg-cmp-row is-cta');
    ctaRow.setAttribute('role', 'row');
    var blank = el('td', 'pkg-cmp-label'); blank.setAttribute('role', 'cell');
    ctaRow.appendChild(blank);
    packages.forEach(function (p) {
      var td = el('td', 'pkg-cmp-cell'); td.setAttribute('role', 'cell');
      var a = el('a', 'btn ' + (p.featured ? 'btn-primary' : 'btn-ghost-dark') + ' pkg-cmp-cta');
      a.href = bookHref;
      a.setAttribute('data-select-package', p.id);
      a.textContent = ui('choose')(tx(p.name));
      td.appendChild(a);
      ctaRow.appendChild(td);
    });
    tbody.appendChild(ctaRow);
    t.appendChild(tbody);
    return t;
  }

  /* ── Lists, factors, add-ons ──────────────────────── */
  function list(key) {
    var ol = el(key === 'quoteSteps' ? 'ol' : 'ul', 'pkg-list pkg-list-' + key);
    DATA[key].forEach(function (item) {
      var li = el('li', 'pkg-list-item');
      if (key === 'included') li.insertAdjacentHTML('afterbegin', '<span class="pkg-list-icon">' + CHECK + '</span>');
      var body = el('div');
      body.appendChild(el('h3', 'pkg-list-title', tx(item.title)));
      body.appendChild(el('p', 'pkg-list-body', tx(item.body)));
      li.appendChild(body);
      ol.appendChild(li);
    });
    return ol;
  }
  function factors() {
    var ul = el('ul', 'pkg-factors');
    DATA.priceFactors.forEach(function (f) { ul.appendChild(el('li', null, tx(f))); });
    return ul;
  }
  /** Reusable add-on card: only ever called with approved add-ons. */
  function addonCard(a) {
    var c = el('article', 'addon-card');
    c.id = 'addon-' + a.id;
    c.appendChild(el('h3', 'addon-name', tx(a.name)));
    c.appendChild(el('p', 'addon-desc', tx(a.description)));
    c.appendChild(el('p', 'addon-price', a.priceNote ? tx(a.priceNote) : ui('addonsPrice')));
    return c;
  }
  function approvedAddons() { return (DATA.addons || []).filter(function (a) { return a && a.approved === true; }); }

  /* ── Booking-section reminder ─────────────────────── */
  function getChoice() { try { return sessionStorage.getItem(KEY); } catch (e) { return null; } }
  function setChoice(id) { try { if (id) sessionStorage.setItem(KEY, id); else sessionStorage.removeItem(KEY); } catch (e) {} }
  function choiceBox(box) {
    var p = byId(getChoice());
    box.innerHTML = '';
    box.hidden = !p;
    if (!p) return;
    box.appendChild(el('p', 'book-choice-eyebrow', ui('choiceTitle')));
    var h = el('p', 'book-choice-name');
    h.appendChild(el('strong', null, tx(p.name)));
    h.appendChild(document.createTextNode(' · ' + ui('from') + ' ' + money(p.startingPrice)));
    box.appendChild(h);
    box.appendChild(el('p', 'book-choice-body', ui('choiceBody')));
    var actions = el('p', 'book-choice-actions');
    var change = el('a', null, ui('change')); change.href = '/packages#compare';
    var clear = el('button', 'book-choice-clear', ui('clear')); clear.type = 'button';
    clear.addEventListener('click', function () { setChoice(null); renderAll(); });
    actions.appendChild(change); actions.appendChild(clear);
    box.appendChild(actions);
  }

  /* ── Render everything (also on language change) ──── */
  function renderAll() {
    packages = DATA.packages.slice().sort(function (a, b) { return a.order - b.order; });
    document.querySelectorAll('[data-packages-cards]').forEach(function (m) {
      var v = m.getAttribute('data-packages-cards') || 'full';
      var sug = m.getAttribute('data-packages-suggest');
      m.innerHTML = '';
      packages.forEach(function (p) { m.appendChild(packageCard(p, v, byId(sug) ? sug : null)); });
    });
    document.querySelectorAll('[data-packages-compare]').forEach(function (m) { m.innerHTML = ''; if (packages.length) m.appendChild(compareTable()); });
    document.querySelectorAll('[data-packages-list]').forEach(function (m) { m.innerHTML = ''; m.appendChild(list(m.getAttribute('data-packages-list'))); });
    document.querySelectorAll('[data-packages-factors]').forEach(function (m) { m.innerHTML = ''; m.appendChild(factors()); });
    var addons = approvedAddons();
    document.querySelectorAll('[data-addons]').forEach(function (m) {
      m.innerHTML = '';
      addons.forEach(function (a) { m.appendChild(addonCard(a)); });
    });
    document.querySelectorAll('[data-addons-section]').forEach(function (s) { s.hidden = addons.length === 0; });
    document.querySelectorAll('[data-package-choice]').forEach(choiceBox);
  }
  renderAll();
  document.addEventListener('tc:lang', renderAll);
  document.addEventListener('tc:content', function (e) {
    var c = e.detail.changed;
    if (c.packages || c.business || c.state) renderAll();
  });

  /* ── Package selection ────────────────────────────── */
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('[data-select-package]');
    if (!a) return;
    var id = a.getAttribute('data-select-package');
    setChoice(id);
    if (window.track) window.track('package_select', { package: id, location: location.pathname });
    if (onHome && window.TCBooking) {
      e.preventDefault();
      document.querySelectorAll('[data-package-choice]').forEach(choiceBox);
      window.TCBooking.open('package_' + id);
    }
  });

  window.TCPackages = { data: DATA, packageCard: packageCard, addonCard: addonCard, compareTable: compareTable, render: renderAll };
})();
