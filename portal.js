/* ============================================================
   TC TACOS — CUSTOMER PORTAL   portal.js   (/portal)
   ------------------------------------------------------------
   A private page for one customer: requests, quotes, agreement,
   deposit, booking, messages and notification choices.

   #t=<token>            private link → customer session
   #/pay/<payment>       demo payment page (demo environment only)
   #/paid/<payment>      back from paying
   #/booking/<booking>   opens on that booking

   The server decides what a customer can see and do; this file
   only shows it. Text is always set with textContent.
   ============================================================ */
(function () {
  'use strict';
  var root = document.querySelector('[data-portal]');
  if (!root) return;
  var track = window.track || function () {};
  var UI = {
    en: {
      hello: function (n) { return 'Hi, ' + n; }, sub: 'Your events with TC Tacos, all in one place.', out: 'Sign out', loading: 'Opening your page…',
      inTitle: 'Open your event page', inBody: 'Use the private link in your email. Lost it? Enter your email and we will send a new one.', inEmail: 'Email', inSend: 'Send me a new link', inSent: 'If that email is in our records, a new private link is on its way.', inBad: 'That link has expired or was replaced. Ask for a new one below.', inPlan: 'Planning a new event?', inPlanLink: 'Start here',
      err: 'That didn\'t work. Please try again.', offline: 'We can\'t reach our system right now. Please try again in a minute.', retry: 'Try again',
      now: 'Your next step', events: { wedding: 'Wedding', birthday: 'Birthday', graduation: 'Graduation', corporate: 'Company event', private: 'Private celebration', other: 'Event' },
      st: { waiting: 'Waiting for Tony', quote: 'Quote ready', sign: 'Agreement to sign', deposit: 'Deposit due', review: 'Tony is checking', confirmed: 'Reserved', completed: 'Completed', cancelled: 'Cancelled', closed: 'Closed', expired: 'Quote expired', declined: 'Quote declined', preparing: 'Agreement on its way' },
      step: ['Request', 'Quote', 'Agreement', 'Deposit', 'Reserved'],
      d: {
        waiting: 'Tony is reviewing your request and will send your quote.', quote: 'Look over your quote and accept it when it looks right.', sign: 'Read and sign the agreement, then pay the deposit to reserve your date.', deposit: 'Pay the deposit to reserve your date. We are holding a truck for you for a short time.',
        review: 'We have your payment. Tony is confirming the last details with you.', confirmed: 'Your date is reserved. We will see you there.', completed: 'Thank you for having us.', cancelled: 'This booking was cancelled. Send us a message if you have questions.', closed: 'This request is closed. Send us a message if you want to reopen it.',
        expired: 'This quote is past its date. Send Tony a message and he can update it.', declined: 'You declined this quote. Send Tony a message if you would like a new one.', preparing: 'Your quote is accepted. Tony is preparing the agreement and will let you know when it is ready to sign.', offline: 'Online payment is not available right now. Tony will contact you about the deposit.'
      },
      quote: function (n) { return 'Quote no. ' + n; }, req: function (n) { return 'Request no. ' + n; }, book: function (n) { return 'Booking no. ' + n; }, until: 'Valid until', total: 'Total', deposit: 'Deposit', due: 'Balance due', subtotal: 'Subtotal',
      working: 'Working…', accept: 'Accept this quote', decline: 'Decline', declineAsk: 'Tell Tony why (optional)', declineGo: 'Decline the quote', keep: 'Keep the quote',
      guests: 'guests', from: 'from', to: 'to', at: 'at',
      agree: 'Agreement', readAll: 'Read the agreement', signName: 'Type your full name to sign', signOk: 'I have read this agreement and I agree to it.', sign: 'Sign the agreement', signed: function (n, d) { return 'Signed by ' + n + ' on ' + d; }, print: 'Print or save',
      pay: function (m) { return 'Pay the ' + m + ' deposit'; }, payBal: function (m) { return 'Pay the balance of ' + m; }, paid: 'Paid', left: 'Remaining', balOn: function (d) { return 'due ' + d; }, payments: 'Payments',
      kind: { deposit: 'Deposit', balance: 'Balance', refund: 'Refund', other: 'Payment' }, ps: { pending: 'Started', succeeded: 'Paid', failed: 'Did not go through', refunded: 'Refunded', cancelled: 'Cancelled' },
      policy: 'Cancellation policy', details: 'Event details', food: 'Menu', diet: 'Allergies and dietary needs', note: 'Your note',
      msgs: 'Messages', msgNone: 'No messages yet. Ask Tony anything about your event.', msgTo: 'Message to Tony', msgSend: 'Send', you: 'You', tony: 'TC Tacos',
      prefs: 'How we reach you', prefsBody: 'Payment receipts and changes to a confirmed booking always reach you by email.', email: 'Email', sms: 'Text', saved: 'Saved.', prefLang: 'Language for our messages',
      topics: { requests: 'My requests', quotes: 'Quotes', bookings: 'Bookings', payments: 'Payments', messages: 'Messages from Tony', reminders: 'Event reminders', marketing: 'News and offers' },
      demoStamp: 'DEMO: not a real agreement. Invented people and events, for demonstration only.', demoTag: 'Demo', demoBar: 'Demo page with invented people and events. No real money or messages.',
      dpTitle: 'Demo payment', dpBody: 'This page stands in for the card payment page. No card is asked for and no money moves.', dpOk: 'Simulate a successful payment', dpBad: 'Simulate a declined card', dpBack: 'Go back without paying',
      held: function (t) { return 'Your date is held for you until ' + t + '. Sign and pay the deposit to lock it in.'; }, heldGone: 'Your hold ran out, but you can still pay while a truck is free that day.',
      okTitle: 'Your date is reserved', okBody: 'We have your deposit. Everything about your event is on this page.', okBal: 'Payment received', okWait: 'We are confirming your payment. This usually takes a few seconds.', okReview: 'We have your payment. Tony will confirm the last details with you shortly.', okSlow: 'Your payment is still being confirmed. You can close this page; we will email you.', badTitle: 'The payment did not go through', badBody: 'You were not charged. You can try again.', back: 'Back to my event'
    },
    es: {
      hello: function (n) { return 'Hola, ' + n; }, sub: 'Tus eventos con TC Tacos, en un solo lugar.', out: 'Cerrar sesión', loading: 'Abriendo tu página…',
      inTitle: 'Abre la página de tu evento', inBody: 'Usa el enlace privado de tu correo. ¿Lo perdiste? Escribe tu correo y te enviamos uno nuevo.', inEmail: 'Correo', inSend: 'Enviarme un enlace nuevo', inSent: 'Si ese correo está en nuestros registros, ya va en camino un enlace privado nuevo.', inBad: 'Ese enlace venció o fue reemplazado. Pide uno nuevo aquí abajo.', inPlan: '¿Planeas otro evento?', inPlanLink: 'Empieza aquí',
      err: 'No funcionó. Intenta de nuevo, por favor.', offline: 'No podemos conectar con nuestro sistema en este momento. Intenta en un minuto.', retry: 'Intentar de nuevo',
      now: 'Tu siguiente paso', events: { wedding: 'Boda', birthday: 'Cumpleaños', graduation: 'Graduación', corporate: 'Evento de empresa', private: 'Celebración privada', other: 'Evento' },
      st: { waiting: 'Esperando a Tony', quote: 'Cotización lista', sign: 'Acuerdo por firmar', deposit: 'Falta el depósito', review: 'Tony lo está revisando', confirmed: 'Apartada', completed: 'Terminado', cancelled: 'Cancelado', closed: 'Cerrada', expired: 'Cotización vencida', declined: 'Cotización rechazada', preparing: 'Acuerdo en camino' },
      step: ['Solicitud', 'Cotización', 'Acuerdo', 'Depósito', 'Apartada'],
      d: {
        waiting: 'Tony está revisando tu solicitud y te enviará la cotización.', quote: 'Revisa tu cotización y acéptala cuando esté bien.', sign: 'Lee y firma el acuerdo, y luego paga el depósito para apartar tu fecha.', deposit: 'Paga el depósito para apartar tu fecha. Te guardamos un tráiler por un tiempo corto.',
        review: 'Ya tenemos tu pago. Tony está confirmando los últimos detalles contigo.', confirmed: 'Tu fecha está apartada. Ahí nos vemos.', completed: 'Gracias por invitarnos.', cancelled: 'Esta reserva se canceló. Escríbenos si tienes preguntas.', closed: 'Esta solicitud está cerrada. Escríbenos si quieres reabrirla.',
        expired: 'Esta cotización ya pasó su fecha. Escríbele a Tony y la puede actualizar.', declined: 'Rechazaste esta cotización. Escríbele a Tony si quieres una nueva.', preparing: 'Tu cotización está aceptada. Tony prepara el acuerdo y te avisará cuando esté listo para firmar.', offline: 'El pago en línea no está disponible en este momento. Tony te contactará sobre el depósito.'
      },
      quote: function (n) { return 'Cotización n.º ' + n; }, req: function (n) { return 'Solicitud n.º ' + n; }, book: function (n) { return 'Reserva n.º ' + n; }, until: 'Válida hasta', total: 'Total', deposit: 'Depósito', due: 'Saldo a pagar', subtotal: 'Subtotal',
      working: 'Un momento…', accept: 'Aceptar esta cotización', decline: 'Rechazar', declineAsk: 'Dile a Tony por qué (opcional)', declineGo: 'Rechazar la cotización', keep: 'Conservar la cotización',
      guests: 'invitados', from: 'de', to: 'a', at: 'a las',
      agree: 'Acuerdo', readAll: 'Leer el acuerdo', signName: 'Escribe tu nombre completo para firmar', signOk: 'Leí este acuerdo y estoy de acuerdo.', sign: 'Firmar el acuerdo', signed: function (n, d) { return 'Firmado por ' + n + ' el ' + d; }, print: 'Imprimir o guardar',
      pay: function (m) { return 'Pagar el depósito de ' + m; }, payBal: function (m) { return 'Pagar el saldo de ' + m; }, paid: 'Pagado', left: 'Falta', balOn: function (d) { return 'vence el ' + d; }, payments: 'Pagos',
      kind: { deposit: 'Depósito', balance: 'Saldo', refund: 'Reembolso', other: 'Pago' }, ps: { pending: 'Iniciado', succeeded: 'Pagado', failed: 'No se completó', refunded: 'Reembolsado', cancelled: 'Cancelado' },
      policy: 'Política de cancelación', details: 'Detalles del evento', food: 'Menú', diet: 'Alergias y necesidades alimenticias', note: 'Tu nota',
      msgs: 'Mensajes', msgNone: 'Aún no hay mensajes. Pregúntale a Tony lo que quieras sobre tu evento.', msgTo: 'Mensaje para Tony', msgSend: 'Enviar', you: 'Tú', tony: 'TC Tacos',
      prefs: 'Cómo te contactamos', prefsBody: 'Los recibos de pago y los cambios a una reserva confirmada siempre te llegan por correo.', email: 'Correo', sms: 'Mensaje de texto', saved: 'Guardado.', prefLang: 'Idioma de nuestros mensajes',
      topics: { requests: 'Mis solicitudes', quotes: 'Cotizaciones', bookings: 'Reservas', payments: 'Pagos', messages: 'Mensajes de Tony', reminders: 'Recordatorios del evento', marketing: 'Noticias y ofertas' },
      demoStamp: 'DEMO: no es un acuerdo real. Personas y eventos inventados, solo para demostración.', demoTag: 'Demo', demoBar: 'Página de demostración con personas y eventos inventados. Sin dinero ni mensajes reales.',
      dpTitle: 'Pago de demostración', dpBody: 'Esta página ocupa el lugar de la página de pago con tarjeta. No se pide tarjeta y no se mueve dinero.', dpOk: 'Simular un pago exitoso', dpBad: 'Simular una tarjeta rechazada', dpBack: 'Volver sin pagar',
      held: function (t) { return 'Tu fecha está apartada para ti hasta las ' + t + '. Firma y paga el depósito para asegurarla.'; }, heldGone: 'Tu apartado venció, pero todavía puedes pagar mientras haya un camión libre ese día.',
      okTitle: 'Tu fecha está apartada', okBody: 'Ya tenemos tu depósito. Todo sobre tu evento está en esta página.', okBal: 'Pago recibido', okWait: 'Estamos confirmando tu pago. Normalmente toma unos segundos.', okReview: 'Ya tenemos tu pago. Tony confirmará los últimos detalles contigo en breve.', okSlow: 'Tu pago todavía se está confirmando. Puedes cerrar esta página; te avisaremos por correo.', badTitle: 'El pago no se completó', badBody: 'No se te cobró. Puedes intentar de nuevo.', back: 'Volver a mi evento'
    }
  };
  function lang() { return document.documentElement.lang === 'es' ? 'es' : 'en'; }
  function u() { return UI[lang()]; }
  function tx(o) { return o ? (o[lang()] || o.en || '') : ''; }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function add(p) { for (var i = 1; i < arguments.length; i++) if (arguments[i]) p.appendChild(arguments[i]); return p; }
  function money(c) { return window.TCContent.money(c / 100); }
  var TZ = 'America/Los_Angeles';
  function f(opts, d) { return new Intl.DateTimeFormat(lang() === 'es' ? 'es-US' : 'en-US', opts).format(d); }
  function day(iso) { var s = f({ timeZone: 'UTC', weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }, new Date(iso.slice(0, 10) + 'T00:00:00Z')); return s.charAt(0).toUpperCase() + s.slice(1); }
  function shortDay(iso) { return f({ timeZone: 'UTC', month: 'short', day: 'numeric', year: 'numeric' }, new Date(iso.slice(0, 10) + 'T00:00:00Z')); }
  function when(ts) { return f({ timeZone: TZ, month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }, new Date(ts)); }
  function time(ts) { return f({ timeZone: TZ, hour: 'numeric', minute: '2-digit' }, new Date(ts)); }
  function clock(t) { return f({ timeZone: 'UTC', hour: 'numeric', minute: '2-digit' }, new Date('2027-01-01T' + t.slice(0, 5) + ':00Z')); }

  var data = null, view = 'loading', notice = null, busy = false, openQuote = null, declining = null, draft = '', linkMsg = null;

  function api(path, body, method) {
    var o = { method: method || (body ? 'POST' : 'GET'), headers: {}, credentials: 'same-origin' };
    if (body) { o.headers['content-type'] = 'application/json'; o.body = JSON.stringify(body); }
    return fetch(path, o).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (d) {
        if (!r.ok) { var e = new Error(d.error ? d.error.message : 'HTTP ' + r.status); e.status = r.status; e.info = d.error || {}; throw e; }
        return d;
      });
    });
  }
  function load(quiet) {
    if (!quiet) { view = 'loading'; draw(); }
    return api('/api/portal').then(function (d) { data = d; view = 'home'; draw(); return d; }).catch(function (e) {
      view = e.status === 401 || e.status === 403 ? 'signin' : 'offline'; draw();
    });
  }
  /** Run an action once, then show the fresh state. */
  function act(promise, after) {
    if (busy) return; busy = true; notice = null; root.setAttribute('aria-busy', 'true');
    var w = el('p', 'pt-working', u().working); w.setAttribute('role', 'status'); root.appendChild(w);
    promise().then(function (r) { busy = false; root.removeAttribute('aria-busy'); return after ? after(r) : load(true); }).catch(function (e) {
      busy = false; root.removeAttribute('aria-busy');
      if (e.status === 401) { view = 'signin'; draw(); return; }
      notice = e.status && e.status < 500 && e.info.message ? translate(e.info) : u().err;
      load(true).then(function () { var n = root.querySelector('.fl-alert'); if (n) n.scrollIntoView({ block: 'center' }); });
    });
  }
  /* The server's reasons, in the visitor's language */
  var WHY = {
    date_full: ['That date just filled up. Send Tony a message and he will find another one with you.', 'Esa fecha se acaba de llenar. Escríbele a Tony y buscará otra contigo.'],
    date_closed: ['That date is no longer available. Send Tony a message and he will find another one with you.', 'Esa fecha ya no está disponible. Escríbele a Tony y buscará otra contigo.'],
    agreement_changed: ['The agreement was updated. Please read the new version.', 'El acuerdo se actualizó. Lee la nueva versión, por favor.'],
    agreement_required: ['Please sign the agreement first.', 'Primero firma el acuerdo, por favor.'],
    quote_expired: ['This quote is past its date. Send Tony a message and he can update it.', 'Esta cotización ya venció. Escríbele a Tony y la puede actualizar.'],
    provider_unavailable: ['Online payment is not available right now. Tony will contact you.', 'El pago en línea no está disponible en este momento. Tony te contactará.'],
    too_many_requests: ['Too many tries. Please wait a few minutes.', 'Demasiados intentos. Espera unos minutos.']
  };
  function translate(info) { var w = WHY[info.reason]; return w ? w[lang() === 'es' ? 1 : 0] : lang() === 'es' ? u().err : info.message; }

  /* ── One event = its request, quote, booking and papers ── */
  function events() {
    var list = [], usedB = {}, usedQ = {};
    data.requests.forEach(function (r) {
      var b = data.bookings.filter(function (x) { return x.requestId === r.id; })[0] || null;
      var q = data.quotes.filter(function (x) { return x.requestId === r.id; })[0] || null;
      if (b) usedB[b.id] = 1; if (q) usedQ[q.id] = 1;
      list.push(make(r, q, b));
    });
    data.bookings.forEach(function (b) { if (!usedB[b.id]) list.push(make(null, null, b)); });
    data.quotes.forEach(function (q) { if (!usedQ[q.id] && !q.requestId) list.push(make(null, q, null)); });
    var rank = { quote: 0, sign: 0, deposit: 0, review: 1, confirmed: 2, waiting: 2, preparing: 2, expired: 3, declined: 4, completed: 5, cancelled: 6, closed: 6 };
    return list.sort(function (x, y) { return rank[x.state] - rank[y.state] || String(x.date).localeCompare(String(y.date)); });
  }
  function make(r, q, b) {
    var s = 'waiting', at = 0, c = b ? data.contracts.filter(function (x) { return x.bookingId === b.id && x.status !== 'void'; }).pop() : null;
    if (b) {
      at = b.status === 'confirmed' || b.status === 'completed' ? 5 : 2;
      s = b.status === 'confirmed' ? 'confirmed' : b.status === 'completed' ? 'completed' : b.status === 'cancelled' ? 'cancelled'
        : b.depositBlocker === 'agreement_required' ? 'sign' : b.depositBlocker === 'agreement_not_ready' ? 'preparing' : b.depositBlocker === null ? 'deposit' : 'review';
      if (s === 'deposit') at = 3; if (s === 'review') at = 4;
    } else if (q && q.status === 'sent') { s = q.expired ? 'expired' : 'quote'; at = 1; }
    else if (q && q.status === 'expired') s = 'expired';
    else if (r && r.status === 'closed') s = 'closed';
    else if (q && q.status === 'declined') { s = 'declined'; at = 1; }
    var x = b || q || r;
    return { r: r, q: q, b: b, c: c, state: s, at: at, date: x.eventDate, type: x.eventType, guests: x.guests, id: (b || q || r).id, key: (r || b || q).id };
  }

  /* ── Screens ───────────────────────────────────────── */
  function button(label, cls, fn) { var b = el('button', 'btn ' + cls, label); b.type = 'button'; b.addEventListener('click', fn); return b; }
  function alertBox(text) { var a = el('div', 'fl-alert'); a.setAttribute('role', 'alert'); a.appendChild(el('p', null, text)); return a; }
  function draw() {
    var h = location.hash;
    root.innerHTML = '';
    root.setAttribute('data-view', view);
    if (data && data.environment === 'demo' && view === 'home') { var bar = el('p', 'pt-demo'); add(bar, el('strong', null, u().demoTag), el('span', null, ' ' + u().demoBar)); root.appendChild(bar); }
    if (view === 'loading') { var l = el('p', 'pt-loading', u().loading); l.setAttribute('role', 'status'); root.appendChild(l); return; }
    if (view === 'offline') { add(root, add(el('div', 'pt-card'), el('h1', 'fl-title', u().offline), button(u().retry, 'btn-primary', function () { load(); }))); return; }
    if (view === 'signin') { signin(); return; }
    var pay = /^#\/(pay|paid)\/([0-9a-f-]{36})$/.exec(h);
    if (pay) { (pay[1] === 'pay' ? demoPay : paidPage)(pay[2]); return; }
    home();
  }
  function signin() {
    var card = el('div', 'pt-card pt-signin');
    var t = el('h1', 'fl-title', u().inTitle);
    add(card, t, linkMsg === 'bad' ? alertBox(u().inBad) : null, el('p', null, u().inBody));
    var form = el('form', 'fl-form'), w = el('div', 'fl-field is-wide'), lb = el('label', 'fl-label', u().inEmail), i = el('input', 'fl-input');
    lb.htmlFor = 'pt-email'; i.id = 'pt-email'; i.type = 'email'; i.required = true; i.autocomplete = 'email'; i.maxLength = 200;
    var s = el('button', 'btn btn-primary', u().inSend); s.type = 'submit';
    add(form, add(w, lb, i), add(el('p', 'cal-actions'), s));
    var msg = el('p', 'pt-status', linkMsg === 'sent' ? u().inSent : ''); msg.setAttribute('role', 'status'); form.appendChild(msg);
    form.addEventListener('submit', function (e) {
      e.preventDefault(); s.disabled = true;
      api('/api/portal/request-link', { email: i.value.trim() }).then(function () { linkMsg = 'sent'; s.disabled = false; msg.textContent = u().inSent; })
        .catch(function (x) { s.disabled = false; msg.textContent = x.info && x.info.reason ? translate(x.info) : u().err; });
    });
    card.appendChild(form);
    var p = el('p', 'fl-hint', u().inPlan + ' '), a = el('a', null, u().inPlanLink); a.href = '/book'; p.appendChild(a); card.appendChild(p);
    root.appendChild(card);
  }

  function home() {
    var head = el('header', 'pt-head');
    var name = data.customer.fullName.split(' ')[0];
    add(head, add(el('div'), el('h1', 'pt-title', u().hello(name)), el('p', null, u().sub)), button(u().out, 'btn-ghost-dark', function () { act(function () { return api('/api/auth/logout', {}); }, function () { data = null; view = 'signin'; linkMsg = null; draw(); }); }));
    root.appendChild(head);
    if (notice) root.appendChild(alertBox(notice));
    var want = (/^#\/booking\/([0-9a-f-]{36})$/.exec(location.hash) || [])[1];
    events().forEach(function (e, i) { root.appendChild(eventCard(e, want ? e.b && e.b.id === want : i === 0)); });
    root.appendChild(messages());
    root.appendChild(prefs());
  }

  function eventCard(e, open) {
    var card = el('article', 'pt-card pt-event is-' + e.state);
    var id = 'ev-' + e.key; card.setAttribute('aria-labelledby', id);
    var top = el('div', 'pt-event-top');
    var h = el('h2', 'pt-event-date', e.date ? day(e.date) : u().events.other); h.id = id;
    add(top, add(el('div'), el('p', 'pt-no', e.b ? u().book(e.b.no) : e.q ? u().quote(e.q.no) : u().req(e.r.no)), h,
      el('p', 'pt-event-sub', [u().events[e.type] || u().events.other, e.guests ? e.guests + ' ' + u().guests : null, e.b && e.b.startsAt ? time(e.b.startsAt) : e.r && e.r.startTime ? clock(e.r.startTime) : null].filter(Boolean).join(' · '))),
    el('span', 'pt-badge', u().st[e.state]));
    card.appendChild(top);
    if (['cancelled', 'closed', 'declined', 'completed'].indexOf(e.state) < 0) {
      var ol = el('ol', 'pt-track');
      u().step.forEach(function (s, i) { var li = el('li', i < e.at ? 'is-done' : i === e.at ? 'is-now' : '', s); if (i === e.at) li.setAttribute('aria-current', 'step'); ol.appendChild(li); });
      card.appendChild(ol);
    }
    card.appendChild(el('p', 'pt-say', e.state === 'deposit' && !e.b.payOnline ? u().d.offline : u().d[e.state]));
    if (e.b && e.b.instant && (e.state === 'sign' || e.state === 'deposit')) card.appendChild(el('p', 'pt-held', e.b.heldUntil ? u().held(time(e.b.heldUntil)) : u().heldGone));
    if (e.q && ['quote', 'expired'].indexOf(e.state) >= 0) card.appendChild(quote(e.q, e.state === 'quote'));
    if (e.state === 'sign') card.appendChild(agreement(e.c));
    if (e.b && e.state === 'deposit' && e.b.payOnline) card.appendChild(add(el('p', 'cal-actions'), button(u().pay(money(Math.max(0, e.b.depositCents - e.b.paidCents))), 'btn-primary btn-lg', function () { pay(e.b.id, 'deposit'); })));
    if (e.b && e.b.totalCents !== null && e.b.status !== 'cancelled') card.appendChild(sums(e.b));
    if (e.b && e.b.status === 'confirmed' && e.b.balanceCents > 0 && e.b.payOnline) card.appendChild(add(el('p', 'cal-actions'), button(u().payBal(money(e.b.balanceCents)), 'btn-ghost-dark', function () { pay(e.b.id, 'balance'); })));
    var more = el('details', 'pt-more'); if (open && !e.b && !e.q) more.open = true;
    more.appendChild(el('summary', null, u().details));
    more.appendChild(facts(e));
    card.appendChild(more);
    if (e.q && e.b) card.appendChild(fold(u().quote(e.q.no), quote(e.q, false)));
    if (e.c && e.c.status === 'signed') card.appendChild(fold(u().agree, paper(e.c)));
    var ps = e.b ? data.payments.filter(function (p) { return p.bookingId === e.b.id && p.status !== 'pending'; }) : [];
    if (ps.length) {
      var ul = el('ul', 'pt-pays');
      ps.forEach(function (p) { add(ul, add(el('li'), el('span', null, (u().kind[p.kind] || u().kind.other) + ' · ' + when(p.paidAt || p.createdAt)), el('span', null, (p.kind === 'refund' ? '−' : '') + money(p.amountCents) + ' · ' + u().ps[p.kind === 'refund' && p.status === 'succeeded' ? 'refunded' : p.status]))); });
      card.appendChild(fold(u().payments, ul));
    }
    if (e.b && data.cancellationPolicy) card.appendChild(fold(u().policy, el('p', 'pt-paper', tx(data.cancellationPolicy))));
    return card;
  }
  function fold(title, node) { return add(el('details', 'pt-more'), el('summary', null, title), node); }
  function facts(e) {
    var x = e.b || e.q || {}, r = e.r || {}, dl = el('dl', 'tk-rows');
    function row(k, v) { if (v) add(dl, add(el('div'), el('dt', null, k), el('dd', null, v))); }
    row(lang() === 'es' ? 'Lugar' : 'Place', [x.venueName, x.address || r.address, x.city || r.city].filter(Boolean).join(', '));
    row(lang() === 'es' ? 'Horario' : 'Time', x.startsAt ? time(x.startsAt) + (x.endsAt ? ' – ' + time(x.endsAt) : '') : r.startTime ? clock(r.startTime) : '');
    var s = r.selections || {};
    row(u().food, (s.menuItems || []).concat(s.addOns || []).map(tx).join(', '));
    row(u().diet, r.dietary); row(u().note, r.message);
    return dl;
  }
  function sums(b) {
    var d = el('dl', 'pt-sums');
    function c(k, v, n) { add(d, add(el('div'), el('dt', null, k), add(el('dd'), el('strong', null, v), n ? el('span', null, n) : null))); }
    c(u().total, money(b.totalCents)); c(u().paid, money(b.paidCents)); c(u().left, money(b.balanceCents), b.balanceCents > 0 && b.balanceDueOn ? u().balOn(shortDay(b.balanceDueOn)) : '');
    return d;
  }
  function quote(q, actions) {
    var box = el('div', 'pt-quote');
    if (q.message) box.appendChild(el('p', 'pt-quote-msg', q.message));
    var ul = el('ul', 'tk-lines');
    q.lines.forEach(function (l) {
      var parts = String(l.description).split(' / ');
      add(ul, add(el('li'), el('span', null, (parts.length === 2 ? parts[lang() === 'es' ? 1 : 0] : l.description) + (l.quantity > 1 ? ' × ' + l.quantity : '')), el('span', null, (l.kind === 'discount' ? '−' : '') + money(l.lineTotalCents))));
    });
    box.appendChild(ul);
    add(box, add(el('p', 'tk-total'), el('span', null, u().total), el('strong', null, money(q.totalCents))),
      add(el('p', 'tk-dep'), el('span', null, u().deposit), el('span', null, money(q.depositCents))));
    if (q.validUntil && actions) box.appendChild(el('p', 'tk-note', u().until + ' ' + when(q.validUntil)));
    if (!actions) return box;
    if (declining === q.id) {
      var t = el('textarea', 'fl-input'); t.rows = 2; t.maxLength = 500; t.id = 'dq-' + q.id; var lb = el('label', 'fl-label', u().declineAsk); lb.htmlFor = t.id;
      add(box, add(el('div', 'fl-field is-wide'), lb, t), add(el('p', 'cal-actions'), button(u().declineGo, 'btn-primary', function () { act(function () { return api('/api/portal/quote', { id: q.id, action: 'decline', reason: t.value.trim() }); }, function () { declining = null; return load(true); }); }),
        button(u().keep, 'btn-ghost-dark', function () { declining = null; draw(); })));
    } else {
      box.appendChild(add(el('p', 'cal-actions'), button(u().accept, 'btn-primary btn-lg', function () { track('quote_accept', {}); act(function () { return api('/api/portal/quote', { id: q.id, action: 'accept' }); }); }),
        button(u().decline, 'btn-ghost-dark', function () { declining = q.id; draw(); var x = document.getElementById('dq-' + q.id); if (x) x.focus(); })));
    }
    return box;
  }
  function paper(c) {
    var w = el('div', 'pt-agree'), p = el('div', 'pt-paper'); p.tabIndex = 0; p.setAttribute('role', 'region'); p.setAttribute('aria-label', c.title);
    if (data && data.environment === 'demo') p.appendChild(el('p', 'pt-stamp', u().demoStamp));   // also on paper, so a printed copy can never pass for a real agreement
    add(p, el('h3', null, c.title), el('p', null, c.body)); w.appendChild(p);
    if (c.status === 'signed') w.appendChild(el('p', 'tk-note', u().signed(c.signerName, when(c.signedAt))));
    return w;
  }
  function agreement(c) {
    var w = paper(c), form = el('form', 'fl-form'), fd = el('div', 'fl-field is-wide'), i = el('input', 'fl-input'), lb = el('label', 'fl-label', u().signName);
    i.id = 'sg-' + c.id; i.maxLength = 120; i.required = true; i.minLength = 3; i.autocomplete = 'name'; lb.htmlFor = i.id;
    var ck = el('label', 'fl-check'), x = el('input'); x.type = 'checkbox'; x.required = true; add(ck, x, el('span', null, u().signOk));
    var s = el('button', 'btn btn-primary btn-lg', u().sign); s.type = 'submit';
    add(form, add(fd, lb, i), ck, add(el('p', 'cal-actions'), s));
    form.addEventListener('submit', function (e) { e.preventDefault(); act(function () { return api('/api/portal/agreement', { id: c.id, name: i.value.trim(), agree: x.checked, sha256: c.sha256 }); }); });
    w.appendChild(form);
    return w;
  }
  function pay(bookingId, kind) {
    track('payment_start', { kind: kind });
    act(function () { return api('/api/portal/checkout', { bookingId: bookingId, kind: kind, language: lang() }); }, function (r) {
      if (r.url.charAt(0) === '/') { show(r.url.split('#')[1]); return load(true); }
      location.href = r.url;
    });
  }

  /* ── Paying ────────────────────────────────────────── */
  function payment(id) { return data.payments.filter(function (p) { return p.id === id; })[0]; }
  /* Change the address without a hashchange: the page draws once, after the new data arrives. */
  function show(path) { history.pushState(null, '', '#' + path); }
  function leave(p) { location.hash = p ? '#/booking/' + p.bookingId : '#/'; load(true); }
  function demoPay(id) {
    var p = payment(id);
    if (!p || data.environment !== 'demo') { leave(); return; }
    if (p.status !== 'pending') { location.hash = '#/paid/' + id; draw(); return; }
    var c = el('div', 'pt-card pt-pay');
    var t = el('h1', 'fl-title', u().dpTitle); t.tabIndex = -1;
    function finish(o) { act(function () { return api('/api/demo/checkout', { paymentId: id, outcome: o }); }, function () { show('/paid/' + id); return load(true); }); }
    add(c, el('span', 'pt-badge', u().demoTag), t, el('p', null, u().dpBody), add(el('p', 'tk-total'), el('span', null, u().kind[p.kind]), el('strong', null, money(p.amountCents))),
      add(el('p', 'cal-actions'), button(u().dpOk, 'btn-primary btn-lg', function () { finish('succeeded'); }), button(u().dpBad, 'btn-ghost-dark', function () { finish('failed'); })),
      add(el('p'), button(u().dpBack, 'pt-link', function () { leave(p); })));
    root.appendChild(c); t.focus({ preventScroll: true });
  }
  var tries = 0;
  function paidPage(id) {
    var p = payment(id), b = p && data.bookings.filter(function (x) { return x.id === p.bookingId; })[0];
    if (!p) { leave(); return; }
    var c = el('div', 'pt-card pt-pay'), good = p.status === 'succeeded' || p.status === 'refunded', t;
    if (p.status === 'pending') {
      t = el('h1', 'fl-title', tries < 10 ? u().okWait : u().okSlow);
      if (tries < 10) { tries++; setTimeout(function () { if (location.hash.indexOf(id) > 0) load(true); }, 2500); }
    } else if (!good) t = el('h1', 'fl-title', u().badTitle);
    else t = el('h1', 'fl-title', p.kind === 'balance' ? u().okBal : b && b.status === 'confirmed' ? u().okTitle : u().okBal);
    t.tabIndex = -1; t.setAttribute('role', 'status');
    add(c, t, p.status === 'pending' ? null : el('p', null, !good ? u().badBody : p.kind === 'balance' ? money(p.amountCents) : b && b.status === 'confirmed' ? u().okBody : u().okReview));
    if (good && b) c.appendChild(el('p', 'pt-event-date', day(b.eventDate)));
    c.appendChild(add(el('p', 'cal-actions'), button(u().back, 'btn-primary', function () { leave(p); })));
    root.appendChild(c); t.focus({ preventScroll: true });
  }

  /* ── Messages and preferences ──────────────────────── */
  function messages() {
    var s = el('section', 'pt-card'); s.id = 'messages';
    var h = el('h2', 'pt-h2', u().msgs); s.appendChild(h);
    var log = el('ol', 'pt-log');
    if (!data.messages.length) s.appendChild(el('p', 'fl-hint', u().msgNone));
    data.messages.forEach(function (m) { var mine = m.direction === 'inbound'; add(log, add(el('li', mine ? 'is-mine' : ''), el('p', 'pt-who', (mine ? u().you : u().tony) + ' · ' + when(m.at)), el('p', 'pt-msg', m.body))); });
    s.appendChild(log);
    var form = el('form', 'fl-form'), t = el('textarea', 'fl-input'), lb = el('label', 'fl-label', u().msgTo); t.id = 'pt-msg'; t.rows = 2; t.maxLength = 4000; t.required = true; t.value = draft; lb.htmlFor = t.id;
    t.addEventListener('input', function () { draft = t.value; });
    var b = el('button', 'btn btn-primary', u().msgSend); b.type = 'submit';
    add(form, add(el('div', 'fl-field is-wide'), lb, t), add(el('p', 'cal-actions'), b));
    form.addEventListener('submit', function (e) { e.preventDefault(); if (!t.value.trim()) return; act(function () { return api('/api/portal/messages', { body: t.value.trim() }); }, function () { draft = ''; return load(true); }); });
    s.appendChild(form);
    setTimeout(function () { log.scrollTop = log.scrollHeight; }, 0);
    return s;
  }
  function prefs() {
    var d = el('details', 'pt-card pt-prefs'); d.open = prefs.open; d.addEventListener('toggle', function () { prefs.open = d.open; });
    d.appendChild(el('summary', 'pt-h2', u().prefs)); d.appendChild(el('p', 'fl-hint', u().prefsBody));
    var ok = el('p', 'pt-status'); ok.setAttribute('role', 'status');
    function save(body) { ok.textContent = ''; api('/api/portal/preferences', body, 'PATCH').then(function () { ok.textContent = u().saved; }).catch(function () { ok.textContent = u().err; }); }
    var t = el('table', 'pt-table'), hr = el('tr'); add(hr, el('td'), th(u().email, 'col'), th(u().sms, 'col')); add(t, add(el('thead'), hr));
    function th(x, scope) { var e = el('th', null, x); e.scope = scope; return e; }
    var tb = el('tbody');
    Object.keys(u().topics).forEach(function (topic) {
      var tr = el('tr'); tr.appendChild(th(u().topics[topic], 'row'));
      ['email', 'sms'].forEach(function (ch) {
        var p = data.preferences.filter(function (x) { return x.topic === topic && x.channel === ch; })[0], i = el('input'); i.type = 'checkbox'; i.checked = p.enabled; i.setAttribute('aria-label', u().topics[topic] + ', ' + u()[ch]);
        i.addEventListener('change', function () { p.enabled = i.checked; save({ preferences: [{ topic: topic, channel: ch, enabled: i.checked }] }); });
        tr.appendChild(add(el('td'), i));
      });
      tb.appendChild(tr);
    });
    t.appendChild(tb); d.appendChild(t);
    var w = el('div', 'fl-field'), lb = el('label', 'fl-label', u().prefLang), s = el('select', 'fl-input'); s.id = 'pt-lang'; lb.htmlFor = s.id;
    [['en', 'English'], ['es', 'Español']].forEach(function (o) { var x = el('option', null, o[1]); x.value = o[0]; s.appendChild(x); }); s.value = data.customer.language;
    s.addEventListener('change', function () { data.customer.language = s.value; save({ language: s.value }); });
    add(d, add(w, lb, s), ok);
    return d;
  }

  /* ── Start ─────────────────────────────────────────── */
  document.addEventListener('tc:lang', function () { draw(); });
  window.addEventListener('hashchange', function () { if (/^#t=/.test(location.hash)) start(); else if (view === 'home' && /^#\//.test(location.hash)) draw(); });
  function start() {
    var token = (/^#t=([\w-]+)$/.exec(location.hash) || [])[1];
    if (!token) { load(); return; }
    history.replaceState(null, '', location.pathname);               // the token never stays in the address bar
    view = 'loading'; draw();
    api('/api/portal/link', { token: token }).then(function () { return load(true); }).then(function () {
      var saved = null; try { saved = localStorage.getItem('tc-lang'); } catch (e) {}
      if (!saved && data && data.customer.language === 'es') { var b = document.querySelector('.lang-btn[data-lang="es"]'); if (b) b.click(); }
    }).catch(function (e) { linkMsg = e.status === 401 ? 'bad' : null; load(true); });
  }
  start();
})();
