/* ============================================================
   TC TACOS — BOOKING CALENDAR   calendar.js
   ------------------------------------------------------------
   Our own calendar of open dates. The database decides every
   date (closures, days off, trucks, capacity, booking window)
   through GET /api/availability; nothing is guessed here.

     TCCalendar(element, { value, onPick(date, day) })
       → { set(date), month(date), refresh() }
     [data-calendar]  mounts by itself; picking a date opens
                      /book with that date filled in

   When the dates can't be loaded, the calendar says so and
   offers the chat. It never shows a date as open by mistake.
   ============================================================ */
(function () {
  'use strict';
  var UI = {
    en: {
      prev: 'Previous month', next: 'Next month', loading: 'Loading open dates…', pick: 'Choose this date',
      state: { open: 'open', limited: 'one truck left', full: 'fully booked', closed: 'not available', too_soon: 'too soon to book online', too_far: 'not open for booking yet', past: 'past' },
      legend: [['open', 'Open'], ['limited', 'One truck left'], ['full', 'Fully booked'], ['closed', 'Not available']],
      errTitle: 'The calendar didn\'t load', errBody: 'Check your connection and try again, or ask about your date in our chat.', retry: 'Try again', chat: 'Chat with us',
      offTitle: 'Online booking opens soon', offBody: 'Tell us your date in our chat and we will help you from there.',
      notice: function (n) { return 'Online booking needs at least ' + n + ' days’ notice.'; }, chosen: 'Your date'
    },
    es: {
      prev: 'Mes anterior', next: 'Mes siguiente', loading: 'Cargando fechas disponibles…', pick: 'Elegir esta fecha',
      state: { open: 'disponible', limited: 'queda un tráiler', full: 'llena', closed: 'no disponible', too_soon: 'muy pronto para reservar en línea', too_far: 'todavía no abierta', past: 'pasada' },
      legend: [['open', 'Disponible'], ['limited', 'Queda un tráiler'], ['full', 'Llena'], ['closed', 'No disponible']],
      errTitle: 'El calendario no cargó', errBody: 'Revisa tu conexión e intenta de nuevo, o pregunta por tu fecha en el chat.', retry: 'Intentar de nuevo', chat: 'Chatea con nosotros',
      offTitle: 'Las reservas en línea abren pronto', offBody: 'Dinos tu fecha en el chat y te ayudamos desde ahí.',
      notice: function (n) { return 'Para reservar en línea se necesitan al menos ' + n + ' días de anticipación.'; }, chosen: 'Tu fecha'
    }
  };
  function lang() { return document.documentElement.lang === 'es' ? 'es' : 'en'; }
  function ui() { return UI[lang()]; }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  /* Dates are plain YYYY-MM-DD strings, always the business's calendar day */
  function utc(iso) { return new Date(iso + 'T00:00:00Z'); }
  function iso(d) { return d.toISOString().slice(0, 10); }
  function add(date, n) { var d = utc(date); d.setUTCDate(d.getUTCDate() + n); return iso(d); }
  function monthOf(date) { return date.slice(0, 7) + '-01'; }
  function addMonth(first, n) { var d = utc(first); d.setUTCMonth(d.getUTCMonth() + n); return iso(d); }
  function fmt(date, opts) { return new Intl.DateTimeFormat(lang() === 'es' ? 'es-US' : 'en-US', Object.assign({ timeZone: 'UTC' }, opts)).format(utc(date)); }
  function free(s) { return s === 'open' || s === 'limited'; }
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  function longDate(date) { return cap(fmt(date, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })); }

  function load(first) {
    var ctrl = 'AbortController' in window ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, 12000);
    return fetch('/api/availability?from=' + first + '&to=' + add(addMonth(first, 1), -1), { headers: { accept: 'application/json' }, signal: ctrl ? ctrl.signal : undefined })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (d) {
        if (!d || !Array.isArray(d.days) || !d.days.length) throw new Error('empty');
        return d;
      })
      .finally(function () { clearTimeout(timer); });
  }

  window.TCCalendar = function (root, opts) {
    opts = opts || {};
    var value = opts.value || null, today = null, rules = null, data = {}, state = 'loading', focusDate = null, token = 0;
    var first = value ? monthOf(value) : null;
    root.classList.add('cal');

    function refresh() {
      var mine = ++token;
      state = 'loading'; render();
      var start = first || monthOf(iso(new Date()));
      load(start).then(function (d) {
        if (mine !== token) return;
        today = d.today; rules = d.rules;
        first = start;
        data = {};
        d.days.forEach(function (x) { data[x.date] = x.state; });
        // Nothing left this month: open on the first month that has a date to offer
        if (!value && !refresh.moved && rules.requestsEnabled && first === monthOf(today) && !d.days.some(function (x) { return free(x.state); })) {
          refresh.moved = true; first = addMonth(first, 1); refresh(); return;
        }
        state = rules.requestsEnabled ? 'ready' : 'off';
        render();
        if (opts.onReady) opts.onReady(d);
      }).catch(function () {
        if (mine !== token) return;
        state = 'error'; render();
        if (window.track) window.track('booking_calendar_error', {});
      });
    }
    function move(n) { first = addMonth(first, n); refresh.moved = true; refresh(); }
    function pick(date) {
      value = date; focusDate = date;
      render();
      if (window.track) window.track('booking_date_selected', {});
      if (opts.onPick) opts.onPick(date);
    }

    function message(title, body, retry) {
      var box = el('div', 'cal-message');
      box.setAttribute('role', 'status');
      box.appendChild(el('h3', null, title));
      box.appendChild(el('p', null, body));
      var row = el('p', 'cal-actions');
      if (retry) { var b = el('button', 'btn btn-primary', ui().retry); b.type = 'button'; b.addEventListener('click', refresh); row.appendChild(b); }
      var c = el('a', retry ? 'btn btn-ghost-dark' : 'btn btn-primary', ui().chat);
      c.href = '#chat'; c.setAttribute('data-contact', 'chat'); c.setAttribute('data-track-location', 'booking_calendar');
      row.appendChild(c); box.appendChild(row);
      return box;
    }

    function render() {
      var hadFocus = root.contains(document.activeElement) ? document.activeElement.getAttribute('data-k') : null;
      root.innerHTML = '';
      root.setAttribute('data-state', state);
      if (state === 'error') { root.appendChild(message(ui().errTitle, ui().errBody, true)); return; }
      if (state === 'off') { root.appendChild(message(ui().offTitle, ui().offBody, false)); return; }
      var shown = first || monthOf(iso(new Date()));
      var head = el('div', 'cal-head');
      var prev = el('button', 'cal-nav'); prev.type = 'button'; prev.setAttribute('aria-label', ui().prev); prev.setAttribute('data-k', 'prev');
      prev.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>';
      var next = el('button', 'cal-nav'); next.type = 'button'; next.setAttribute('aria-label', ui().next); next.setAttribute('data-k', 'next');
      next.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7"/></svg>';
      prev.disabled = !today || shown <= monthOf(today) || state !== 'ready';
      next.disabled = state !== 'ready' || (rules && rules.maxAdvanceDays && addMonth(shown, 1) > add(today, rules.maxAdvanceDays));
      prev.addEventListener('click', function () { move(-1); });
      next.addEventListener('click', function () { move(1); });
      var title = el('h3', 'cal-title', cap(fmt(shown, { month: 'long', year: 'numeric' })));
      title.setAttribute('aria-live', 'polite');
      head.appendChild(prev); head.appendChild(title); head.appendChild(next);
      root.appendChild(head);

      var grid = el('div', 'cal-grid');
      grid.setAttribute('role', 'group');
      grid.setAttribute('aria-label', title.textContent);
      for (var w = 0; w < 7; w++) {                                // 2027-08-01 is a Sunday
        var name = el('span', 'cal-dow', fmt(add('2027-08-01', w), { weekday: 'short' }).replace('.', ''));
        name.setAttribute('aria-hidden', 'true');
        grid.appendChild(name);
      }
      var lead = utc(shown).getUTCDay();
      for (var i = 0; i < lead; i++) grid.appendChild(el('span', 'cal-blank'));
      var tab = null;
      for (var d = shown; d.slice(0, 7) === shown.slice(0, 7); d = add(d, 1)) {
        var s = state === 'ready' ? data[d] || 'closed' : 'loading';
        var b = el('button', 'cal-day is-' + s);
        b.type = 'button';
        b.setAttribute('data-k', d);
        b.appendChild(el('span', null, String(Number(d.slice(8)))));
        b.setAttribute('aria-label', longDate(d) + (ui().state[s] ? ', ' + ui().state[s] : ''));
        if (!free(s)) b.setAttribute('aria-disabled', 'true');
        if (d === value) { b.classList.add('is-chosen'); b.setAttribute('aria-pressed', 'true'); }
        if (d === today) b.classList.add('is-today');
        b.tabIndex = -1;
        if (!tab && free(s)) tab = b;
        if (d === (focusDate || value)) tab = b;
        grid.appendChild(b);
      }
      (tab || grid.querySelector('.cal-day')).tabIndex = 0;
      grid.addEventListener('click', function (e) {
        var b = e.target.closest('.cal-day');
        if (b && b.getAttribute('aria-disabled') !== 'true') pick(b.getAttribute('data-k'));
      });
      grid.addEventListener('keydown', onKey);
      root.appendChild(grid);

      if (state === 'loading') { var l = el('p', 'cal-loading', ui().loading); l.setAttribute('role', 'status'); root.appendChild(l); }
      var foot = el('div', 'cal-foot');
      var lg = el('ul', 'cal-legend');
      ui().legend.forEach(function (x) { var li = el('li', 'is-' + x[0]); li.appendChild(el('span', 'cal-key')); li.appendChild(el('span', null, x[1])); lg.appendChild(li); });
      foot.appendChild(lg);
      if (rules && rules.minNoticeDays) foot.appendChild(el('p', 'cal-note', ui().notice(rules.minNoticeDays)));
      root.appendChild(foot);

      if (hadFocus) {
        var f = root.querySelector('[data-k="' + (focusDate && /^\d/.test(hadFocus) ? focusDate : hadFocus) + '"]');
        if (f && !f.disabled) f.focus({ preventScroll: true });
      }
    }
    function onKey(e) {
      var step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
      var here = e.target.getAttribute && e.target.getAttribute('data-k');
      if (!step || !here) return;
      e.preventDefault();
      var to = add(here, step), b = root.querySelector('[data-k="' + to + '"]');
      if (b) { e.target.tabIndex = -1; b.tabIndex = 0; focusDate = to; b.focus(); }
    }

    document.addEventListener('tc:lang', render);
    refresh();
    return {
      set: function (d) { value = d; if (d && first !== monthOf(d)) { first = monthOf(d); refresh(); } else render(); },
      refresh: refresh
    };
  };
  window.TCCalendar.longDate = longDate;
  window.TCCalendar.free = free;

  /* Standalone calendars: pick a date, continue on /book */
  document.querySelectorAll('[data-calendar]').forEach(function (root) {
    var cal = window.TCCalendar(root, { onPick: function (date) { location.href = '/book?date=' + date; } });
    // Content changes (paused, reopened) are live: show the matching dates
    document.addEventListener('tc:content', function (e) { if (e.detail.changed.business) cal.refresh(); });
  });
})();
