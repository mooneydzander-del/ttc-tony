/* ============================================================
   TC TACOS — EVENT PLANNER   planner.js
   ------------------------------------------------------------
   Self-serve booking: the visitor picks event details, package
   and menu on the site, then reserves the date (and pays the
   $200 deposit) on Calendly with those answers pre-filled.
   Depends on booking.js (TC_BOOKING, TCBooking, track).
   ============================================================ */
(function () {
  'use strict';

  var form = document.getElementById('planner');
  if (!form) return;
  var reserve = document.getElementById('reserve');
  var errorEl = form.querySelector('.pl-error');
  var track = window.track || function () {};
  var STORE = 'tc-plan';

  var TEXT = {
    en: {
      none: '—',
      missing: 'Please finish: ',
      fields: { eventType: 'type of event', guests: 'number of guests', city: 'city', address: 'event address', package: 'package', menu: 'at least one menu item' },
      guests: function (n) { return n + (n === 1 ? ' guest' : ' guests'); },
      items: function (n) { return n + (n === 1 ? ' item' : ' items'); }
    },
    es: {
      none: '—',
      missing: 'Por favor completa: ',
      fields: { eventType: 'tipo de evento', guests: 'número de invitados', city: 'ciudad', address: 'dirección del evento', package: 'paquete', menu: 'al menos un platillo' },
      guests: function (n) { return n + (n === 1 ? ' invitado' : ' invitados'); },
      items: function (n) { return n + (n === 1 ? ' platillo' : ' platillos'); }
    }
  };
  function t() { return TEXT[document.documentElement.lang === 'es' ? 'es' : 'en']; }

  /* ── Read the form ──────────────────────────────────────── */
  function labelOf(input) {
    var l = input.closest('label');
    var span = l && l.querySelector('span:not(.pl-pkg-desc):not(.pl-pkg-price)');
    return span ? span.textContent.trim() : input.value;
  }
  function read() {
    var f = form.elements;
    var pkg = form.querySelector('input[name="package"]:checked');
    var menu = Array.prototype.slice.call(form.querySelectorAll('input[name="menu"]:checked'));
    return {
      eventType: f.eventType.value,
      eventTypeLabel: f.eventType.value ? f.eventType.options[f.eventType.selectedIndex].text : '',
      guests: parseInt(f.guests.value, 10) || 0,
      city: f.city.value,
      cityLabel: f.city.value ? f.city.options[f.city.selectedIndex].text : '',
      address: f.address.value.trim(),
      package: pkg ? pkg.value : '',
      packageLabel: pkg ? pkg.closest('label').querySelector('.pl-pkg-name').textContent.trim() + ' · ' +
                          pkg.closest('label').querySelector('.pl-pkg-price').textContent.trim() : '',
      menu: menu.map(function (m) { return m.value; }),
      menuLabels: menu.map(labelOf),
      notes: f.notes.value.trim()
    };
  }

  /* ── Live summary ───────────────────────────────────────── */
  function renderSummary() {
    var p = read(), tx = t();
    function set(key, val) {
      var el = document.querySelector('[data-sum="' + key + '"]');
      if (el) { el.textContent = val || tx.none; el.classList.toggle('is-empty', !val); }
    }
    set('eventType', p.eventTypeLabel);
    set('guests', p.guests ? tx.guests(p.guests) : '');
    set('location', [p.address, p.city && p.city !== 'Other' ? p.cityLabel : ''].filter(Boolean).join(', '));
    set('package', p.packageLabel);
    set('menu', p.menuLabels.length ? p.menuLabels.join(', ') : '');
  }

  /* ── Remember the plan for this visit ───────────────────── */
  function save() {
    var p = read();
    try {
      sessionStorage.setItem(STORE, JSON.stringify({
        eventType: p.eventType, guests: form.elements.guests.value, city: p.city, address: p.address,
        package: p.package, menu: p.menu, notes: p.notes
      }));
    } catch (e) {}
  }
  function restore() {
    var s;
    try { s = JSON.parse(sessionStorage.getItem(STORE) || 'null'); } catch (e) { s = null; }
    if (!s) return;
    var f = form.elements;
    f.eventType.value = s.eventType || '';
    f.guests.value = s.guests || '';
    f.city.value = s.city || '';
    f.address.value = s.address || '';
    f.notes.value = s.notes || '';
    form.querySelectorAll('input[name="package"]').forEach(function (r) { r.checked = r.value === s.package; });
    form.querySelectorAll('input[name="menu"]').forEach(function (c) { c.checked = (s.menu || []).indexOf(c.value) > -1; });
  }

  /* ── Validation ─────────────────────────────────────────── */
  function validate(silent) {
    var p = read(), missing = [], firstBad = null;
    form.querySelectorAll('[aria-invalid]').forEach(function (el) { el.removeAttribute('aria-invalid'); });
    form.querySelectorAll('.pl-step.is-invalid').forEach(function (el) { el.classList.remove('is-invalid'); });

    function bad(key, el) {
      missing.push(t().fields[key]);
      if (el) { el.setAttribute('aria-invalid', 'true'); firstBad = firstBad || el; }
    }
    var f = form.elements;
    if (!p.eventType) bad('eventType', f.eventType);
    if (!p.guests || p.guests < 1) bad('guests', f.guests);
    if (!p.city) bad('city', f.city);
    if (!p.address) bad('address', f.address);
    if (!p.package) {
      bad('package', form.querySelector('input[name="package"]'));
      form.querySelector('.pl-packages').closest('.pl-step').classList.add('is-invalid');
    }
    if (!p.menu.length) {
      bad('menu', form.querySelector('input[name="menu"]'));
      form.querySelector('.pl-menu').closest('.pl-step').classList.add('is-invalid');
    }

    if (missing.length) {
      errorEl.textContent = t().missing + missing.join(', ') + '.';
      errorEl.hidden = false;
      if (!silent) { if (firstBad) firstBad.focus(); track('planner_incomplete', { missing: missing.length }); }
      return null;
    }
    errorEl.hidden = true;
    return p;
  }

  /* ── Hand off to Calendly ───────────────────────────────── */
  function toPrefill(p) {
    var map = (window.TC_BOOKING && TC_BOOKING.CALENDLY_ANSWERS) || {};
    var where = p.address + (p.city ? ', ' + (p.city === 'Other' ? 'outside Kennewick/Pasco/Richland' : p.city) : '');
    var answers = {};
    function put(key, val) { if (map[key] && val) answers[map[key]] = String(val).slice(0, 255); }
    put('eventType', p.eventType);
    put('guests', p.guests);
    put('location', where);
    put('package', p.package);
    put('menu', p.menu.join(', '));
    put('notes', p.notes);
    return { customAnswers: answers };
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var p = validate();
    if (!p) return;
    save();
    reserve.hidden = false;
    var first = !reserve.dataset.opened;
    reserve.dataset.opened = '1';
    if (window.TCBooking) window.TCBooking.mount(toPrefill(p));
    track(first ? 'planner_completed' : 'planner_updated', {
      package: p.package.split(' ')[0].toLowerCase(), city: p.city, guests: p.guests, menu_items: p.menu.length
    });
    var smooth = !matchMedia('(prefers-reduced-motion: reduce)').matches;
    reserve.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'start' });
    var title = reserve.querySelector('.reserve-title');
    if (title) { title.setAttribute('tabindex', '-1'); setTimeout(function () { title.focus({ preventScroll: true }); }, smooth ? 500 : 0); }
  });

  form.addEventListener('input', function () { renderSummary(); save(); if (!errorEl.hidden) validateQuietly(); });
  form.addEventListener('change', function () { renderSummary(); save(); if (!errorEl.hidden) validateQuietly(); });
  // While an error is showing, keep it current without stealing focus
  function validateQuietly() { validate(true); }

  // "Edit my choices"
  var edit = reserve && reserve.querySelector('.reserve-edit');
  if (edit) edit.addEventListener('click', function () {
    form.scrollIntoView({ behavior: 'smooth', block: 'start' });
    var first = form.querySelector('select, input');
    setTimeout(function () { first.focus({ preventScroll: true }); }, 500);
  });

  // "Choose this package" buttons in the Packages section
  document.querySelectorAll('[data-pick-package]').forEach(function (btn) {
    btn.addEventListener('click', function (e) {
      e.preventDefault();
      var want = btn.getAttribute('data-pick-package');
      form.querySelectorAll('input[name="package"]').forEach(function (r) {
        r.checked = r.value.toLowerCase().indexOf(want) === 0;
      });
      renderSummary(); save();
      track('package_chosen', { package: want });
      if (window.TCBooking) window.TCBooking.open('package_' + want);
    });
  });

  document.addEventListener('tc:lang', renderSummary);
  restore();
  renderSummary();
})();
