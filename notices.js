/* ============================================================
   TC TACOS — NOTICES   notices.js
   ------------------------------------------------------------
   Everything on the page that follows the published business
   record (window.TC_BUSINESS) and announcements (TCContent):
     • announcement strip under the navigation, on every page
     • [data-booking-notice]  booking status above the calendar
     • [data-hours]           business hours (hidden until confirmed)
     • <data value="…">       deposit, lowest price, cities in copy
     • Instagram / Facebook links
   Text is set with textContent; links go through TCContent.safeHref.
   Loads after content.js.
   ============================================================ */
(function () {
  'use strict';
  var C = window.TCContent, B = window.TC_BUSINESS;
  if (!C || !B) return;

  var UI = {
    en: {
      region: 'Announcements', close: 'Hide this announcement', next: 'Next', details: 'Details', ask: 'Ask in our chat',
      type: { closure: 'Closed', vacation: 'Vacation', holiday_hours: 'Holiday hours', promotion: 'Promotion', notice: 'Notice', status: 'Booking update' },
      hours: 'Hours', closed: 'Closed',
      status: {
        approval_required: { title: 'Tony approves every date', body: 'Your date is not confirmed until Tony has reviewed and approved your event.' },
        limited: { title: 'Limited availability right now', body: 'We are taking fewer events than usual. A date is confirmed only after Tony reviews your event, so ask us first if your plans are flexible.' },
        paused: { title: 'New reservations are paused', body: 'We are not taking new reservations at the moment. Our chat can still help with questions about the menu and packages.' },
        closed: { title: 'We are temporarily closed', body: 'We are not taking events at the moment. Our chat can still help with questions about the menu and packages.' }
      },
      resumes: function (d) { return 'We expect to take reservations again on ' + d + '.'; }
    },
    es: {
      region: 'Avisos', close: 'Ocultar este aviso', next: 'Siguiente', details: 'Detalles', ask: 'Pregunta en el chat',
      type: { closure: 'Cerrado', vacation: 'Vacaciones', holiday_hours: 'Horario festivo', promotion: 'Promoción', notice: 'Aviso', status: 'Reservas' },
      hours: 'Horario', closed: 'Cerrado',
      status: {
        approval_required: { title: 'Tony aprueba cada fecha', body: 'Tu fecha no queda confirmada hasta que Tony revise y apruebe tu evento.' },
        limited: { title: 'Disponibilidad limitada por ahora', body: 'Estamos aceptando menos eventos de lo normal. Una fecha se confirma solo después de que Tony revisa tu evento; si tus planes son flexibles, pregúntanos primero.' },
        paused: { title: 'Las reservas nuevas están en pausa', body: 'Por el momento no aceptamos reservas nuevas. Nuestro chat puede ayudarte con preguntas sobre el menú y los paquetes.' },
        closed: { title: 'Estamos cerrados temporalmente', body: 'Por el momento no estamos atendiendo eventos. Nuestro chat puede ayudarte con preguntas sobre el menú y los paquetes.' }
      },
      resumes: function (d) { return 'Esperamos volver a aceptar reservas el ' + d + '.'; }
    }
  };
  function lang() { return document.documentElement.lang === 'es' ? 'es' : 'en'; }
  function ui() { return UI[lang()]; }
  function tx(o) { return o ? (o[lang()] || o.en || '') : ''; }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  /* ── Booking status ───────────────────────────────── */
  function today() {                                          // business calendar date, YYYY-MM-DD
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  }
  function longDate(iso) {
    return new Intl.DateTimeFormat(lang() === 'es' ? 'es-US' : 'en-US', { timeZone: 'UTC', month: 'long', day: 'numeric', year: 'numeric' }).format(new Date(iso + 'T00:00:00Z'));
  }
  function status() {
    var s = B.status, copy = s && ui().status[s.state];
    if (!copy) return null;                                   // accepting, or unknown
    var stopped = s.state === 'paused' || s.state === 'closed';
    return { state: s.state, stopped: stopped, title: copy.title, body: s.message ? tx(s.message) : copy.body,
             resumes: stopped && s.resumesOn && s.resumesOn > today() ? ui().resumes(longDate(s.resumesOn)) : '' };
  }
  function renderStatus() {
    var s = status(), book = document.getElementById('book');
    if (book) book.setAttribute('data-booking-status', s ? (s.stopped ? 'stopped' : 'open-with-note') : 'open');
    document.querySelectorAll('[data-booking-notice]').forEach(function (box) {
      box.innerHTML = '';
      box.hidden = !s;
      if (!s) return;
      box.appendChild(el('h3', 'book-notice-title', s.title));
      box.appendChild(el('p', 'book-notice-body', s.body));
      if (s.resumes) box.appendChild(el('p', 'book-notice-body', s.resumes));
      if (s.stopped) {
        var a = el('a', 'btn btn-primary', ui().ask);
        a.href = '#chat';
        a.setAttribute('data-contact', 'chat');
        a.setAttribute('data-track-location', 'booking_' + s.state);
        box.appendChild(a);
      }
    });
  }

  /* ── Announcement strip ───────────────────────────── */
  var header = document.querySelector('.site-header'), bar = null, at = 0, shownKey = '';
  var ORDER = ['status', 'closure', 'vacation', 'holiday_hours', 'notice', 'promotion'];
  var HIDDEN = 'tc-hidden-notices';
  function hidden() { try { return JSON.parse(sessionStorage.getItem(HIDDEN) || '[]'); } catch (e) { return []; } }
  function hide(key) { try { sessionStorage.setItem(HIDDEN, JSON.stringify(hidden().concat(key).slice(-30))); } catch (e) {} }
  function inWindow(a, now) {
    return (!a.startsAt || Date.parse(a.startsAt) <= now) && (!a.endsAt || Date.parse(a.endsAt) > now);
  }
  function active() {
    var now = Date.now(), s = status();
    var list = C.announcements.filter(function (a) { return inWindow(a, now); }).map(function (a) {
      var href = a.cta && C.safeHref(a.cta.href);
      return { key: a.id + ':' + a.title.en + a.message.en, type: UI.en.type[a.type] ? a.type : 'notice', title: tx(a.title), message: tx(a.message),
               cta: href ? { label: tx(a.cta.label), href: href } : null };
    });
    if (s && s.stopped) list.push({ key: 'status:' + s.state, type: 'status', title: s.title, message: s.resumes,
      cta: { label: ui().details, href: document.getElementById('book') ? '#book' : '/#book' } });      // the full wording is in the booking section
    var off = hidden();
    return list.filter(function (a) { return off.indexOf(a.key) < 0; })
      .sort(function (a, b) { return ORDER.indexOf(a.type) - ORDER.indexOf(b.type); });
  }
  function measure() {
    document.documentElement.style.setProperty('--notice-h', bar ? bar.offsetHeight + 'px' : '0px');
  }
  function renderBar() {
    if (!header) return;
    var list = active();
    if (at >= list.length) at = 0;
    var key = JSON.stringify([lang(), at, list]);
    if (key === shownKey) return;                             // nothing new: leave focus and layout alone
    shownKey = key;
    var refocus = bar && bar.contains(document.activeElement) ? document.activeElement.className : '';
    if (bar) { bar.remove(); bar = null; }
    document.documentElement.classList.toggle('has-notice', list.length > 0);
    if (list.length) {
      var a = list[at];
      bar = el('div', 'notice-bar');
      bar.setAttribute('role', 'region');
      bar.setAttribute('aria-label', ui().region);
      bar.setAttribute('data-type', a.type);
      var inner = el('div', 'notice-inner');
      var p = el('p', 'notice-text');
      p.appendChild(el('span', 'notice-label', ui().type[a.type]));
      p.appendChild(el('strong', null, a.title));
      p.appendChild(document.createTextNode(' '));
      p.appendChild(el('span', 'notice-message', a.message));
      if (a.cta) {
        p.appendChild(document.createTextNode(' '));
        var link = el('a', 'notice-cta', a.cta.label);
        link.href = a.cta.href;
        if (a.cta.href.indexOf('https://') === 0) { link.target = '_blank'; link.rel = 'noopener'; }
        if (a.cta.href === '#chat') link.setAttribute('data-contact', 'chat');
        link.setAttribute('data-track', 'announcement_click');
        link.setAttribute('data-track-location', a.type);
        p.appendChild(link);
      }
      inner.appendChild(p);
      if (list.length > 1) {
        var next = el('button', 'notice-next', ui().next + ' ' + (at + 1) + '/' + list.length);
        next.type = 'button';
        next.addEventListener('click', function () { at = (at + 1) % list.length; renderBar(); });
        inner.appendChild(next);
      }
      var x = el('button', 'notice-close');
      x.type = 'button';
      x.setAttribute('aria-label', ui().close);
      x.innerHTML = '<span aria-hidden="true">×</span>';
      x.addEventListener('click', function () { hide(a.key); renderBar(); });
      inner.appendChild(x);
      bar.appendChild(inner);
      header.appendChild(bar);
      if (refocus) { var f = bar.querySelector('.' + refocus) || x; f.focus({ preventScroll: true }); }
    }
    measure();
  }

  /* ── Hours ────────────────────────────────────────── */
  function dayName(d) {                                       // 2023-01-01 was a Sunday
    return new Intl.DateTimeFormat(lang() === 'es' ? 'es-US' : 'en-US', { weekday: 'short', timeZone: 'UTC' }).format(new Date(Date.UTC(2023, 0, 1 + d)));
  }
  function clock(hm) {
    var p = hm.split(':').map(Number), h = p[0] % 12 || 12;
    return h + (p[1] ? ':' + String(p[1]).padStart(2, '0') : '') + (p[0] % 24 < 12 ? ' AM' : ' PM');
  }
  function renderHours() {
    var rows = [];
    if (B.hours) {
      [1, 2, 3, 4, 5, 6, 0].forEach(function (d) {            // Monday first
        var text = B.hours.filter(function (h) { return h.day === d; }).map(function (h) { return clock(h.opens) + ' – ' + clock(h.closes); }).join(', ') || ui().closed;
        var prev = rows[rows.length - 1];
        if (prev && prev.text === text) prev.to = d; else rows.push({ from: d, to: d, text: text });
      });
    }
    document.querySelectorAll('[data-hours]').forEach(function (box) {
      box.innerHTML = '';
      box.hidden = !rows.length;
      var item = box.closest('[data-hours-item]');
      if (item) item.hidden = !rows.length;
      if (!rows.length) return;
      box.appendChild(el('h3', 'hours-title', ui().hours));
      var dl = el('dl', 'hours-list');
      rows.forEach(function (r) {
        var row = el('div');
        row.appendChild(el('dt', null, dayName(r.from) + (r.to !== r.from ? ' – ' + dayName(r.to) : '')));
        row.appendChild(el('dd', null, r.text));
        dl.appendChild(row);
      });
      box.appendChild(dl);
    });
  }

  /* ── Values inside page copy ──────────────────────── */
  var KEYS = ['deposit', 'from', 'places', 'places-dot', 'places-count'];
  var written = { en: null, es: null };
  function snapshot(l) { return KEYS.map(function (k) { return C.value(k, l); }); }
  var base = { en: ['$200', '$1,000', 'Kennewick, Pasco and Richland', 'Kennewick · Pasco · Richland', '3'],
               es: ['$200', '$1,000', 'Kennewick, Pasco y Richland', 'Kennewick · Pasco · Richland', '3'] };
  function renderValues() {
    var l = lang(), now = snapshot(l);
    // The copy in the page already says this: leave it untouched
    if (!written[l] && !written[l === 'en' ? 'es' : 'en'] && now.join('|') === base[l].join('|')) return;
    written[l] = now;
    document.querySelectorAll('data[value]').forEach(function (d) {
      var i = KEYS.indexOf(d.getAttribute('value'));
      if (i >= 0 && now[i] && d.textContent !== now[i]) d.textContent = now[i];
    });
  }
  function renderSocial() {
    [['instagram', 'a[href*="instagram.com/"]'], ['facebook', 'a[href*="facebook.com/"]']].forEach(function (s) {
      var url = C.safeHref(B[s[0]]);
      document.querySelectorAll(s[1]).forEach(function (a) {
        if (url && a.href !== url) a.href = url;
        (a.closest('li') || a).hidden = !url;
      });
    });
  }

  function renderAll() { renderStatus(); renderBar(); renderHours(); renderValues(); renderSocial(); }
  renderAll();
  document.addEventListener('tc:lang', renderAll);
  document.addEventListener('tc:content', function (e) {
    var c = e.detail.changed;
    if (c.business || c.announcements || c.packages) renderAll();
  });
  window.addEventListener('resize', measure);
  // Expired announcements leave an open page on time
  setInterval(renderBar, 15e3);
})();
