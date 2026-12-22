/* ============================================================
   TC TACOS — EVENT PLANNER   book.js   (/book)
   ------------------------------------------------------------
   Four short steps and an order ticket that fills in as the
   visitor goes. Sends POST /api/requests; nothing is reserved
   until Tony's quote is accepted and the deposit is paid.

   Prices on the ticket come from POST /api/estimate and are
   always called an estimate. Answers stay in this tab only
   (sessionStorage, without name, email or phone).
   ============================================================ */
(function () {
  'use strict';
  var root = document.querySelector('[data-planner]');
  if (!root) return;
  var ticket = document.querySelector('[data-ticket]');
  var C = window.TCContent, track = window.track || function () {};

  var UI = {
    en: {
      steps: ['Date', 'Event', 'Food', 'You'], stepOf: function (n) { return 'Step ' + n + ' of 4'; },
      t: ['When is the party?', 'Tell us about the event', 'What are we cooking?', 'Where do we send your quote?'],
      next: 'Continue', back: 'Back', send: 'Send my request', sending: 'Sending…',
      start: 'Serving starts at', long: 'How long should we serve?', longAny: 'Not sure yet', hours: function (n) { return n + ' hours'; }, timePick: 'Choose a time',
      kind: 'What are we celebrating?', kinds: { wedding: 'Wedding', birthday: 'Birthday', graduation: 'Graduation', corporate: 'Company event', private: 'Private celebration', other: 'Something else' },
      guests: 'How many guests?', guestsHint: 'Your best guess is fine. You can change it later.', city: 'City', cityOther: 'Another city', cityName: 'Which city?', cityNote: 'Outside our usual area. Send it anyway and Tony will tell you if we can make it.',
      address: 'Event address', venue: 'Venue name', optional: 'optional',
      pack: 'Pick a starting point', packNone: 'Help me choose', packNoneD: 'Tony will suggest one for your guest count.', from: 'From', menu: 'What sounds good?', menuHint: 'Choose as many as you like. Options may vary by event.',
      addons: 'Extras', dietary: 'Allergies or dietary needs', promo: 'Promo code', promoOk: 'Code applied.', promoBad: 'That code can\'t be used for this event.',
      name: 'Your name', email: 'Email', phone: 'Phone', texts: 'Text me updates about this event. Message rates may apply.', message: 'Anything else Tony should know?',
      privacy: 'We use these details only for your event.', privacyLink: 'Privacy',
      ticket: 'Your event', tDate: 'Date', tTime: 'Time', tEvent: 'Event', tGuests: 'Guests', tPlace: 'Place', tPack: 'Package', tMenu: 'Menu', blank: '—',
      est: 'Estimate', estNote: 'This is an estimate, not your bill. Tony reviews every event and sends your final total.', deposit: 'Deposit to reserve', noPay: 'Nothing to pay today.',
      estWait: 'Pick a package to see an estimate.', change: 'Change',
      iTotal: 'Your total', iDep: 'Deposit today', iBal: 'Balance, due before the event', iNote: 'This is your price. Reserve now: sign the agreement and pay the deposit in the next step, and your date is confirmed the moment your deposit goes through.', iToday: function (d) { return 'Today: ' + d + ' deposit to lock in your date.'; }, iSend: 'Reserve my date', iBadge: 'Instant booking', iLede: 'Four short steps. Standard events get their price right away and can be reserved online in minutes; special requests go to Tony for a custom quote.',
      iEyebrow: function (n) { return 'Reservation no. ' + n; }, iTitle: 'Your date is held.', iBody: function (d) { return 'We are holding ' + d + ' for you while you sign the agreement and pay the deposit. Your booking is confirmed the moment your deposit goes through.'; },
      iNext: 'Two minutes to finish', i1: 'Read and sign the agreement online.', i2: 'Pay the deposit by card.', i3: 'Get your confirmation. The truck is yours for the day.', iGo: 'Sign and pay now', iMail: 'We emailed you a private link to sign and pay. Open it soon: your hold is temporary. If you don’t see it, check your spam folder.',
      e: { date: 'Choose an open date on the calendar.', time: 'Choose when serving starts.', type: 'Choose the kind of event.', guests: 'Enter the number of guests.', min: function (n) { return 'Online requests start at ' + n + ' guests. For fewer, ask us in the chat.'; }, max: function (n) { return 'Online requests go up to ' + n + ' guests. For more, ask us in the chat.'; },
        city: 'Enter the city.', name: 'Enter your name.', email: 'Enter an email like name@example.com.', phone: 'Enter a phone number with at least 10 digits.' },
      failTitle: 'Your request was not sent', fail: 'Nothing was lost. Check your connection and try again, or ask us in the chat.', busy: 'Too many tries in a short time. Please wait a few minutes and send it again.', off: 'Online requests are not open yet. Tell us your date in the chat and we will help you there.', dateGone: 'That date was just taken. Please choose another one.', fix: 'Please check the highlighted answers.',
      okEyebrow: function (n) { return 'Request no. ' + n; }, okTitle: 'Got it. Tony has your request.', okBody: function (d) { return 'We saved your details for ' + d + '. Your date is not reserved yet: that happens when you accept your quote and pay the deposit.'; },
      okNext: 'What happens next', ok1: 'Tony reviews your event and sends your quote by email.', ok2: 'You accept it and sign the agreement online.', ok3: 'You pay the deposit and the truck is yours for the day.', okDemo: 'Open my event page', okDemoNote: 'Demo: no email is sent, so here is the private link it would contain.', okMail: 'We emailed you a private link to follow your request. If you don’t see it, check your spam folder.', okHome: 'Back to the homepage'
    },
    es: {
      steps: ['Fecha', 'Evento', 'Comida', 'Tú'], stepOf: function (n) { return 'Paso ' + n + ' de 4'; },
      t: ['¿Cuándo es la fiesta?', 'Cuéntanos del evento', '¿Qué cocinamos?', '¿A dónde mandamos tu cotización?'],
      next: 'Continuar', back: 'Atrás', send: 'Enviar mi solicitud', sending: 'Enviando…',
      start: 'Empezamos a servir a las', long: '¿Cuánto tiempo servimos?', longAny: 'Aún no sé', hours: function (n) { return n + ' horas'; }, timePick: 'Elige una hora',
      kind: '¿Qué celebramos?', kinds: { wedding: 'Boda', birthday: 'Cumpleaños', graduation: 'Graduación', corporate: 'Evento de empresa', private: 'Celebración privada', other: 'Otra cosa' },
      guests: '¿Cuántos invitados?', guestsHint: 'Un aproximado está bien. Puedes cambiarlo después.', city: 'Ciudad', cityOther: 'Otra ciudad', cityName: '¿Qué ciudad?', cityNote: 'Está fuera de nuestra zona habitual. Envíalo de todos modos y Tony te dirá si podemos ir.',
      address: 'Dirección del evento', venue: 'Nombre del lugar', optional: 'opcional',
      pack: 'Elige un punto de partida', packNone: 'Ayúdame a elegir', packNoneD: 'Tony te sugerirá uno según tus invitados.', from: 'Desde', menu: '¿Qué se te antoja?', menuHint: 'Elige todo lo que quieras. Las opciones pueden variar según el evento.',
      addons: 'Extras', dietary: 'Alergias o necesidades alimenticias', promo: 'Código promocional', promoOk: 'Código aplicado.', promoBad: 'Ese código no se puede usar para este evento.',
      name: 'Tu nombre', email: 'Correo', phone: 'Teléfono', texts: 'Envíame mensajes de texto sobre este evento. Pueden aplicar tarifas.', message: '¿Algo más que Tony deba saber?',
      privacy: 'Usamos estos datos solo para tu evento.', privacyLink: 'Privacidad',
      ticket: 'Tu evento', tDate: 'Fecha', tTime: 'Hora', tEvent: 'Evento', tGuests: 'Invitados', tPlace: 'Lugar', tPack: 'Paquete', tMenu: 'Menú', blank: '—',
      est: 'Estimado', estNote: 'Es un estimado, no tu cuenta. Tony revisa cada evento y te envía el total final.', deposit: 'Depósito para apartar', noPay: 'Hoy no pagas nada.',
      estWait: 'Elige un paquete para ver un estimado.', change: 'Cambiar',
      iTotal: 'Tu total', iDep: 'Depósito hoy', iBal: 'Saldo, antes del evento', iNote: 'Este es tu precio. Reserva ya: firma el acuerdo y paga el depósito en el siguiente paso, y tu fecha queda confirmada en cuanto se procesa tu depósito.', iToday: function (d) { return 'Hoy: depósito de ' + d + ' para asegurar tu fecha.'; }, iSend: 'Reservar mi fecha', iBadge: 'Reserva inmediata', iLede: 'Cuatro pasos cortos. Los eventos estándar reciben su precio al instante y se reservan en línea en minutos; las solicitudes especiales van con Tony para una cotización a la medida.',
      iEyebrow: function (n) { return 'Reserva n.º ' + n; }, iTitle: 'Tu fecha está apartada.', iBody: function (d) { return 'Apartamos el ' + d + ' para ti mientras firmas el acuerdo y pagas el depósito. Tu reserva queda confirmada en cuanto se procesa tu depósito.'; },
      iNext: 'Dos minutos para terminar', i1: 'Lee y firma el acuerdo en línea.', i2: 'Paga el depósito con tarjeta.', i3: 'Recibe tu confirmación. El camión es tuyo ese día.', iGo: 'Firmar y pagar ahora', iMail: 'Te enviamos por correo un enlace privado para firmar y pagar. Ábrelo pronto: el apartado es temporal. Si no lo ves, revisa el correo no deseado.',
      e: { date: 'Elige una fecha disponible en el calendario.', time: 'Elige a qué hora empezamos a servir.', type: 'Elige el tipo de evento.', guests: 'Escribe el número de invitados.', min: function (n) { return 'Las solicitudes en línea empiezan en ' + n + ' invitados. Si son menos, pregúntanos en el chat.'; }, max: function (n) { return 'Las solicitudes en línea llegan hasta ' + n + ' invitados. Si son más, pregúntanos en el chat.'; },
        city: 'Escribe la ciudad.', name: 'Escribe tu nombre.', email: 'Escribe un correo como nombre@ejemplo.com.', phone: 'Escribe un teléfono de al menos 10 dígitos.' },
      failTitle: 'Tu solicitud no se envió', fail: 'No se perdió nada. Revisa tu conexión e intenta de nuevo, o pregúntanos en el chat.', busy: 'Demasiados intentos en poco tiempo. Espera unos minutos y envíala de nuevo.', off: 'Las solicitudes en línea todavía no están abiertas. Dinos tu fecha en el chat y te ayudamos ahí.', dateGone: 'Esa fecha se acaba de ocupar. Elige otra, por favor.', fix: 'Revisa las respuestas marcadas.',
      okEyebrow: function (n) { return 'Solicitud n.º ' + n; }, okTitle: 'Listo. Tony ya tiene tu solicitud.', okBody: function (d) { return 'Guardamos tus datos para el ' + d + '. Tu fecha todavía no está apartada: eso pasa cuando aceptas tu cotización y pagas el depósito.'; },
      okNext: 'Qué sigue', ok1: 'Tony revisa tu evento y te envía la cotización por correo.', ok2: 'La aceptas y firmas el acuerdo en línea.', ok3: 'Pagas el depósito y el tráiler es tuyo ese día.', okDemo: 'Abrir la página de mi evento', okDemoNote: 'Demo: no se envía ningún correo; este es el enlace privado que llevaría.', okMail: 'Te enviamos por correo un enlace privado para seguir tu solicitud. Si no lo ves, revisa el correo no deseado.', okHome: 'Volver al inicio'
    }
  };
  function lang() { return document.documentElement.lang === 'es' ? 'es' : 'en'; }
  function u() { return UI[lang()]; }
  function tx(o) { return o ? (o[lang()] || o.en || '') : ''; }
  function money(cents) { return C.money(cents / 100); }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

  /* ── Answers ───────────────────────────────────────── */
  var STORE = 'tc-plan', qs = new URLSearchParams(location.search);
  var a = { date: null, time: '', duration: '', type: '', guests: '', city: '', cityOther: '', address: '', venue: '', pack: null, menu: [], addOns: [], dietary: '', promo: '', name: '', email: '', phone: '', texts: false, message: '', website: '' };
  var PRIVATE = ['name', 'email', 'phone', 'website'];
  var step = 1, errors = {}, rules = null, est = null, instant = false, sending = false, failure = null, done = null, key = null;
  try {
    var old = JSON.parse(sessionStorage.getItem(STORE) || 'null');
    if (old && old.a) { Object.keys(a).forEach(function (k) { if (typeof old.a[k] === typeof a[k] || k === 'date' || k === 'pack') a[k] = old.a[k]; }); key = old.key; }
  } catch (e) {}
  if (!key) key = window.crypto && crypto.randomUUID ? crypto.randomUUID() : 'web-' + Date.now() + '-' + String(Math.random()).slice(2);
  if (/^\d{4}-\d\d-\d\d$/.test(qs.get('date') || '')) a.date = qs.get('date');
  if (UI.en.kinds[qs.get('event')]) a.type = qs.get('event');
  var wanted = qs.get('package') || (function () { try { return sessionStorage.getItem('tc-package'); } catch (e) { return null; } })();
  if (wanted && packs().some(function (p) { return p.id === wanted; })) a.pack = wanted;
  function save() {
    var keep = {}; Object.keys(a).forEach(function (k) { if (PRIVATE.indexOf(k) < 0) keep[k] = a[k]; });
    try { sessionStorage.setItem(STORE, JSON.stringify({ a: keep, key: key })); } catch (e) {}
  }
  function packs() { return window.TC_PACKAGES ? window.TC_PACKAGES.packages.slice().sort(function (x, y) { return x.order - y.order; }) : []; }
  function addons() { return window.TC_PACKAGES ? (window.TC_PACKAGES.addons || []).filter(function (x) { return x.approved === true; }) : []; }
  function dishes() { return window.TC_MENU ? window.TC_MENU.items.filter(function (i) { return i.cateringEligible; }) : []; }
  function cities() { return (window.TC_BUSINESS && window.TC_BUSINESS.serviceArea) || []; }
  function city() { return a.city === '*' ? a.cityOther.trim() : a.city; }
  function clock(t) { return new Intl.DateTimeFormat(lang() === 'es' ? 'es-US' : 'en-US', { timeZone: 'UTC', hour: 'numeric', minute: '2-digit' }).format(new Date('2027-01-01T' + t + ':00Z')); }

  /* ── Checks (the server checks everything again) ────── */
  function check(n) {
    var e = {}, t = u().e, g = Number(a.guests);
    if (n === 1) { if (!a.date) e.date = t.date; if (!a.time) e.time = t.time; }
    if (n === 2) {
      if (!a.type) e.type = t.type;
      if (!/^\d{1,4}$/.test(String(a.guests).trim()) || g < 1) e.guests = t.guests;
      else if (rules && rules.minGuests && g < rules.minGuests) e.guests = t.min(rules.minGuests);
      else if (rules && rules.maxGuests && g > rules.maxGuests) e.guests = t.max(rules.maxGuests);
      if (city().length < 2) e.city = t.city;
    }
    if (n === 4) {
      if (a.name.trim().length < 2) e.name = t.name;
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(a.email.trim())) e.email = t.email;
      if (a.phone.replace(/\D/g, '').length < 10) e.phone = t.phone;
    }
    return e;
  }

  /* ── Estimate ──────────────────────────────────────── */
  var estTimer = null, estNo = 0;
  function estimate() {
    clearTimeout(estTimer);
    estTimer = setTimeout(function () {
      var mine = ++estNo;
      if (!a.pack) { est = null; instant = false; drawTicket(); drawSend(); return; }
      post('/api/estimate', { packageId: a.pack, guests: /^\d{1,4}$/.test(a.guests) && Number(a.guests) > 0 ? Number(a.guests) : null, date: a.date, city: city(), durationMinutes: a.duration ? Number(a.duration) : null, addOns: a.addOns, promoCode: a.promo.trim() })
        .then(function (r) { if (mine === estNo) { est = r.estimate; instant = !!r.instant; drawTicket(); drawPromo(); drawSend(); } })
        .catch(function () { if (mine === estNo) { est = null; instant = false; drawTicket(); drawPromo(); drawSend(); } });
    }, 250);
  }
  function post(url, body) {
    return fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (d) {
        if (!r.ok) { var e = new Error('HTTP ' + r.status); e.info = d.error || {}; throw e; }
        return d;
      });
    });
  }

  /* ── Form parts ────────────────────────────────────── */
  function field(name, label, control, o) {
    o = o || {};
    var w = el('div', 'fl-field' + (o.wide ? ' is-wide' : '')), id = 'bk-' + name;
    var l = el('label', 'fl-label', label); l.htmlFor = id;
    if (o.optional) l.appendChild(el('span', 'fl-opt', u().optional));
    control.id = id; control.name = name;
    w.appendChild(l);
    var by = [];
    if (o.hint) { var h = el('p', 'fl-hint', o.hint); h.id = id + '-hint'; w.appendChild(h); by.push(h.id); }
    w.appendChild(control);
    if (errors[name]) { w.appendChild(error(name)); by.push(id + '-error'); control.setAttribute('aria-invalid', 'true'); }
    if (by.length) control.setAttribute('aria-describedby', by.join(' '));
    return w;
  }
  function error(name) { var p = el('p', 'fl-error', errors[name]); p.id = 'bk-' + name + '-error'; return p; }
  function input(name, type, attrs) {
    var i = el(type === 'textarea' ? 'textarea' : 'input', 'fl-input');
    if (type !== 'textarea') i.type = type; else i.rows = 3;
    i.value = a[name];
    Object.keys(attrs || {}).forEach(function (k) { i.setAttribute(k, attrs[k]); });
    i.addEventListener('input', function () { a[name] = i.value; clear(name); save(); drawTicket(); if (['guests', 'cityOther', 'promo'].indexOf(name) >= 0) estimate(); });
    return i;
  }
  function select(name, options) {
    var s = el('select', 'fl-input');
    options.forEach(function (o) { var x = el('option', null, o[1]); x.value = o[0]; s.appendChild(x); });
    s.value = a[name];
    s.addEventListener('change', function () { a[name] = s.value; clear(name); save(); drawTicket(); estimate(); });
    return s;
  }
  function clear(name) {
    if (!errors[name]) return;
    delete errors[name];
    var p = document.getElementById('bk-' + name + '-error'); if (p) p.remove();
    var c = document.getElementById('bk-' + name); if (c) c.removeAttribute('aria-invalid');
  }
  /** Radio or checkbox tiles. */
  function choices(name, title, list, o) {
    var f = el('fieldset', 'fl-set' + (o.cls ? ' ' + o.cls : '')), lg = el('legend', 'fl-label', title);
    if (o.optional) lg.appendChild(el('span', 'fl-opt', u().optional));
    f.appendChild(lg);
    f.id = 'bk-' + name; f.tabIndex = -1;
    if (o.hint) f.appendChild(el('p', 'fl-hint', o.hint));
    var row = el('div', 'fl-tiles');
    list.forEach(function (c) {
      var l = el('label', 'fl-tile'), i = el('input');
      i.type = o.many ? 'checkbox' : 'radio'; i.name = 'bk-' + name; i.value = c.id === null ? '' : c.id;
      i.checked = o.many ? a[name].indexOf(c.id) >= 0 : a[name] === c.id;
      i.addEventListener('change', function () {
        if (o.many) a[name] = i.checked ? a[name].concat(c.id) : a[name].filter(function (x) { return x !== c.id; });
        else a[name] = c.id;
        clear(name); save(); drawTicket(); estimate();
        if (o.onChange) o.onChange();
      });
      l.appendChild(i);
      if (c.img) { var im = el('img'); im.src = c.img; im.alt = ''; im.width = 72; im.height = 72; im.loading = 'lazy'; l.appendChild(im); }
      var b = el('span', 'fl-tile-text');
      b.appendChild(el('span', 'fl-tile-name', c.name));
      if (c.sub) b.appendChild(el('span', 'fl-tile-sub', c.sub));
      l.appendChild(b);
      if (c.note) l.appendChild(el('span', 'fl-tile-note', c.note));
      row.appendChild(l);
    });
    f.appendChild(row);
    if (errors[name]) f.appendChild(error(name));
    return f;
  }

  /* ── Steps ─────────────────────────────────────────── */
  function stepDate(body) {
    var f = el('div', 'fl-cal'), mount = el('div'); f.id = 'bk-date'; f.tabIndex = -1;
    f.appendChild(mount);
    if (errors.date) f.appendChild(error('date'));
    body.appendChild(f);
    window.TCCalendar(mount, {
      value: a.date,
      onPick: function (d) { a.date = d; clear('date'); save(); drawTicket(); estimate(); },
      onReady: function (d) {
        rules = d.rules; if (window.TCAds) window.TCAds(d.ads); lede();
        // A date chosen earlier (or in the link) that is no longer open is not kept
        var s = (d.days.filter(function (x) { return x.date === a.date; })[0] || {}).state;
        if (a.date && s && !window.TCCalendar.free(s)) { a.date = null; save(); drawTicket(); draw(); }
      }
    });
    var times = [['', u().timePick]];
    for (var m = 8 * 60; m <= 22 * 60; m += 30) { var t = ('0' + Math.floor(m / 60)).slice(-2) + ':' + ('0' + m % 60).slice(-2); times.push([t, clock(t)]); }
    var row = el('div', 'fl-row');
    row.appendChild(field('time', u().start, select('time', times)));
    row.appendChild(field('duration', u().long, select('duration', [['', u().longAny]].concat([2, 3, 4, 5, 6].map(function (h) { return [String(h * 60), u().hours(h)]; }))), { optional: true }));
    body.appendChild(row);
  }
  function stepEvent(body) {
    body.appendChild(choices('type', u().kind, Object.keys(u().kinds).map(function (k) { return { id: k, name: u().kinds[k] }; }), { cls: 'is-compact' }));
    var row = el('div', 'fl-row');
    row.appendChild(field('guests', u().guests, input('guests', 'text', { inputmode: 'numeric', maxlength: 4, autocomplete: 'off' }), { hint: u().guestsHint }));
    body.appendChild(row);
    body.appendChild(choices('city', u().city, cities().map(function (c) { return { id: c, name: c }; }).concat([{ id: '*', name: u().cityOther }]), { cls: 'is-compact', onChange: function () { draw(); var x = document.querySelector('[name="bk-city"]:checked'); if (x) x.focus(); } }));
    if (a.city === '*') body.appendChild(field('cityOther', u().cityName, input('cityOther', 'text', { maxlength: 80, autocomplete: 'address-level2' }), { hint: u().cityNote, wide: true }));
    var r2 = el('div', 'fl-row');
    r2.appendChild(field('address', u().address, input('address', 'text', { maxlength: 240, autocomplete: 'street-address' }), { optional: true }));
    r2.appendChild(field('venue', u().venue, input('venue', 'text', { maxlength: 160 }), { optional: true }));
    body.appendChild(r2);
  }
  function stepFood(body) {
    body.appendChild(choices('pack', u().pack, packs().map(function (p) { return { id: p.id, name: tx(p.name), sub: tx(p.idealFor), note: u().from + ' ' + C.money(p.startingPrice) }; }).concat([{ id: null, name: u().packNone, sub: u().packNoneD }]), { cls: 'is-packs' }));
    body.appendChild(choices('menu', u().menu, dishes().map(function (d) { return { id: d.id, name: tx(d.name), img: d.image ? '/' + d.image.base + '-360.webp' : null }; }), { many: true, cls: 'is-menu', hint: u().menuHint, optional: true }));
    if (addons().length) body.appendChild(choices('addOns', u().addons, addons().map(function (x) { return { id: x.id, name: tx(x.name), sub: tx(x.description), note: x.priceNote ? tx(x.priceNote) : '' }; }), { many: true, optional: true }));
    body.appendChild(field('dietary', u().dietary, input('dietary', 'textarea', { maxlength: 1000 }), { optional: true, wide: true }));
    var row = el('div', 'fl-row'), p = field('promo', u().promo, input('promo', 'text', { maxlength: 20, autocomplete: 'off', autocapitalize: 'characters' }), { optional: true });
    var s = el('p', 'fl-hint'); s.setAttribute('data-promo', ''); s.setAttribute('role', 'status'); p.appendChild(s);
    row.appendChild(p); body.appendChild(row);
    drawPromo();
  }
  function drawPromo() {
    var s = root.querySelector('[data-promo]');
    if (s) s.textContent = a.promo.trim() && a.pack && est ? (est.promoApplied ? u().promoOk : u().promoBad) : '';
  }
  function stepYou(body) {
    body.appendChild(field('name', u().name, input('name', 'text', { maxlength: 120, autocomplete: 'name' }), { wide: true }));
    var row = el('div', 'fl-row');
    row.appendChild(field('email', u().email, input('email', 'email', { maxlength: 200, autocomplete: 'email' })));
    row.appendChild(field('phone', u().phone, input('phone', 'tel', { maxlength: 30, autocomplete: 'tel' })));
    body.appendChild(row);
    var l = el('label', 'fl-check'), i = el('input'); i.type = 'checkbox'; i.checked = a.texts;
    i.addEventListener('change', function () { a.texts = i.checked; save(); });
    l.appendChild(i); l.appendChild(el('span', null, u().texts)); body.appendChild(l);
    body.appendChild(field('message', u().message, input('message', 'textarea', { maxlength: 3000 }), { optional: true, wide: true }));
    var trap = input('website', 'text', { tabindex: '-1', autocomplete: 'off', 'aria-hidden': 'true' }); trap.className = 'fl-trap'; body.appendChild(trap);
    var p = el('p', 'fl-hint', u().privacy + ' '), pl = el('a', null, u().privacyLink); pl.href = '/privacy'; pl.target = '_blank'; p.appendChild(pl); body.appendChild(p);
  }

  /* ── Drawing ───────────────────────────────────────── */
  function draw(focus) {
    root.innerHTML = '';
    if (done) { drawDone(); return; }
    var nav = el('ol', 'fl-steps');
    u().steps.forEach(function (s, i) {
      var li = el('li', i + 1 === step ? 'is-now' : i + 1 < step ? 'is-done' : ''), b = el('button', null);
      b.type = 'button'; b.appendChild(el('span', 'fl-steps-n', String(i + 1))); b.appendChild(el('span', null, s));
      b.disabled = i + 1 > step; if (i + 1 === step) b.setAttribute('aria-current', 'step');
      b.addEventListener('click', function () { go(i + 1); });
      li.appendChild(b); nav.appendChild(li);
    });
    root.appendChild(nav);
    var form = el('form', 'fl-form'); form.noValidate = true;
    var h = el('h2', 'fl-title', u().t[step - 1]); h.tabIndex = -1;
    form.appendChild(el('p', 'sr-only', u().stepOf(step)));
    form.appendChild(h);
    if (failure) {
      var f = el('div', 'fl-alert'); f.setAttribute('role', 'alert'); f.appendChild(el('strong', null, u().failTitle)); f.appendChild(el('p', null, failure));
      if (failure !== u().fix && failure !== u().dateGone) { var c = el('a', null, lang() === 'es' ? 'Abrir el chat' : 'Open the chat'); c.href = '#chat'; c.setAttribute('data-contact', 'chat'); c.setAttribute('data-track-location', 'booking_error'); f.appendChild(c); }
      form.appendChild(f);
    }
    var body = el('div', 'fl-body'); form.appendChild(body);
    root.appendChild(form);
    [stepDate, stepEvent, stepFood, stepYou][step - 1](body);
    var foot = el('div', 'fl-foot');
    if (step > 1) { var back = el('button', 'btn btn-ghost-dark', u().back); back.type = 'button'; back.addEventListener('click', function () { go(step - 1); }); foot.appendChild(back); }
    var next = el('button', 'btn btn-primary btn-lg', sending ? u().sending : step === 4 ? (instant ? u().iSend : u().send) : u().next); next.type = 'submit'; next.disabled = sending; next.id = 'bk-send';
    foot.appendChild(next); form.appendChild(foot);
    form.addEventListener('submit', function (e) { e.preventDefault(); submit(); });
    if (focus === 'title') { h.focus({ preventScroll: true }); if (root.getBoundingClientRect().top < 0) root.scrollIntoView({ block: 'start' }); }
    if (focus === 'error') { var bad = document.getElementById('bk-' + Object.keys(errors)[0]); if (bad) { bad.focus({ preventScroll: true }); bad.scrollIntoView({ block: 'center' }); } }
    drawTicket();
  }
  function lede() { var p = document.querySelector('[data-i18n="plan.lede"]'); if (p && rules && rules.instantBooking) p.textContent = u().iLede; }
  function drawSend() { var b = document.getElementById('bk-send'); if (b && step === 4 && !sending) b.textContent = instant ? u().iSend : u().send; }
  function go(n) { step = n; errors = {}; failure = null; draw('title'); track('booking_step', { step: n }); }
  function submit() {
    if (sending) return;
    errors = check(step); failure = null;
    if (Object.keys(errors).length) { draw('error'); return; }
    if (step < 4) { go(step + 1); return; }
    for (var s = 1; s < 4; s++) { var e = check(s); if (Object.keys(e).length) { step = s; errors = e; failure = u().fix; draw('error'); return; } }
    sending = true; draw();
    var utm = window.TC_UTM || {}, attribution = {};
    ['utmSource', 'utmMedium', 'utmCampaign', 'utmContent', 'utmTerm'].forEach(function (k) { if (utm[k]) attribution[k] = utm[k]; });
    post('/api/requests', {
      submissionKey: key,
      contact: { name: a.name.trim(), email: a.email.trim(), phone: a.phone.trim(), language: lang(), textsOk: a.texts },
      event: { type: a.type, date: a.date, startTime: a.time, durationMinutes: a.duration ? Number(a.duration) : null, guests: Number(a.guests), city: city(), address: a.address.trim(), venueName: a.venue.trim() },
      packageId: a.pack, menuItems: a.menu, addOns: a.addOns, promoCode: a.promo.trim(), dietary: a.dietary.trim(), message: a.message.trim(), attribution: attribution, website: a.website
    }).then(function (r) {
      sending = false; done = r;
      track('booking_request_sent', { guests: Number(a.guests), event: a.type });
      try { sessionStorage.removeItem(STORE); } catch (e) {}
      draw();
      var h = root.querySelector('h2'); if (h) { h.focus({ preventScroll: true }); root.scrollIntoView({ block: 'start' }); }
    }).catch(function (e) {
      sending = false;
      var info = e.info || {}, map = { 'event.date': ['date', 1], 'event.startTime': ['time', 1], 'event.guests': ['guests', 2], 'event.city': ['city', 2], 'contact.name': ['name', 4], 'contact.email': ['email', 4], 'contact.phone': ['phone', 4] };
      var hit = (info.details || []).map(function (d) { return map[d.field]; }).filter(Boolean)[0];
      failure = info.reason === 'requests_disabled' ? u().off : info.code === 'RATE_LIMITED' ? u().busy : hit ? (hit[0] === 'date' ? u().dateGone : u().fix) : u().fail;
      if (hit) { step = hit[1]; errors = {}; errors[hit[0]] = hit[0] === 'date' ? u().e.date : u().e[hit[0]]; if (hit[0] === 'date') a.date = null; }
      track('booking_request_error', { reason: info.reason || info.code || 'network' });
      draw(hit ? 'error' : null);
      var al = root.querySelector('.fl-alert'); if (al && !hit) al.scrollIntoView({ block: 'center' });
    });
  }
  function drawDone() {
    var w = el('div', 'fl-done');
    var I = !!done.instant;
    w.appendChild(el('p', 'eyebrow', I ? u().iEyebrow(done.bookingNo || done.requestNo) : u().okEyebrow(done.requestNo)));
    var h = el('h2', 'fl-title', I ? u().iTitle : u().okTitle); h.tabIndex = -1; w.appendChild(h);
    w.appendChild(el('p', null, (I ? u().iBody : u().okBody)(window.TCCalendar.longDate(a.date))));
    w.appendChild(el('h3', null, I ? u().iNext : u().okNext));
    var ol = el('ol', 'fl-next'); (I ? [u().i1, u().i2, u().i3] : [u().ok1, u().ok2, u().ok3]).forEach(function (x) { ol.appendChild(el('li', null, x)); }); w.appendChild(ol);
    var row = el('p', 'cal-actions');
    if (I) {
      if (done.next) { var go2 = el('a', 'btn btn-primary btn-lg', u().iGo); go2.href = done.next; row.appendChild(go2); w.appendChild(row); if (done.demoLink) w.appendChild(el('p', 'fl-hint', u().okDemoNote)); }
      else { w.appendChild(el('p', null, u().iMail)); var hb = el('a', 'btn btn-primary', u().okHome); hb.href = '/'; row.appendChild(hb); w.appendChild(row); }
    } else if (done.demoLink) {
      var l = el('a', 'btn btn-primary', u().okDemo); l.href = done.demoLink; row.appendChild(l); w.appendChild(row); w.appendChild(el('p', 'fl-hint', u().okDemoNote));
    } else { w.appendChild(el('p', null, u().okMail)); var b = el('a', 'btn btn-primary', u().okHome); b.href = '/'; row.appendChild(b); w.appendChild(row); }
    root.appendChild(w);
    drawTicket();
  }

  /* ── The ticket ────────────────────────────────────── */
  function drawTicket() {
    if (!ticket) return;
    var t = u(), p = packs().filter(function (x) { return x.id === a.pack; })[0];
    ticket.innerHTML = '';
    var head = el('div', 'tk-head'); head.appendChild(el('span', 'tk-brand', 'TC Tacos')); head.appendChild(el('h2', 'tk-title', t.ticket)); if (instant && !done) head.appendChild(el('span', 'tk-badge', t.iBadge)); ticket.appendChild(head);
    var dl = el('dl', 'tk-rows');
    function row(k, v) { var d = el('div', v ? '' : 'is-blank'); d.appendChild(el('dt', null, k)); d.appendChild(el('dd', null, v || t.blank)); dl.appendChild(d); }
    row(t.tDate, a.date ? window.TCCalendar.longDate(a.date) : '');
    row(t.tTime, a.time ? clock(a.time) + (a.duration ? ' · ' + t.hours(Number(a.duration) / 60) : '') : '');
    row(t.tEvent, a.type ? t.kinds[a.type] : '');
    row(t.tGuests, String(a.guests).trim());
    row(t.tPlace, [a.venue.trim(), city()].filter(Boolean).join(', '));
    row(t.tPack, p ? tx(p.name) : '');
    if (a.menu.length) row(t.tMenu, dishes().filter(function (d) { return a.menu.indexOf(d.id) >= 0; }).map(function (d) { return tx(d.name); }).join(', '));
    ticket.appendChild(dl);
    var m = el('div', 'tk-money');
    if (est && est.lines.length) {
      var ul = el('ul', 'tk-lines');
      est.lines.forEach(function (l) { var li = el('li'); li.appendChild(el('span', null, tx(l.description) + (l.quantity > 1 ? ' × ' + l.quantity : ''))); li.appendChild(el('span', null, (l.kind === 'discount' ? '−' : '') + money(l.lineTotalCents))); ul.appendChild(li); });
      m.appendChild(ul);
      var I = instant || (done && done.instant);
      var tot = el('p', 'tk-total'); tot.appendChild(el('span', null, I ? t.iTotal : t.est)); tot.appendChild(el('strong', null, money(est.totalCents))); m.appendChild(tot);
      var dep = el('p', 'tk-dep'); dep.appendChild(el('span', null, I ? t.iDep : t.deposit)); dep.appendChild(el('span', null, money(est.depositCents))); m.appendChild(dep);
      if (I) { var bal = el('p', 'tk-dep'); bal.appendChild(el('span', null, t.iBal)); bal.appendChild(el('span', null, money(Math.max(0, est.totalCents - est.depositCents)))); m.appendChild(bal); }
      m.appendChild(el('p', 'tk-note', I ? t.iNote : t.estNote));
    } else m.appendChild(el('p', 'tk-note', t.estWait));
    if (!done) m.appendChild(el('p', 'tk-today', instant && est ? t.iToday(money(est.depositCents)) : t.noPay));
    ticket.appendChild(m);
  }

  document.addEventListener('tc:lang', function () { lede(); errors = Object.keys(errors).length ? check(step) : {}; failure = null; draw(); });
  document.addEventListener('tc:content', function () { if (!done && !sending && !root.contains(document.activeElement)) draw(); estimate(); });
  save(); draw(); estimate();
  track('booking_step', { step: 1 });
})();
