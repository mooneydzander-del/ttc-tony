/* ============================================================
   TC TACOS — MENU RENDERER   menu-render.js
   ------------------------------------------------------------
   Renders every menu view from window.TC_MENU (data/menu.js):
     [data-menu-reel]   homepage auto-scrolling dish reel
     [data-menu-tabs]   homepage tabbed menu preview
     [data-menu-page]   the full /menu page (filters + food cards)
   Text nodes carry data-menu="<kind>:<id>:<field>" so a language
   switch updates them in place (event listeners stay intact).
   When the database brings different content (`tc:content`), the
   views are rebuilt from window.TC_MENU.
   Must load after data/menu.js + content.js and before main.js.
   ============================================================ */
(function () {
  'use strict';
  var MENU = window.TC_MENU;
  if (!MENU) return;

  var UI = {
    en: { all: 'All', empty: 'The menu is being updated. Ask us in the chat what we can cook for your event.', available: 'Available for catering', request: 'Request for your event', ingredients: 'Main ingredients:', filterLabel: 'Filter the menu by category', dishes: function (n) { return n + (n === 1 ? ' dish' : ' dishes'); } },
    es: { all: 'Todo', empty: 'Estamos actualizando el menú. Pregúntanos en el chat qué podemos cocinar para tu evento.', available: 'Disponible para catering', request: 'Pídelo para tu evento', ingredients: 'Ingredientes principales:', filterLabel: 'Filtrar el menú por categoría', dishes: function (n) { return n + (n === 1 ? ' platillo' : ' platillos'); } }
  };
  function lang() { return document.documentElement.lang === 'es' ? 'es' : 'en'; }
  function tx(obj) { return obj ? (obj[lang()] || obj.en) : ''; }
  function ui(key) { return UI[lang()][key]; }
  var catById = {}, cats = [];                                // categories that have something to show
  function index() {
    catById = {};
    MENU.categories.forEach(function (c) { catById[c.id] = c; });
    cats = MENU.categories.filter(function (c) { return itemsIn(c.id).length; });
  }
  index();
  function itemsIn(catId) { return MENU.items.filter(function (i) { return i.category === catId; }); }

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function bind(node, kind, id, field) { node.setAttribute('data-menu', kind + ':' + id + ':' + field); return node; }
  function picture(item, sizes, eager) {
    if (!item.image) return document.createDocumentFragment();   // no photo yet
    var img = document.createElement('img');
    img.src = item.image.base + '-360.webp';
    img.srcset = item.image.base + '-360.webp 360w, ' + item.image.base + '.webp 720w';
    img.sizes = sizes;
    img.width = 720; img.height = 720;
    img.loading = eager ? 'eager' : 'lazy';
    img.decoding = 'async';
    img.alt = tx(item.image.alt);
    bind(img, 'item', item.id, 'alt');
    return img;
  }

  /* ── Reusable food card ─────────────────────────────── */
  /**
   * @param {object} item   MenuItem
   * @param {{ bookHref?: string, headingLevel?: number }} [opts]
   */
  function foodCard(item, opts) {
    opts = opts || {};
    var card = el('article', 'food-card');
    card.id = 'dish-' + item.id;
    card.setAttribute('data-category', item.category);

    if (item.image) {
      var fig = el('figure', 'food-card-media');
      fig.appendChild(picture(item, '(min-width: 1100px) 340px, (min-width: 640px) 45vw, 92vw'));
      card.appendChild(fig);
    }

    var body = el('div', 'food-card-body');
    body.appendChild(bind(el('p', 'food-card-cat', tx(catById[item.category].name)), 'cat', item.category, 'name'));
    body.appendChild(bind(el('h' + (opts.headingLevel || 3), 'food-card-name', tx(item.name)), 'item', item.id, 'name'));
    body.appendChild(bind(el('p', 'food-card-desc', tx(item.description)), 'item', item.id, 'description'));

    if (item.ingredients) {
      var ing = el('p', 'food-card-ing');
      ing.appendChild(bind(el('span', 'food-card-ing-label', ui('ingredients')), 'ui', '-', 'ingredients'));
      ing.appendChild(document.createTextNode(' '));
      ing.appendChild(bind(el('span', null, tx(item.ingredients)), 'item', item.id, 'ingredients'));
      body.appendChild(ing);
    }
    if (item.dietary && item.dietary.length) {          // only verified labels ever reach here
      var tags = el('ul', 'food-card-tags');
      item.dietary.forEach(function (d) { tags.appendChild(el('li', null, d)); });
      body.appendChild(tags);
    }

    var foot = el('div', 'food-card-foot');
    if (item.cateringEligible) {
      var ok = el('p', 'food-card-ok');
      ok.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
      ok.appendChild(bind(el('span', null, ui('available')), 'ui', '-', 'available'));
      foot.appendChild(ok);
    }
    if (opts.bookHref) {
      var a = el('a', 'food-card-cta');
      a.href = opts.bookHref;
      a.setAttribute('data-track', 'menu_item_request');
      a.setAttribute('data-track-location', item.id);
      a.appendChild(bind(el('span', null, ui('request')), 'ui', '-', 'request'));
      a.insertAdjacentHTML('beforeend', ' <span aria-hidden="true">→</span>');
      foot.appendChild(a);
    }
    body.appendChild(foot);
    card.appendChild(body);
    return card;
  }
  window.TCMenu = { data: MENU, foodCard: foodCard };

  /* ── Homepage: dish reel ────────────────────────────── */
  var reel = document.querySelector('[data-menu-reel]');
  function renderReel() {
    if (!reel) return;
    reel.innerHTML = '';
    [false, true].forEach(function (copy) {                   // doubled for a seamless loop
      MENU.items.filter(function (i) { return i.image; }).forEach(function (item) {
        var li = el('li', 'reel-item');
        if (copy) li.setAttribute('aria-hidden', 'true');
        var fig = el('figure');
        var frame = el('div', 'reel-frame');
        var img = picture(item, '(max-width: 640px) 58vw, 300px', true);
        img.alt = '';                                          // caption names the dish
        img.removeAttribute('data-menu');
        frame.appendChild(img);
        fig.appendChild(frame);
        fig.appendChild(bind(el('figcaption', null, tx(item.name)), 'item', item.id, 'name'));
        li.appendChild(fig);
        reel.appendChild(li);
      });
    });
  }

  /* ── Homepage: tabbed preview (markup matches main.js tabs) ── */
  var tabsRoot = document.querySelector('[data-menu-tabs]');
  function renderTabs() {
    if (!tabsRoot) return;
    tabsRoot.innerHTML = '';
    if (!cats.length) { tabsRoot.appendChild(bind(el('p', 'menu-empty', ui('empty')), 'ui', '-', 'empty')); return; }
    var tablist = el('div', 'menu-tabs');
    tablist.setAttribute('role', 'tablist');
    bind(tablist, 'ui', '-', 'filterLabel').setAttribute('aria-label', ui('filterLabel'));
    var panels = el('div', 'menu-panels');
    cats.forEach(function (c, i) {
      var tab = bind(el('button', null, tx(c.name)), 'cat', c.id, 'name');
      tab.type = 'button';
      tab.setAttribute('role', 'tab');
      tab.id = 'tab-' + c.id;
      tab.setAttribute('aria-controls', 'panel-' + c.id);
      tab.setAttribute('aria-selected', i === 0 ? 'true' : 'false');
      tab.tabIndex = i === 0 ? 0 : -1;
      tablist.appendChild(tab);

      var panel = el('div', 'menu-panel');
      panel.setAttribute('role', 'tabpanel');
      panel.id = 'panel-' + c.id;
      panel.setAttribute('aria-labelledby', tab.id);
      panel.tabIndex = 0;
      if (i !== 0) panel.hidden = true;
      itemsIn(c.id).forEach(function (item) {
        var d = el('article', 'dish');
        d.appendChild(picture(item, '(max-width: 860px) 112px, 260px'));
        var txt = el('div');
        txt.appendChild(bind(el('h3', null, tx(item.name)), 'item', item.id, 'name'));
        txt.appendChild(bind(el('p', null, tx(item.description)), 'item', item.id, 'description'));
        d.appendChild(txt);
        panel.appendChild(d);
      });
      panels.appendChild(panel);
    });
    tabsRoot.appendChild(tablist);
    tabsRoot.appendChild(panels);
  }

  /* ── /menu page: filters + grouped food cards ───────── */
  var page = document.querySelector('[data-menu-page]');
  var current = 'all', lastShown = MENU.items.length, bar, groupsWrap, status;
  function renderPage() {
    if (!page) return;
    page.innerHTML = '';
    if (!cats.length) { bar = null; page.appendChild(bind(el('p', 'menu-empty', ui('empty')), 'ui', '-', 'empty')); return; }
    var bookHref = page.getAttribute('data-book-href') || '/#book';
    bar = el('div', 'menu-filter');
    bar.setAttribute('role', 'group');
    bind(bar, 'ui', '-', 'filterLabel').setAttribute('aria-label', ui('filterLabel'));
    var filters = [{ id: 'all', name: null }].concat(cats);
    filters.forEach(function (f) {
      var b = el('button', 'menu-chip');
      b.type = 'button';
      b.setAttribute('data-filter', f.id);
      b.setAttribute('aria-pressed', f.id === 'all' ? 'true' : 'false');
      var label = f.id === 'all' ? bind(el('span', null, ui('all')), 'ui', '-', 'all') : bind(el('span', null, tx(f.name)), 'cat', f.id, 'name');
      b.appendChild(label);
      var count = el('span', 'menu-chip-count', String(f.id === 'all' ? MENU.items.length : itemsIn(f.id).length));
      count.setAttribute('aria-hidden', 'true');
      b.appendChild(count);
      bar.appendChild(b);
    });
    page.appendChild(bar);

    groupsWrap = el('div', 'menu-groups');
    status = el('p', 'sr-only');
    status.setAttribute('role', 'status');
    page.appendChild(status);
    cats.forEach(function (c) {
      var g = el('section', 'menu-group');
      g.id = c.id;
      g.setAttribute('aria-labelledby', 'group-title-' + c.id);
      var head = el('header', 'menu-group-head');
      var h = bind(el('h2', 'menu-group-title', tx(c.name)), 'cat', c.id, 'name');
      h.id = 'group-title-' + c.id;
      head.appendChild(h);
      head.appendChild(bind(el('p', 'menu-group-blurb', tx(c.blurb)), 'cat', c.id, 'blurb'));
      g.appendChild(head);
      var grid = el('div', 'food-grid');
      itemsIn(c.id).forEach(function (item) { grid.appendChild(foodCard(item, { bookHref: bookHref, headingLevel: 3 })); });
      g.appendChild(grid);
      groupsWrap.appendChild(g);
    });
    page.appendChild(groupsWrap);
    bar.addEventListener('click', onChip);
  }
  if (page) {
    var applyFilter = function (id, fromHash) {
      if (!bar) return;
      if (id !== 'all' && !cats.some(function (c) { return c.id === id; })) id = 'all';
      current = id;
      bar.querySelectorAll('.menu-chip').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-filter') === id)); });
      var shown = 0;
      groupsWrap.querySelectorAll('.menu-group').forEach(function (g) {
        var on = id === 'all' || g.id === id;
        g.hidden = !on;
        if (on) {
          shown += g.querySelectorAll('.food-card').length;
          g.classList.remove('is-entering'); void g.offsetWidth; g.classList.add('is-entering');
        }
      });
      lastShown = shown;
      status.textContent = ui('dishes')(shown);
      if (!fromHash) {
        var url = id === 'all' ? location.pathname : '#' + id;
        try { history.replaceState(null, '', url); } catch (e) {}
        if (window.track) window.track('menu_filter', { category: id });
      }
    };
    var onChip = function (e) {
      var b = e.target.closest('.menu-chip');
      if (!b) return;
      applyFilter(b.getAttribute('data-filter'));
      var top = page.getBoundingClientRect().top + window.scrollY - (parseInt(getComputedStyle(document.documentElement).getPropertyValue('--nav-h'), 10) || 76) - 8;
      if (window.scrollY > top) window.scrollTo({ top: top, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    };
    renderPage();
    window.addEventListener('hashchange', function () { applyFilter(location.hash.slice(1) || 'all', true); });
    applyFilter(location.hash.slice(1) || 'all', true);
    window.TCMenu.filter = applyFilter;
    document.addEventListener('tc:lang', function () { if (bar) status.textContent = ui('dishes')(lastShown); });
  }
  renderReel();
  renderTabs();

  /* ── Published content changed: rebuild from the new data ── */
  document.addEventListener('tc:content', function (e) {
    if (!e.detail.changed.menu) return;
    index();
    renderReel(); renderTabs(); renderPage();
    if (page) applyFilter(current, true);
  });

  /* ── Language switch: update text in place ───────────── */
  document.addEventListener('tc:lang', function () {
    document.querySelectorAll('[data-menu]').forEach(function (node) {
      var p = node.getAttribute('data-menu').split(':');
      var kind = p[0], id = p[1], field = p[2], val = '';
      if (kind === 'item') {
        var it = MENU.items.filter(function (i) { return i.id === id; })[0];
        if (!it) return;
        val = field === 'alt' ? tx(it.image && it.image.alt) : tx(it[field]);
      } else if (kind === 'cat') {
        val = tx(catById[id] && catById[id][field]);
      } else if (kind === 'ui') {
        val = ui(field);
      }
      if (field === 'alt') node.alt = val;
      else if (field === 'filterLabel') node.setAttribute('aria-label', val);
      else node.textContent = val;
    });
  });
})();
