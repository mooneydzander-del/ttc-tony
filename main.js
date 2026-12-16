/* ============================================================
   TC TACOS CATERING — main.js
   Navigation, hero video, reveals, parallax, menu tabs,
   gallery lightbox, sticky mobile bar, tracking hooks.
   No dependencies. Booking lives in booking.js.
   ============================================================ */
(function () {
  'use strict';
  window.TC_MAIN = true;

  /* ── Verified reviews ──────────────────────────────────────
     Only add real reviews you have permission to publish, e.g.
     { quote: '…', name: 'Maria G.', event: 'Wedding, Pasco',
       source: 'Facebook', url: 'https://facebook.com/…' }
     The section stays hidden while this list is empty. */
  var TC_REVIEWS = [];

  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var isDesktop = window.matchMedia('(min-width: 961px)');
  var track = window.track || function () {};

  /* ── Arriving at a section (/#book from another page) ─────
     The page opens on the section itself instead of animating there
     from the top, and stays on it while menus, packages and live
     content change the page height. Any touch, scroll or key press
     hands control back to the visitor. Works for every section link,
     so it stays valid when booking moves to its own page. */
  (function () {
    var html = document.documentElement;
    if (!html.classList.contains('arriving')) return;
    var target = null, timer = null, observer = null;
    try { target = document.getElementById(decodeURIComponent(location.hash.slice(1))); } catch (e) {}
    var inputs = ['wheel', 'touchstart', 'pointerdown', 'keydown'];
    function done() {
      clearTimeout(timer);
      if (observer) observer.disconnect();
      inputs.forEach(function (n) { window.removeEventListener(n, done); });
      document.removeEventListener('tc:content', settle);
      html.classList.remove('arriving');
    }
    function settle() { align(); clearTimeout(timer); timer = setTimeout(done, 1500); }
    function align() { if (hold) target.scrollIntoView({ block: 'start' }); }
    // Reload and back/forward return to where the visitor was: the browser does that
    var nav = performance.getEntriesByType ? performance.getEntriesByType('navigation')[0] : null;
    var hold = !!target && target.matches('section[id]:not(.menu-group)') && (!nav || nav.type === 'navigate');
    inputs.forEach(function (n) { window.addEventListener(n, done, { passive: true }); });
    align();
    if (hold && 'ResizeObserver' in window) { observer = new ResizeObserver(align); observer.observe(document.body); }
    document.addEventListener('tc:content', settle);
    if (document.readyState === 'complete') settle(); else window.addEventListener('load', settle, { once: true });
    timer = setTimeout(done, 12000);
  })();

  /* ── Header: solid after scrolling ────────────────────── */
  var header = document.querySelector('.site-header');
  function onScrollHeader() { header.classList.toggle('is-scrolled', window.scrollY > 24); }
  window.addEventListener('scroll', onScrollHeader, { passive: true });
  onScrollHeader();

  /* ── Mobile navigation ────────────────────────────────── */
  var toggle = document.querySelector('.nav-toggle');
  var panel = document.getElementById('navPanel');
  function setMenu(open) {
    panel.classList.toggle('is-open', open);
    header.classList.toggle('menu-open', open);
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    document.documentElement.style.overflow = open ? 'hidden' : '';
    if (open) { var first = panel.querySelector('a'); if (first) first.focus(); }
  }
  if (toggle && panel) {
    toggle.addEventListener('click', function () { setMenu(toggle.getAttribute('aria-expanded') !== 'true'); });
    panel.querySelectorAll('a').forEach(function (a) { a.addEventListener('click', function () { setMenu(false); }); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && panel.classList.contains('is-open')) { setMenu(false); toggle.focus(); }
    });
    isDesktop.addEventListener('change', function (m) { if (m.matches) setMenu(false); });
  }
  // Booking CTAs inside the open menu also need to close it
  document.querySelectorAll('[data-book]').forEach(function (b) {
    b.addEventListener('click', function () { if (panel && panel.classList.contains('is-open')) setMenu(false); });
  });

  /* ── Active section in nav ────────────────────────────── */
  var navLinks = document.querySelectorAll('.nav-links a[href^="#"]');
  if ('IntersectionObserver' in window && navLinks.length) {
    var linkFor = {};
    navLinks.forEach(function (a) { linkFor[a.getAttribute('href').slice(1)] = a; });
    // Watch every homepage section: sections without a nav link (packages,
    // how it works, booking…) clear the highlight instead of leaving a stale one.
    var navIO = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        var a = linkFor[en.target.id] || null;
        navLinks.forEach(function (l) { l.classList.toggle('is-active', l === a); if (l === a) l.setAttribute('aria-current', 'true'); else l.removeAttribute('aria-current'); });
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    document.querySelectorAll('main > section').forEach(function (s) { navIO.observe(s); });
  }

  /* ── Hero video: load after the page is interactive, only on
        connections that can afford it. The poster image is the LCP. */
  var video = document.querySelector('.hero-video');
  function startVideo() {
    if (!video || reduceMotion) return;
    var c = navigator.connection || {};
    if (c.saveData || /(^|-)2g|3g/.test(c.effectiveType || '')) return;
    var src = window.matchMedia('(max-width: 768px)').matches ? video.dataset.srcMobile : video.dataset.srcDesktop;
    video.src = src;
    video.addEventListener('playing', function () { video.classList.add('is-playing'); }, { once: true });
    var p = video.play(); if (p && p.catch) p.catch(function () {});
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (en) {
        if (en[0].isIntersecting) { var q = video.play(); if (q && q.catch) q.catch(function () {}); }
        else video.pause();
      }).observe(video);
    }
  }
  document.addEventListener('visibilitychange', function () {
    if (!video || !video.src) return;
    if (document.hidden) video.pause();
    else if (video.getBoundingClientRect().bottom > 0) { var q = video.play(); if (q && q.catch) q.catch(function () {}); }
  });
  if (document.readyState === 'complete') setTimeout(startVideo, 400);
  else window.addEventListener('load', function () { setTimeout(startVideo, 400); });

  /* ── Cinematic reveal hooks ───────────────────────────────
     Classes are added here (not in the HTML) so the page reads
     normally if this script never runs. */
  document.querySelectorAll('.section-title, .packages-title').forEach(function (el) {
    if (!el.closest('.hero')) el.classList.add('title-reveal');
  });
  document.querySelectorAll('main .eyebrow').forEach(function (el) {
    if (!el.closest('.hero')) el.classList.add('reveal-eyebrow');
  });
  document.querySelectorAll('.gallery-grid > li').forEach(function (li) { li.classList.add('reveal-tile'); });
  var stepsList = document.querySelector('.steps-list');
  if (stepsList) stepsList.classList.add('reveal-line');
  // Gallery captions shown on hover (the lightbox shows them too)
  document.querySelectorAll('.g-item[data-caption]').forEach(function (btn) {
    var cap = document.createElement('span');
    cap.className = 'g-cap'; cap.setAttribute('aria-hidden', 'true');
    cap.textContent = btn.getAttribute('data-caption');
    btn.appendChild(cap);
  });
  document.addEventListener('tc:lang', function () {      // captions are translated by lang.js (data-i18n-caption)
    document.querySelectorAll('.g-item[data-caption] .g-cap').forEach(function (cap) {
      cap.textContent = cap.parentNode.getAttribute('data-caption');
    });
  });

  /* ── Scroll reveals ───────────────────────────────────── */
  var revealEls = document.querySelectorAll('.reveal, .reveal-mask, .title-reveal, .reveal-eyebrow, .reveal-tile, .reveal-line');
  if ('IntersectionObserver' in window && !reduceMotion) {
    // Clip-path reveals start fully clipped, and Chromium reports a clipped
    // target as never intersecting. Those are observed through their (unclipped)
    // parent instead, so headings and photos can't stay hidden.
    var proxyFor = new Map();
    var revIO = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        if (!proxyFor.has(en.target) || Array.prototype.indexOf.call(revealEls, en.target) > -1) en.target.classList.add('is-in');
        (proxyFor.get(en.target) || []).forEach(function (el) { el.classList.add('is-in'); });
        revIO.unobserve(en.target);
      });
    }, { rootMargin: '0px 0px -10% 0px', threshold: 0 });
    revealEls.forEach(function (el) {
      var clipped = getComputedStyle(el).clipPath !== 'none' && el.parentElement;
      var target = clipped ? el.parentElement : el;
      if (clipped) { if (!proxyFor.has(target)) proxyFor.set(target, []); proxyFor.get(target).push(el); }
      revIO.observe(target);
    });
  } else {
    revealEls.forEach(function (el) { el.classList.add('is-in'); });
  }

  /* ── Gentle parallax on two editorial images (desktop only) ─ */
  var parallaxEls = Array.prototype.slice.call(document.querySelectorAll('[data-parallax]'));
  var ticking = false;
  function parallax() {
    ticking = false;
    if (!isDesktop.matches) { parallaxEls.forEach(function (el) { el.style.transform = ''; }); return; }
    var vh = window.innerHeight;
    parallaxEls.forEach(function (el) {
      var r = el.parentElement.getBoundingClientRect();
      if (r.bottom < 0 || r.top > vh) return;
      var progress = (r.top + r.height / 2 - vh / 2) / (vh / 2 + r.height / 2); // -1 … 1
      el.style.transform = 'translate3d(0,' + (progress * -4).toFixed(2) + '%,0)';
    });
  }
  if (!reduceMotion && parallaxEls.length) {
    window.addEventListener('scroll', function () { if (!ticking) { ticking = true; requestAnimationFrame(parallax); } }, { passive: true });
    parallax();
  }

  /* ── Hero "camera move" + reading progress ────────────────
     As the hero scrolls away, its text drifts and fades while the
     footage pushes in slightly. One rAF per scroll, reads before writes. */
  var heroEl = document.querySelector('.hero');
  var heroInner = document.querySelector('.hero-inner');
  var heroMedia = document.querySelector('.hero-media');
  var progressBar = document.querySelector('.scroll-progress');
  var frameQueued = false;
  function cinematicFrame() {
    frameQueued = false;
    var y = window.scrollY;
    var max = document.documentElement.scrollHeight - window.innerHeight;
    var heroH = heroEl ? heroEl.offsetHeight : 0;
    if (progressBar) progressBar.style.transform = 'scaleX(' + (max > 0 ? Math.min(1, y / max) : 0).toFixed(4) + ')';
    if (reduceMotion || !heroEl || !heroInner || !heroMedia) return;
    var p = Math.min(1, Math.max(0, y / heroH));
    // gentle: text holds for the first 15% of the scroll, then eases out
    heroInner.style.transform = p ? 'translate3d(0,' + (p * 70).toFixed(1) + 'px,0)' : '';
    heroInner.style.opacity = p ? Math.max(0, 1 - Math.max(0, p - 0.15) * 1.1).toFixed(3) : '';
    heroMedia.style.transform = p ? 'scale(' + (1 + p * 0.06).toFixed(4) + ')' : '';
  }
  window.addEventListener('scroll', function () {
    if (!frameQueued) { frameQueued = true; requestAnimationFrame(cinematicFrame); }
  }, { passive: true });
  window.addEventListener('resize', cinematicFrame);
  cinematicFrame();

  /* ── Dish reel: only animate while it's on screen (saves battery) ── */
  var reel = document.querySelector('.menu-reel');
  if (reel && 'IntersectionObserver' in window) {
    new IntersectionObserver(function (en) {
      reel.classList.toggle('is-paused', !en[0].isIntersecting);
    }, { rootMargin: '100px 0px' }).observe(reel);
  }

  /* ── Menu tabs (WAI-ARIA tabs pattern) ────────────────── */
  /* Delegated: the tabs are rebuilt when the published menu changes */
  function allTabs() { return Array.prototype.slice.call(document.querySelectorAll('.menu-tabs [role="tab"]')); }
  function selectTab(tab, focus) {
    var tabs = allTabs();
    tabs.forEach(function (t) {
      var on = t === tab;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
      document.getElementById(t.getAttribute('aria-controls')).hidden = !on;
    });
    if (focus) tab.focus();
    if (tab.scrollIntoView && !isDesktop.matches) tab.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    track('menu_category_view', { category: tab.id.replace('tab-', '') });
  }
  document.querySelectorAll('[data-menu-tabs]').forEach(function (rootEl) {
    function tabOf(e) { return e.target.closest('[role="tab"]'); }
    rootEl.addEventListener('click', function (e) { if (tabOf(e)) selectTab(tabOf(e), false); });
    rootEl.addEventListener('keydown', function (e) {
      if (!tabOf(e)) return;
      var tabs = allTabs(), i = tabs.indexOf(tabOf(e)), next = null;
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = tabs[(i + 1) % tabs.length];
      if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = tabs[(i - 1 + tabs.length) % tabs.length];
      if (e.key === 'Home') next = tabs[0];
      if (e.key === 'End') next = tabs[tabs.length - 1];
      if (next) { e.preventDefault(); selectTab(next, true); }
    });
  });

  /* ── Gallery lightbox ─────────────────────────────────── */
  var items = Array.prototype.slice.call(document.querySelectorAll('.g-item'));
  var lb = document.querySelector('.lightbox');
  if (lb && items.length) {
    var lbImg = lb.querySelector('img'), lbCap = lb.querySelector('figcaption');
    var current = 0, opener = null;
    function show(i) {
      current = (i + items.length) % items.length;
      var it = items[current];
      lbImg.src = it.dataset.full;
      lbImg.alt = it.querySelector('img').alt;
      lbCap.textContent = it.dataset.caption || '';
      // warm the neighbour for smooth next/prev
      var n = new Image(); n.src = items[(current + 1) % items.length].dataset.full;
    }
    items.forEach(function (it, i) {
      it.addEventListener('click', function () {
        if (typeof lb.showModal !== 'function') { window.open(it.dataset.full, '_blank', 'noopener'); return; }
        opener = it; show(i); lb.showModal();
        track('gallery_open', { index: i });
      });
    });
    lb.querySelector('.lb-prev').addEventListener('click', function () { show(current - 1); });
    lb.querySelector('.lb-next').addEventListener('click', function () { show(current + 1); });
    lb.querySelector('.lb-close').addEventListener('click', function () { lb.close(); });
    lb.addEventListener('click', function (e) { if (e.target === lb) lb.close(); });
    lb.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowRight') show(current + 1);
      if (e.key === 'ArrowLeft') show(current - 1);
    });
    lb.addEventListener('close', function () { if (opener) opener.focus(); });
    // swipe on touch
    var x0 = null;
    lb.addEventListener('touchstart', function (e) { x0 = e.touches[0].clientX; }, { passive: true });
    lb.addEventListener('touchend', function (e) {
      if (x0 === null) return;
      var dx = e.changedTouches[0].clientX - x0; x0 = null;
      if (Math.abs(dx) > 50) show(current + (dx < 0 ? 1 : -1));
    }, { passive: true });
  }

  /* ── Sticky mobile bar: after the hero, hidden at booking ─ */
  var bar = document.getElementById('mobileBar');
  var hero = document.querySelector('.hero');
  var book = document.getElementById('book');
  // Pages without a hero (e.g. /menu): show the bar once the visitor starts scrolling
  if (bar && !hero) {
    var onBarScroll = function () { bar.classList.toggle('is-visible', window.scrollY > 240); };
    window.addEventListener('scroll', onBarScroll, { passive: true });
    onBarScroll();
  }
  if (bar && hero && book && 'IntersectionObserver' in window) {
    var pastHero = false, atBook = false;
    function updateBar() { bar.classList.toggle('is-visible', pastHero && !atBook); }
    new IntersectionObserver(function (en) { pastHero = !en[0].isIntersecting; updateBar(); }, { rootMargin: '-60% 0px 0px 0px' }).observe(hero);
    new IntersectionObserver(function (en) { atBook = en[0].isIntersecting; updateBar(); }, { threshold: 0.05 }).observe(book);
  }

  /* ── Click tracking (calls, texts, emails) ────────────── */
  /* Delegated, so cards and questions rendered later are counted too */
  document.addEventListener('click', function (e) {
    var el = e.target.closest && e.target.closest('[data-track]');
    if (el) track(el.dataset.track, { location: el.dataset.trackLocation || 'unknown' });
  });
  document.addEventListener('toggle', function (e) {
    var d = e.target;
    if (!d.open || !d.matches || !d.matches('.faq-list details')) return;
    track('faq_open', { question: Array.prototype.indexOf.call(document.querySelectorAll('.faq-list details'), d) + 1 });
  }, true);

  /* ── Verified reviews ─────────────────────────────────── */
  if (TC_REVIEWS.length) {
    var sec = document.getElementById('reviews');
    var list = sec.querySelector('.reviews-list');
    TC_REVIEWS.forEach(function (r) {
      var fig = document.createElement('figure'); fig.className = 'review';
      var q = document.createElement('p'); q.textContent = '“' + r.quote + '”';
      var f = document.createElement('footer');
      f.textContent = r.name + (r.event ? ' · ' + r.event : '');
      if (r.url) {
        var a = document.createElement('a'); a.href = r.url; a.target = '_blank'; a.rel = 'noopener';
        a.textContent = ' · ' + (r.source || 'Source'); f.appendChild(a);
      }
      fig.appendChild(q); fig.appendChild(f); list.appendChild(fig);
    });
    sec.hidden = false;
  }

  /* ── Footer year ──────────────────────────────────────── */
  document.querySelectorAll('[data-year]').forEach(function (el) { el.textContent = new Date().getFullYear(); });
})();
