/* ============================================================
   TC TACOS MANAGER   manager/app.js
   Frame, sign-in, navigation and daily work: home, calendar,
   requests, quotes, bookings, payments, messages, crew.
   Settings screens are in settings.js. Every screen reads and
   writes the shared database through the API; the server checks
   every permission again.
   ============================================================ */
(function () {
  'use strict';
  const { t, h, api, act, dialog, form, toast, says, signIn, mustChange, passwordForm, langSwitch, brand, money, day, time, clock, stamp, today, addDays, partsAt, cap, fmt, noon, DAYS, lang } = window.TCM;
  const root = document.getElementById('app');
  let me = null, env = null, counts = {}, drawing = 0, main;

  // ---------------------------------------------------------- shared wording
  const KIND = () => ({ wedding: t('Wedding'), birthday: t('Birthday'), graduation: t('Graduation'), corporate: t('Company event'), private: t('Private celebration'), other: t('Other event') });
  const REQ = () => ({ received: [t('New'), 'hot'], in_review: [t('Preparing quote'), 'hot'], quoted: [t('Quote sent'), ''], booked: [t('Booked'), 'go'], closed: [t('Closed'), ''] });
  const BOOK = () => ({ pending_review: [t('Waiting for customer'), 'hot'], confirmed: [t('Confirmed'), 'go'], completed: [t('Completed'), ''], cancelled: [t('Cancelled'), ''] });
  const QUOTE = () => ({ draft: [t('Draft'), ''], sent: [t('Sent'), 'hot'], accepted: [t('Accepted'), 'go'], declined: [t('Declined'), ''], expired: [t('Expired'), ''], superseded: [t('Replaced'), ''] });
  const PAY = () => ({ pending: [t('Waiting'), 'hot'], succeeded: [t('Paid'), 'go'], failed: [t('Failed'), 'hot'], refunded: [t('Refunded'), ''], cancelled: [t('Cancelled'), ''] });
  const PAYKIND = () => ({ deposit: t('Deposit'), balance: t('Balance'), refund: t('Refund') });
  const METHOD = () => ({ cash: t('Cash'), check: t('Check'), transfer: t('Bank transfer'), card: t('Card'), paypal: 'PayPal', other: t('Other') });
  const STATUS = () => ({ accepting: t('Open for bookings'), approval_required: t('Open, every date needs approval'), limited: t('Open, few dates left'), paused: t('Paused'), closed: t('Closed') });
  const BLOCK = () => ({ closed: t('Closed'), blackout: t('Not taking events'), maintenance: t('Truck maintenance'), time_off: t('Day off'), other: t('Not available') });
  const SOURCE = () => ({ website: t('Website'), phone: t('Phone or text'), email: t('Email'), chat: t('Chat'), manager: t('In person') });
  const tag = (pair) => pair && h('span.tag', { class: pair[1] }, pair[0]);
  const options = (o) => Object.entries(o);
  const person = (e) => [e.guests && t('{n} guests', { n: e.guests }), e.city].filter(Boolean).join(' · ');
  const facts = (rows) => h('dl.facts', rows.filter((r) => r && r[1] !== null && r[1] !== undefined && r[1] !== '').map(([k, v]) => h('div', h('dt', k), h('dd', v))));
  const newKey = () => crypto.randomUUID();
  const clean = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== null && v !== undefined && v !== ''));
  const name = (x, f = 'name') => (lang() === 'es' && x[`${f}_es`]) || x[`${f}_en`];
  const item = (href, heading, small, end) => h('li', h(href ? 'a.item' : 'div.item', href ? { href } : {}, h('strong', heading), small && h('small', small), end && h('span.end', end)));
  const list = (items, empty) => (items.length ? h('ul.rows', items) : h('p.empty', empty));
  const card = (heading, ...kids) => h('section.card', heading && h('h2', heading), ...kids);
  const title = (text, ...side) => h('div.title', h('h1', { tabIndex: -1 }, text), side);
  const back = (href, text) => h('a.back', { href }, `‹ ${text}`);
  const bookingRow = (b) => item(`#/bookings/${b.id}`, `${day(b.eventDate)} · ${b.customer}`, [time(b.startsAt), person(b), b.truck && b.truck.name].filter(Boolean).join(' · '), tag(b.attention ? [t('Needs you'), 'hot'] : BOOK()[b.status]));
  const requestRow = (r) => item(`#/requests/${r.id}`, r.customer, [day(r.eventDate), KIND()[r.eventType], person(r)].filter(Boolean).join(' · '), tag(REQ()[r.status]));
  const go = (hash) => { if (location.hash === hash) draw(); else location.hash = hash; };
  const signOut = () => act(t('Sign out'), async () => { await api('auth/logout', 'POST', {}); me = null; boot(); }, { kind: 'quiet small' });
  const switchLang = () => langSwitch(() => { frame(true); draw(true); });
  const filterBar = (links, on) => h('nav.chips', { 'aria-label': t('Filter') }, links.map(([href, label], i) => h('a.chip', { href, 'aria-current': i === on ? 'true' : null }, label)));

  // ---------------------------------------------------------- home
  async function home() {
    const d = await api('manager/home');
    counts = d.counts; frame();
    const open = d.website.requestsEnabled && !['paused', 'closed'].includes(d.website.status);
    return [
      title(t('Hi, {name}', { name: (me.fullName || '').split(' ')[0] })),
      h('div.tiles',
        h('a', { href: '#/requests' }, h('span.big', d.counts.requests), h('span', t('new requests'))), h('a', { href: '#/bookings' }, h('span.big', d.counts.week), h('span', t('events in 7 days'))),
        h('a', { href: '#/messages' }, h('span.big', d.counts.messages), h('span', t('unread messages'))), h('a', { href: '#/bookings' }, h('span.big', d.counts.attention), h('span', t('need a decision')))),
      d.attention.length > 0 && h('section.card.warn', h('h2', t('Needs your decision')), h('ul.rows', d.attention.map((b) => item(`#/bookings/${b.id}`, `${day(b.eventDate)} · ${b.customer}`, t(b.attention))))),
      h('div.cols.two', h('div.cols',
        card(t('Requests to answer'), list(d.requests.map(requestRow), t('Nothing waiting. New requests appear here.'))),
        d.awaiting.length > 0 && card(t('Waiting for the customer'), h('p.hint', t('The quote was accepted. The date is reserved when the deposit is paid.')), h('ul.rows', d.awaiting.map(bookingRow)))),
      h('div.cols',
        h('section.card', { class: open ? 'ok' : 'warn' }, h('h2', t('Website bookings')), h('p.next', d.website.requestsEnabled ? STATUS()[d.website.status] : t('Online requests are off')),
          h('div.row', h('a.btn.small', { href: '#/website', class: open ? 'quiet' : '' }, open ? t('Pause or change') : t('Reopen bookings')))),
        card(t('Coming up'), list(d.upcoming.map(bookingRow), t('No confirmed events yet.'))))),
      h('div.row', h('a.btn.quiet', { href: '#/requests/new' }, t('Add a phone request')), h('a.btn.quiet', { href: '#/calendar' }, t('Open the calendar'))),
    ];
  }

  // ---------------------------------------------------------- calendar
  let calMonth = null, calDay = null;
  const iso = (p) => `${p.year}-${p.month}-${p.day}`;
  const lastMoment = (b) => partsAt(new Date(Date.parse(b.to) - 1000));
  async function calendar() {
    calDay = calDay || today(); calMonth = calMonth || calDay.slice(0, 7);
    const from = `${calMonth}-01`, last = addDays(`${addDays(from, 32).slice(0, 8)}01`, -1);
    const d = await api(`manager/calendar?from=${from}&to=${last}`);
    if (calDay.slice(0, 7) !== calMonth) calDay = from;
    const onDay = (b, x) => x >= iso(partsAt(b.from)) && x <= iso(lastMoment(b));
    const side = h('div.cols', { 'aria-live': 'polite' });
    const move = (n) => { const x = noon(from); x.setUTCMonth(x.getUTCMonth() + n); calMonth = x.toISOString().slice(0, 7); draw(true); };
    const grid = h('div.month', DAYS().map((x) => h('span', x)), Array.from({ length: noon(from).getUTCDay() }, () => h('span')));
    for (const x of d.days) {
      const ev = d.events.filter((e) => e.eventDate === x.date), off = d.blocks.some((b) => b.scope === 'business' && onDay(b, x.date));
      const b = h('button.day', { type: 'button', class: [x.date < d.today && 'past', x.date === d.today && 'today', off && 'closed'].filter(Boolean).join(' '), 'aria-pressed': String(x.date === calDay),
        'aria-label': [day(x.date, true), off ? t('closed') : t('{n} events', { n: ev.length })].join(', '),
        onclick: () => { calDay = x.date; grid.querySelectorAll('.day').forEach((y) => y.setAttribute('aria-pressed', String(y === b))); show(); } },
      h('span', Number(x.date.slice(8))), h('span.lanes', Array.from({ length: Math.max(3, ev.length) }, (_, i) => h('i', { class: ev[i] ? (ev[i].status === 'pending_review' ? 'wait' : 'on') : '' }))));
      grid.append(b);
    }
    const show = () => {
      const ev = d.events.filter((e) => e.eventDate === calDay), blocks = d.blocks.filter((b) => onDay(b, calDay));
      side.replaceChildren(card(day(calDay, true), list(ev.map(bookingRow), t('No events on this day.')),
        blocks.length > 0 && h('ul.rows', blocks.map(blockRow)),
        calDay >= d.today && h('div.row', h('a.btn.quiet.small', { href: `#/days-off/${calDay}` }, t('Block this day')), h('a.btn.quiet.small', { href: `#/requests/new/${calDay}` }, t('Add a request')))));
    };
    show();
    return [title(t('Calendar')), h('div.cols.two',
      h('section.card', h('div.month-head', h('button.icon-btn', { type: 'button', 'aria-label': t('Previous month'), onclick: () => move(-1) }, '‹'), h('h2', cap(fmt({ timeZone: 'UTC', month: 'long', year: 'numeric' }, noon(from)))), h('button.icon-btn', { type: 'button', 'aria-label': t('Next month'), onclick: () => move(1) }, '›')),
        grid, h('p.key', h('span', h('i.on'), t('truck booked')), h('span', h('i.wait'), t('waiting for deposit')), h('span', h('i'), t('truck free')))), side)];
  }
  const span = (b) => {
    const a = partsAt(b.from), z = lastMoment(b), whole = `${a.hour}${a.minute}` === '0000' && `${z.hour}${z.minute}` === '2359';
    return (iso(a) === iso(z) ? day(iso(a)) : `${day(iso(a))} – ${day(iso(z))}`) + (whole ? '' : `, ${time(b.from)} – ${time(b.to)}`);
  };
  const blockRow = (b) => h('li', h('div.item', h('strong', `${b.target || t('The whole business')}: ${BLOCK()[b.kind]}`), h('small', [span(b), b.reason].filter(Boolean).join(' · ')),
    h('span.end', act(t('Remove'), async () => { await api(`manager/resources?id=${b.id}`, 'DELETE'); draw(true); }, { kind: 'quiet small', confirm: t('Remove this block? Customers may be able to book that time again.') }))));

  // ---------------------------------------------------------- requests
  async function requests(_, filter) {
    const d = await api(`manager/requests${filter === 'closed' ? '?status=closed' : ''}`);
    return [title(t('Requests'), h('a.btn.small', { href: '#/requests/new' }, t('Add request'))),
      filterBar([['#/requests', t('Open')], ['#/requests/list/closed', t('Booked and closed')]], filter === 'closed' ? 1 : 0),
      h('section.card', list(d.requests.map(requestRow), filter ? t('Nothing here yet.') : t('No open requests. When a customer sends the form on the website, it appears here.')))];
  }
  async function newRequest(_, date) {
    const [s, { settings }] = await Promise.all([api('admin/content'), api('admin/settings')]);
    return [back('#/requests', t('Requests')), title(t('Add a request')), h('p.hint', t('For customers who called, texted or asked in person. You prepare the quote next.')),
      h('section.card', form([
        { key: 'name', label: t('Customer name'), required: true }, { key: 'phone', label: t('Phone'), type: 'tel' }, { key: 'email', label: t('Email'), type: 'email', hint: t('Needed to send the quote by email.') },
        { key: 'language', label: t('Language'), type: 'select', options: [['en', 'English'], ['es', 'Español']], value: 'en' },
        { key: 'date', label: t('Event date'), type: 'date', required: true, value: date }, { key: 'startTime', label: t('Serving starts'), type: 'time', required: true },
        { key: 'type', label: t('Event'), type: 'select', options: options(KIND()), value: 'private' }, { key: 'guests', label: t('Guests'), type: 'number', required: true, min: 1 },
        { key: 'city', label: t('City'), type: 'select', options: settings.service_area.map((c) => [c, c]), value: settings.service_area[0] }, { key: 'address', label: t('Address') },
        { key: 'packageId', label: t('Package'), type: 'select', options: [[null, t('Not decided')], ...s.packages.filter((p) => p.is_active).map((p) => [p.slug, name(p)])] },
        { key: 'source', label: t('How they contacted you'), type: 'select', options: [['phone', t('Phone or text')], ['email', t('Email')], ['chat', t('Chat')], ['manager', t('In person')]] },
        { key: 'message', label: t('Details'), type: 'area' }],
      { submit: t('Save request'), save: async (v) => {
        const r = await api('manager/requests', 'POST', clean({ source: v.source, contact: clean({ name: v.name, email: v.email, phone: v.phone, language: v.language }), event: clean({ type: v.type, date: v.date, startTime: v.startTime, guests: v.guests, city: v.city, address: v.address }), packageId: v.packageId, message: v.message }));
        go(`#/requests/${r.requestId}`);
      } }))];
  }

  // ---------------------------------------------------------- quote editor
  const LINE = () => ({ package: t('Package'), add_on: t('Extra'), guests: t('Guests'), surcharge: t('Surcharge'), travel: t('Travel'), fee: t('Fee'), discount: t('Discount'), tax: t('Tax'), adjustment: t('Adjustment') });
  const OPEN = () => ({ guests: t('no price rule for guests yet'), add_ons: t('an extra has no price'), promo: t('the promo code does not apply') });
  function quoteSheet(d) {
    const r = d.request, s = d.suggestion, draft = d.quotes.find((q) => q.status === 'draft'), e = draft || {};
    const lines = (draft ? draft.lines : s.lines).map((l) => ({ ...l, unitPriceCents: Math.abs(l.unitPriceCents) }));
    if (!lines.length) lines.push({ kind: 'package', description: r.package || '', quantity: 1, unitPriceCents: 0 });
    const box = h('div.wide'), sum = h('div.sum.wide'), more = h('details.wide', h('summary', t('Place and private notes')), h('div.form'));
    let deposit = null, sending = true, quoteId = null;
    const total = () => lines.reduce((n, l) => n + (l.kind === 'discount' ? -1 : 1) * (l.unitPriceCents || 0) * (l.quantity || 0), 0);
    const add = () => {
      const dep = deposit ? deposit.read() || 0 : 0;
      sum.replaceChildren(h('div.total', h('span', t('Total')), h('span.num', money(total()))), h('div', h('span', t('Deposit to reserve')), h('span.num', money(dep))), h('div', h('span', t('Left to pay after')), h('span.num', money(Math.max(0, total() - dep)))));
    };
    const kinds = (l) => {
      const x = h('select.input', { onchange: (ev) => { l.kind = ev.target.value; add(); } }, options({ ...LINE(), ...(LINE()[l.kind] ? {} : { [l.kind]: l.kind }) }).map(([v, n]) => h('option', { value: v }, n)));
      x.value = l.kind; return x;
    };
    const redraw = (focus) => {
      box.replaceChildren(h('h3', t('Price')), ...lines.map((l, i) => h('div.line',
        h('label.wide2', t('Description'), h('input.input', { value: l.description, maxLength: 200, oninput: (ev) => { l.description = ev.target.value; } })),
        h('label', t('Type'), kinds(l)),
        h('label', t('Qty'), h('input.input', { type: 'number', min: 1, value: l.quantity, inputMode: 'numeric', oninput: (ev) => { l.quantity = Math.round(Number(ev.target.value)); add(); } })),
        h('label', `${t('Price')} ($)`, h('input.input', { type: 'number', step: '0.01', min: 0, inputMode: 'decimal', value: l.unitPriceCents / 100, oninput: (ev) => { l.unitPriceCents = Math.round(Number(ev.target.value) * 100); add(); } })),
        h('button.icon-btn', { type: 'button', 'aria-label': t('Remove line {n}', { n: i + 1 }), onclick: () => { lines.splice(i, 1); redraw(); } }, '×'))),
      h('button.link', { type: 'button', onclick: () => { lines.push({ kind: 'add_on', description: '', quantity: 1, unitPriceCents: 0 }); redraw(true); } }, `+ ${t('Add a line')}`));
      if (focus) [...box.querySelectorAll('.line')].pop().querySelector('input').focus();
      add();
    };
    const start = e.startsAt ? partsAt(e.startsAt) : null;
    const values = {
      type: r.eventType, date: e.eventDate || r.eventDate, startTime: start ? `${start.hour}:${start.minute}` : r.startTime,
      hours: e.startsAt ? (Date.parse(e.endsAt) - Date.parse(e.startsAt)) / 3600000 : (r.durationMinutes || s.durationMinutes || 180) / 60, guests: e.guests || r.guests,
      venueName: draft ? e.venueName : r.venueName, address: draft ? e.address : r.address, city: draft ? e.city : r.city,
      depositCents: draft ? e.depositCents : s.depositCents, balanceDueOn: draft ? e.balanceDueOn : s.balanceDueOn, message: e.message, notes: e.notes,
    };
    const f = form([
      { key: 'date', label: t('Date'), type: 'date', required: true }, { key: 'startTime', label: t('Serving starts'), type: 'time', required: true },
      { key: 'hours', label: t('Hours of service'), type: 'number', required: true }, { key: 'guests', label: t('Guests'), type: 'number', required: true, min: 1 },
      box, { key: 'depositCents', label: t('Deposit'), type: 'money', required: true }, { key: 'balanceDueOn', label: t('Rest is due on'), type: 'date' }, sum,
      { key: 'message', label: t('Message to the customer'), type: 'area' }, more,
      { key: 'type', label: t('Event'), type: 'select', options: options(KIND()) }, { key: 'venueName', label: t('Place name') }, { key: 'address', label: t('Address') }, { key: 'city', label: t('City') }, { key: 'notes', label: t('Private note (customer never sees it)'), type: 'area' }],
    { values, submit: t('Send quote'), extra: h('button.btn.quiet', { type: 'submit', onclick: () => { sending = false; } }, t('Save draft')),
      save: async (v) => {
        const send = sending; sending = true;
        const q = await api('manager/quotes', 'POST', {
          requestId: r.id, lines: lines.filter((l) => l.description.trim() || l.unitPriceCents).map((l) => ({ kind: l.kind, description: l.description.trim(), quantity: l.quantity, unitPriceCents: l.unitPriceCents })),
          event: { type: v.type, date: v.date, startTime: v.startTime, durationMinutes: Math.round(v.hours * 60), guests: v.guests, venueName: v.venueName, address: v.address, city: v.city },
          depositCents: v.depositCents ?? 0, balanceDueOn: v.balanceDueOn, message: v.message, notes: v.notes });
        quoteId = q.quoteId;
        if (send) await api('manager/quotes', 'PATCH', { id: quoteId, action: 'send' });
        sheet.close(); toast(send ? t('Quote sent.') : t('Draft saved.')); draw(true);
      } });
    Object.assign(f.items.hours.input, { step: '0.5', inputMode: 'decimal' });
    more.querySelector('.form').append(...['type', 'venueName', 'address', 'city', 'notes'].map((k) => f.items[k].node));
    deposit = f.items.depositCents; deposit.input.addEventListener('input', add);
    redraw();
    const sheet = dialog(t('Quote for {name}', { name: r.customer }), !draft && s.open.some((o) => OPEN()[o]) && h('p.hint', `${t('Check the price yourself')}: ${s.open.map((o) => OPEN()[o]).filter(Boolean).join(', ')}.`), f);
  }

  const contactRows = (c) => [[t('Phone'), c.phone && h('a', { href: `tel:${c.phone}` }, c.phone)], [t('Email'), c.email && h('a', { href: `mailto:${c.email}` }, c.email)], [t('Language'), c.language === 'es' ? 'Español' : 'English']];
  const shareLink = (id) => act(t('Get their private link'), async () => {
    const { link } = await api('manager/customer-link', 'POST', { customerId: id });
    const d = dialog(t('Private link'), h('p', t('Send it only to this customer. Anyone with the link can open their events. It works for 7 days.')), h('input.input', { value: link, readOnly: true, 'aria-label': t('Private link'), onfocus: (e) => e.target.select() }),
      h('div.row-end', act(t('Copy'), async () => { await navigator.clipboard.writeText(link); d.close(); }, { done: t('Copied.') })));
  }, { kind: 'quiet small' });
  const quoteView = (q) => h('details', h('summary', h('span', `${t('Quote {no}', { no: q.no })} · ${money(q.totalCents)} `, tag(QUOTE()[q.status]))),
    facts([[t('Date'), `${day(q.eventDate)}, ${time(q.startsAt)}`], [t('Sent'), stamp(q.sentAt)], [t('Valid until'), stamp(q.validUntil)], [t('Declined because'), q.declineReason], [t('Message'), q.message], [t('Private note'), q.notes]]),
    h('table', h('tbody', q.lines.map((l) => h('tr', h('td', l.description, l.quantity > 1 ? ` × ${l.quantity}` : ''), h('td.r', (l.kind === 'discount' ? '−' : '') + money(Math.abs(l.unitPriceCents) * l.quantity)))), h('tr', h('th', t('Deposit')), h('td.r', money(q.depositCents))))));

  async function request(id) {
    const d = await api(`manager/requests?id=${id}`), r = d.request, sent = d.quotes.find((q) => q.status === 'sent'), draft = d.quotes.find((q) => q.status === 'draft');
    const names = (xs) => (xs || []).map((x) => { const n = (x && (x.name || x)) || ''; return typeof n === 'object' ? n[lang()] || n.en : n; }).join(', ');
    const states = { open: t('A truck is free that day.'), limited: t('One truck is left that day.'), full: t('All trucks are booked that day.'), closed: t('That day is blocked.'), too_soon: t('A truck is free. This is short notice.'), too_far: t('A truck is free. This is far ahead.') };
    const next = d.booking ? t('This is now booking {no}.', { no: d.booking.no }) : r.status === 'closed' ? t('This request is closed.') : draft ? t('You have a draft quote.') : sent ? t('Your quote is with the customer.') : t('Prepare a quote for this customer.');
    const closeSheet = () => {
      const s = dialog(t('Close this request'), h('p', t('Any open quote stops working. You can reopen the request later.')), form([{ key: 'reason', label: t('Reason (only you see it)'), wide: true }], { submit: t('Close request'), save: async (v) => { await api('manager/requests', 'PATCH', { id, action: 'close', ...clean(v) }); s.close(); draw(true); } }));
    };
    const a = r.attribution || {};
    return [back('#/requests', t('Requests')), title(r.customer, tag(REQ()[r.status])),
      h('section.card', { class: ['received', 'in_review'].includes(r.status) ? 'warn' : '' }, h('p.next', next), d.day && !d.booking && r.status !== 'closed' && h('p', states[d.day.state]),
        h('div.row', d.booking ? h('a.btn', { href: `#/bookings/${d.booking.id}` }, t('Open booking')) : r.status !== 'closed' && h('button.btn', { type: 'button', onclick: () => quoteSheet(d) }, draft ? t('Continue the quote') : sent ? t('Change the quote') : t('Prepare quote')),
          h('a.btn.quiet', { href: `#/messages/${r.customerId}` }, t('Message')),
          !d.booking && (r.status === 'closed' ? act(t('Reopen'), async () => { await api('manager/requests', 'PATCH', { id, action: 'reopen' }); draw(true); }, { kind: 'quiet' }) : h('button.btn.quiet.danger', { type: 'button', onclick: closeSheet }, t('Close request'))))),
      h('div.cols.two', card(t('The event'), facts([[t('Date'), day(r.eventDate, true)], [t('Time'), [clock(r.startTime), r.durationMinutes && t('{n} hours', { n: r.durationMinutes / 60 })].filter(Boolean).join(' · ')], [t('Event'), KIND()[r.eventType]], [t('Guests'), r.guests], [t('Place'), [r.venueName, r.address, r.city].filter(Boolean).join(', ')], [t('Package'), r.package], [t('Menu'), names((r.selections || {}).menuItems)], [t('Extras'), names((r.selections || {}).addOns)], [t('Allergies'), r.dietary], [t('Promo code'), r.promoCode], [t('Their message'), r.message], [t('Website estimate'), r.estimate && r.estimate.totalCents ? money(r.estimate.totalCents) : null], [t('Received'), stamp(r.createdAt)], [t('Came from'), [SOURCE()[r.source] || r.source, a.utmSource].filter(Boolean).join(' · ')]])),
        h('div.cols', card(t('Customer'), facts(contactRows(d.customer)), h('div.row', shareLink(r.customerId))),
          card(t('Private note'), form([{ key: 'notes', label: t('Only your team sees this'), type: 'area' }], { values: { notes: r.managerNotes }, done: t('Saved.'), save: (v) => api('manager/requests', 'PATCH', { id, action: 'note', notes: v.notes }) })))),
      d.quotes.length > 0 && card(t('Quotes'), d.quotes.map(quoteView))];
  }

  // ---------------------------------------------------------- bookings
  async function bookings(_, filter) {
    const f = ['past', 'cancelled'].includes(filter) ? filter : 'upcoming', d = await api(`manager/bookings?filter=${f}`);
    return [title(t('Bookings')), filterBar([['#/bookings', t('Upcoming')], ['#/bookings/list/past', t('Past')], ['#/bookings/list/cancelled', t('Cancelled')]], ['upcoming', 'past', 'cancelled'].indexOf(f)),
      h('section.card', list(d.bookings.map(bookingRow), t('No bookings here yet. A booking starts when a customer accepts your quote.')))];
  }
  async function booking(id) {
    const d = await api(`manager/bookings?id=${id}`), b = d.booking, open = ['pending_review', 'confirmed'].includes(b.status), left = Math.max(0, (b.totalCents || 0) - d.paidCents), p = partsAt(b.startsAt);
    const change = async (action, body, done) => { await api('manager/bookings', 'PATCH', { id, action, ...body }); if (done) toast(done); draw(true); };
    const sheet = (label, fields, opt, kids = []) => h('button.btn.quiet.small', { type: 'button', class: opt.kind || '', onclick: () => { const s = dialog(label, ...kids, form(fields, { ...opt, save: async (v) => { await opt.save(v); s.close(); } })); } }, label);
    const signed = d.contracts.some((c) => c.status === 'signed'), depositLeft = Math.max(0, (b.depositCents || 0) - d.paidCents);
    const waits = [!signed && d.contracts.length > 0 && t('the customer signs the agreement'), depositLeft > 0 && t('the {n} deposit is paid', { n: money(b.depositCents) })].filter(Boolean);
    const next = b.status === 'confirmed' ? (b.eventDate <= today() ? t('The event day is here or has passed.') : t('Confirmed. The truck is reserved.')) : b.status === 'pending_review' ? (waits.length ? t('It confirms by itself when {what}.', { what: waits.join(` ${t('and')} `) }) : t('Check it and confirm.')) : BOOK()[b.status][0];
    const editKeys = ['guests', 'city', 'venueName', 'address', 'crewNotes', 'notes'];
    return [back('#/bookings', t('Bookings')), title(b.customer, tag(BOOK()[b.status])),
      b.attention && h('section.card.warn', h('h2', t('Needs your decision')), h('p', t(b.attention)), h('div.row', act(t('Mark as handled'), () => change('resolve'), { kind: 'quiet small' }))),
      h('section.card', { class: b.status === 'confirmed' ? 'ok' : '' }, h('p.next', next), d.hold && h('p.hint', t('The date is held until {t} while the customer pays.', { t: stamp(d.hold.expiresAt) })),
        h('div.row', b.status === 'pending_review' && act(t('Confirm now'), () => change('confirm', {}, t('Confirmed.')), { kind: 'small', confirm: t('Confirm this booking without waiting? The customer gets a confirmation message.') }),
          b.status === 'confirmed' && b.eventDate <= today() && act(t('Mark completed'), () => change('complete', {}, t('Completed.')), { kind: 'small' }),
          h('a.btn.quiet.small', { href: `#/messages/${b.customerId}` }, t('Message')),
          open && sheet(t('Move to another date'), [{ key: 'date', label: t('New date'), type: 'date', required: true, value: b.eventDate }, { key: 'startTime', label: t('Serving starts'), type: 'time', required: true, value: `${p.hour}:${p.minute}` }, { key: 'hours', label: t('Hours of service'), type: 'number', required: true, value: (Date.parse(b.endsAt) - Date.parse(b.startsAt)) / 3600000 }, { key: 'truckId', label: t('Truck'), type: 'select', options: [[null, t('Any free truck')], ...d.trucks.map((x) => [x.id, x.name])] }],
            { submit: t('Move event'), save: (v) => change('reschedule', clean({ date: v.date, startTime: v.startTime, durationMinutes: Math.round(v.hours * 60), truckId: v.truckId }), t('Moved. The customer gets a message.')) }),
          open && sheet(t('Cancel booking'), [{ key: 'reason', label: t('Reason'), required: true, wide: true }], { kind: 'danger', submit: t('Cancel booking'), save: (v) => change('cancel', { reason: v.reason }, t('Cancelled.')) }, [h('p', t('The truck becomes free and the customer gets a message. Money already paid is not refunded automatically.'))]))),
      h('div.cols.two', h('div.cols',
        card(t('The event'), facts([[t('Booking'), b.no], [t('Date'), day(b.eventDate, true)], [t('Serving'), `${time(b.startsAt)} – ${time(b.endsAt)}`], [t('Event'), KIND()[b.eventType]], [t('Package'), b.package], [t('Guests'), b.guests], [t('Place'), [b.venueName, b.address, b.city].filter(Boolean).join(', ')], [t('Notes for the crew'), b.crewNotes], [t('Private note'), b.notes], [t('Cancelled because'), b.cancelReason]]),
          h('div.row', sheet(t('Edit details'), [{ key: 'guests', label: t('Guests'), type: 'number', min: 1 }, { key: 'city', label: t('City') }, { key: 'venueName', label: t('Place name') }, { key: 'address', label: t('Address') }, { key: 'crewNotes', label: t('Notes for the crew'), type: 'area' }, { key: 'notes', label: t('Private note'), type: 'area' }],
            { values: b, save: (v) => change('edit', Object.fromEntries(editKeys.filter((k) => v[k] !== null || b[k]).map((k) => [k, v[k] ?? ''])), t('Saved.')) }))),
        card(t('Money'), facts([[t('Total'), money(b.totalCents)], [t('Paid'), money(d.paidCents)], [t('Left to pay'), money(left)], [t('Rest is due on'), b.balanceDueOn && left > 0 ? day(b.balanceDueOn) : null]]), d.payments.length > 0 && h('ul.rows', d.payments.map((x) => paymentRow(x, true))),
          b.status !== 'cancelled' && left > 0 && h('div.row', sheet(t('Record a payment'), [{ key: 'amountCents', label: t('Amount'), type: 'money', required: true, value: depositLeft || left }, { key: 'kind', label: t('For'), type: 'select', options: [['deposit', t('Deposit')], ['balance', t('Balance')]], value: depositLeft ? 'deposit' : 'balance' }, { key: 'method', label: t('How it was paid'), type: 'select', options: options(METHOD()) }, { key: 'note', label: t('Note') }],
            { submit: t('Save payment'), save: async (v) => { await api('manager/payments', 'POST', { action: 'record', key: newKey(), bookingId: id, ...clean(v) }); toast(t('Payment saved.')); draw(true); } }, [h('p.hint', t('Use this for money you received yourself. It does not charge anyone.'))])))),
      h('div.cols',
        card(t('Truck and crew'), open ? form([{ key: 'truckId', label: t('Truck'), type: 'select', wide: true, options: [...(b.truck ? [] : [[null, t('Not assigned')]]), ...d.trucks.map((x) => [x.id, x.name])] }, ...d.staff.map((s) => ({ key: s.id, label: s.name, type: 'check' }))],
          { values: { truckId: b.truck && b.truck.id, ...Object.fromEntries(b.crew.map((c) => [c.id, true])) }, submit: t('Save truck and crew'), save: ({ truckId, ...s }) => change('assign', { ...(truckId && truckId !== (b.truck && b.truck.id) ? { truckId } : {}), staffIds: Object.keys(s).filter((k) => s[k]) }, t('Saved.')) })
          : facts([[t('Truck'), b.truck && b.truck.name], [t('Crew'), b.crew.map((c) => c.name).join(', ')]])),
        card(t('Customer'), facts(contactRows(d.customer)), h('div.row', shareLink(b.customerId))),
        card(t('Agreement'), d.contracts.length ? d.contracts.map((c) => h('details', h('summary', h('span', `${c.title} `, tag(c.status === 'signed' ? [t('Signed'), 'go'] : c.status === 'sent' ? [t('Waiting for signature'), 'hot'] : [t('Old version'), '']))), c.signedAt && h('p.hint', t('Signed by {name}, {when}', { name: c.signerName, when: stamp(c.signedAt) })), h('p.quote-text', c.body))) : h('p.hint', t('No agreement for this booking.'))),
        d.calendarSync && card('Google Calendar', h('p.hint', d.calendarSync.status === 'synced' ? t('Copied to Google Calendar {when}.', { when: stamp(d.calendarSync.syncedAt) }) : d.calendarSync.error || t('Waiting to copy.'))))),
      d.quote && card(t('Accepted quote'), quoteView(d.quote))];
  }
  function paymentRow(x, inside) {
    const can = inside && x.kind !== 'refund' && ['succeeded', 'refunded'].includes(x.status) ? x.amountCents - x.refundedCents : 0;
    const small = [stamp(x.paidAt || x.createdAt), x.method ? METHOD()[x.method] || x.method : x.provider === 'simulated' ? t('Simulated') : x.provider, x.note, x.failureReason].filter(Boolean).join(' · ');
    const refund = () => {
      const s = dialog(t('Refund'), h('p', x.provider === 'manual' ? t('You received this money yourself, so give it back yourself. This saves the record.') : t('The money goes back the same way the customer paid.')),
        form([{ key: 'amountCents', label: t('Amount'), type: 'money', required: true, value: can }, { key: 'reason', label: t('Reason'), required: true }], { submit: t('Refund'), save: async (v) => { await api('manager/payments', 'POST', { action: 'refund', key, paymentId: x.id, ...v }); s.close(); toast(t('Refund recorded.')); draw(true); } }));
      const key = newKey();
    };
    return h('li', h(inside ? 'div.item' : 'a.item', inside ? {} : { href: `#/bookings/${x.bookingId}` }, h('strong', inside ? PAYKIND()[x.kind] : `${x.customer} · ${PAYKIND()[x.kind]}`), h('small', small),
      h('span.end', h('b.num', (x.kind === 'refund' ? '−' : '') + money(x.amountCents)), ' ', tag(PAY()[x.status]), can > 0 && h('div', h('button.link', { type: 'button', onclick: refund }, t('Refund'))))));
  }
  async function payments() {
    const d = await api('manager/payments');
    return [back('#/more', t('More')), title(t('Payments')), h('div.cols.two', card(t('Payments and refunds'), list(d.payments.map((x) => paymentRow(x)), t('No payments yet.'))),
      card(t('Still to collect'), h('p.big.num', money(d.owed.reduce((n, b) => n + b.totalCents - b.paidCents, 0))), list(d.owed.map((b) => item(`#/bookings/${b.id}`, b.customer, b.balanceDueOn ? t('Due {d}', { d: day(b.balanceDueOn) }) : t('Event {d}', { d: day(b.eventDate) }), h('b.num', money(b.totalCents - b.paidCents)))), t('Every confirmed event is paid.'))))];
  }

  // ---------------------------------------------------------- messages
  async function messages(id) {
    if (!id) {
      const d = await api('manager/messages');
      d.conversations.sort((a, b) => (b.unread > 0) - (a.unread > 0) || Date.parse(b.at) - Date.parse(a.at));
      return [back('#/more', t('More')), title(t('Messages')), h('section.card', list(d.conversations.map((c) => item(`#/messages/${c.customerId}`, c.customer, c.body, [c.unread > 0 && h('span.count', c.unread), h('div.hint', stamp(c.at))])), t('No messages yet. Customers write from their private page.')))];
    }
    const d = await api(`manager/messages?customerId=${id}`), who = (m) => (m.direction === 'outbound' ? t('You') : m.direction === 'internal' ? t('Private note') : d.customer.fullName);
    return [back('#/messages', t('Messages')), title(d.customer.fullName),
      h('div.cols.two', h('section.card', d.messages.length ? h('ol.log', d.messages.map((m) => h('li', { class: m.direction === 'outbound' ? 'mine' : m.direction === 'internal' ? 'note' : '' }, h('small', `${who(m)} · ${stamp(m.at)}`), h('p', m.body)))) : h('p.empty', t('No messages with this customer yet.')),
        form([{ key: 'body', label: t('Write a message'), type: 'area', required: true }, { key: 'internal', label: t('Private note, do not send it'), type: 'check' }], { submit: t('Send'), save: async (v) => { await api('manager/messages', 'POST', { customerId: id, body: v.body, internal: v.internal }); toast(v.internal ? t('Saved.') : t('Sent.')); draw(true); } })),
      h('div.cols', card(t('Customer'), facts(contactRows(d.customer)), h('div.row', shareLink(id))), card(t('Their events'), list([...d.bookings.map((b) => item(`#/bookings/${b.id}`, `${t('Booking')} ${b.no}`, day(b.eventDate), tag(BOOK()[b.status]))), ...d.requests.map((r) => item(`#/requests/${r.id}`, `${t('Request')} ${r.no}`, day(r.eventDate), tag(REQ()[r.status])))], t('No events yet.')))))];
  }

  // ---------------------------------------------------------- trucks, crew, days off
  async function crew() {
    const d = await api('manager/resources');
    const edit = (type, r) => {
      const fields = type === 'truck'
        ? [!r && { key: 'code', label: t('Short code'), required: true, hint: t('Small letters and numbers, like truck-4') }, { key: 'name', label: t('Name'), required: true }, { key: 'notes', label: t('Notes'), type: 'area' }, { key: 'isActive', label: t('In service'), type: 'check' }]
        : [{ key: 'fullName', label: t('Name'), required: true }, { key: 'jobTitle', label: t('Job') }, { key: 'phone', label: t('Phone'), type: 'tel' }, { key: 'isActive', label: t('Working now'), type: 'check' }];
      const s = dialog(r ? r.name || r.fullName : type === 'truck' ? t('Add a truck') : t('Add a crew member'), form(fields, { values: r || { isActive: true }, save: async (v) => { await api('manager/records', r ? 'PATCH' : 'POST', { type, ...(r ? { id: r.id } : {}), values: v }); s.close(); toast(t('Saved.')); draw(true); } }));
    };
    const row = (type, r) => h('li', h('button.item', { type: 'button', onclick: () => edit(type, r) }, h('strong', r.name || r.fullName), h('small', [r.jobTitle, r.phone, r.email, r.notes].filter(Boolean).join(' · ')), h('span.end', tag(r.isActive ? [t('Active'), 'go'] : [t('Off'), '']))));
    const adder = (type, label) => h('div.row', h('button.btn.quiet.small', { type: 'button', onclick: () => edit(type) }, label));
    return [back('#/more', t('More')), title(t('Trucks and crew')), h('p.hint', t('The website offers a date only while an active truck is free.')),
      h('div.cols.two', card(t('Trucks'), h('ul.rows', d.trucks.map((r) => row('truck', r))), adder('truck', t('Add a truck'))), card(t('Crew'), list(d.staff.map((r) => row('staff', r)), t('No crew members yet.')), adder('staff', t('Add a crew member'))))];
  }
  async function daysOff(date) {
    const d = await api('manager/resources'), whole = t('Empty means the whole day');
    const who = [['business:', t('The whole business')], ...d.trucks.map((x) => [`truck:${x.id}`, x.name]), ...d.staff.map((x) => [`staff:${x.id}`, x.fullName])];
    return [back('#/more', t('More')), title(t('Days off')), h('div.cols.two',
      card(t('Block time'), h('p.hint', t('Blocked time cannot be booked. The website calendar updates right away.')), form([
        { key: 'who', label: t('Who or what'), type: 'select', options: who, value: 'business:' }, { key: 'kind', label: t('Why'), type: 'select', options: options(BLOCK()), value: 'closed' },
        { key: 'from', label: t('First day'), type: 'date', required: true, value: date }, { key: 'to', label: t('Last day'), type: 'date', required: true, value: date },
        { key: 'startTime', label: t('From time'), type: 'time', hint: whole }, { key: 'endTime', label: t('Until time'), type: 'time', hint: whole }, { key: 'reason', label: t('Private reason'), wide: true }],
      { submit: t('Block this time'), save: async (v) => {
        const [scope, targetId] = v.who.split(':');
        const r = await api('manager/resources', 'POST', clean({ scope, targetId, kind: v.kind, from: v.from, to: v.to, startTime: v.startTime, endTime: v.endTime, reason: v.reason }));
        await draw(true); toast(t('Blocked.'));
        if (r.affected.length) dialog(t('Events already booked in that time'), h('p', t('They stay booked. Open each one to move it or change the truck or crew.')), h('ul.rows', r.affected.map((b) => item(`#/bookings/${b.id}`, b.customer, day(b.eventDate)))));
      } })),
      card(t('Coming up'), list(d.blocks.map(blockRow), t('Nothing is blocked.'))))];
  }

  // ---------------------------------------------------------- more
  function more() {
    const groups = [
      [t('Daily work'), [['messages', t('Messages'), t('Talk with customers'), counts.messages], ['payments', t('Payments'), t('Deposits, balances and refunds')], ['crew', t('Trucks and crew'), t('Who and what is available')], ['days-off', t('Days off'), t('Vacations, closures and repairs')]]],
      [t('Your website'), [['website', t('Bookings and hours'), t('Pause, reopen, hours, contact, deposit')], ['announcements', t('Announcements'), t('Notices at the top of the site')], ['menu', t('Menu'), t('Dishes shown on the site')], ['packages', t('Packages and extras'), t('Names and starting prices')], ['faq', t('Questions and answers'), t('The FAQ page')]]],
      [t('How booking works'), [['rules', t('Booking rules'), t('Notice, guests, deposits, cancellation')], ['prices', t('Price rules'), t('Guests, travel, dates, fees, tax')], ['promotions', t('Promotions'), t('Codes for customers')], ['agreement', t('Agreement'), t('What customers sign')], ['wording', t('Message wording'), t('Emails and texts')]]],
      [t('Business'), [['reports', t('Reports'), t('Money and events')], ['commission', t('Agency commission'), t('What you owe per booking')], ['sent', t('Sent messages'), env === 'demo' ? t('Test outbox: nothing really leaves') : t('Emails, texts and alerts')], ['connections', t('Connections'), t('Payments, email, texts, calendar')], ['accounts', t('Accounts'), t('Who can sign in')]]],
    ];
    return [title(t('More')), h('div.cols.more-grid', groups.map(([g, xs]) => card(g, h('ul.rows', xs.map(([to, a, b, n]) => item(`#/${to}`, a, b, n ? h('span.count', n) : '›'))))),
      card(t('This device'), h('ul.rows', item('#/notifications', t('Notifications'), t('Alerts for you'), '›'), installRow(), item('#/password', t('Password'), me.email, '›')), h('div.row', switchLang(), signOut())))];
  }
  let installer = null;
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installer = e; });
  function installRow() {
    if (matchMedia('(display-mode: standalone)').matches || navigator.standalone) return null;
    return h('li', h('button.item', { type: 'button', onclick: () => {
      if (installer) { installer.prompt(); installer = null; return; }
      dialog(t('Install the app'), h('p', t('iPhone: in Safari tap Share, then Add to Home Screen.')), h('p', t('Android: in Chrome open the menu, then Install app.')));
    } }, h('strong', t('Install the app')), h('small', t('Put it on your home screen')), h('span.end', '›')));
  }
  const password = () => [back(me.role === 'staff' ? '#/' : '#/more', t('Back')), title(t('Password')), h('section.card', passwordForm(() => {}))];

  // ---------------------------------------------------------- crew view
  async function schedule() {
    const d = await api('staff/schedule');
    const map = (s) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([s.address, s.city, 'WA'].filter(Boolean).join(', '))}`;
    return [title(t('Your events')), d.shifts.length ? d.shifts.map((s) => h('section.card', h('h2', day(s.eventDate, true)), facts([[t('Serving'), `${time(s.startsAt)} – ${time(s.endsAt)}`], [t('Truck'), s.truck], [t('Event'), KIND()[s.eventType]], [t('Guests'), s.guests], [t('Place'), [s.venueName, s.address, s.city].filter(Boolean).join(', ')], [t('Customer'), s.customer], [t('Phone'), s.customerPhone && h('a', { href: `tel:${s.customerPhone}` }, s.customerPhone)]]), s.address && h('div.row', h('a.btn.quiet.small', { href: map(s), target: '_blank', rel: 'noopener' }, t('Open in maps'))))) : h('section.card', h('p.empty', t('No events assigned to you yet.'))),
      d.timeOff.length > 0 && card(t('Your days off'), h('ul.rows', d.timeOff.map((b) => item(null, span(b), BLOCK()[b.kind])))),
      h('div.row', h('a.btn.quiet.small', { href: '#/password' }, t('Password')), switchLang(), signOut())];
  }

  // ---------------------------------------------------------- frame + routes
  const ROUTES = {
    '': home, calendar, messages, payments, more, crew, 'days-off': daysOff, password,
    requests: (id, x) => (id === 'new' ? newRequest(id, x) : !id || id === 'list' ? requests(id, x) : request(id)), bookings: (id, x) => (!id || id === 'list' ? bookings(id, x) : booking(id)),
  };
  Object.assign(ROUTES, window.TCMSettings({ draw: (k) => draw(k), go, me: () => me, env: () => env, counts, frame: () => frame(), setCount: (k, n) => { counts[k] = n; frame(); }, tag, options, facts, clean, name, item, list, card, title, back, KIND, STATUS, SOURCE }));
  const ICON = { home: 'M3 11l9-7 9 7v9h-6v-6H9v6H3z', calendar: 'M4 6h16v14H4zM4 10h16M8 3v5M16 3v5', requests: 'M4 5h16v14H4zM4 14h5l1.5 2.5h3L15 14h5', bookings: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6', more: 'M4 7h16M4 12h16M4 17h16', bell: 'M6 17V11a6 6 0 0 1 12 0v6l2 2H4zM10 21h4' };
  function icon(n) {
    const ns = 'http://www.w3.org/2000/svg', s = document.createElementNS(ns, 'svg'), p = document.createElementNS(ns, 'path');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true');
    for (const [k, v] of Object.entries({ d: ICON[n], fill: 'none', stroke: 'currentColor', 'stroke-width': '1.8', 'stroke-linejoin': 'round', 'stroke-linecap': 'round' })) p.setAttribute(k, v);
    s.append(p); return s;
  }
  const badge = (n, label) => n > 0 && h('span.count', { 'aria-label': `${n} ${label}` }, n > 99 ? '99+' : n);
  function frame(fresh) {
    if (!me) return;
    const here = location.hash.replace(/^#\/?/, '').split('/')[0], staff = me.role === 'staff';
    const tabs = [['', 'home', t('Home')], ['calendar', 'calendar', t('Calendar')], ['requests', 'requests', t('Requests'), counts.requests], ['bookings', 'bookings', t('Bookings')], ['more', 'more', t('More'), counts.messages]];
    const on = tabs.some(([k]) => k === here) ? here : 'more';
    if (!main || fresh || main.parentNode !== root) { main = h('main', { id: 'main' }); root.replaceChildren(main); }
    root.className = staff ? '' : 'app';
    const focused = document.activeElement, hold = focused && focused.matches && focused.matches('.tabs a, .bell') ? focused.getAttribute('href') : null;
    const parts = [
      h('a.skip', { href: '#main', onclick: (e) => { e.preventDefault(); main.querySelector('h1')?.focus(); } }, t('Skip to content')),
      h('header.top', h('a', { href: '#/' }, brand('Manager')), !staff && h('a.bell', { href: '#/notifications', 'aria-label': t('Notifications') }, icon('bell'), badge(counts.notifications, t('unread')))),
      !navigator.onLine ? h('p.strip.is-off', t('You are offline. Changes cannot be saved.')) : env === 'demo' && h('p.strip', t('Demo with fictional customers. No real money or messages.')),
      !staff && h('nav.tabs', { 'aria-label': t('Main menu') }, tabs.map(([k, i, label, n]) => h('a', { href: `#/${k}`, 'aria-current': k === on ? 'page' : null }, icon(i), h('span', label), badge(n, t('waiting'))))),
    ].filter(Boolean);
    [...root.children].forEach((c) => { if (c !== main) c.remove(); });
    parts.forEach((x) => root.insertBefore(x, main));
    if (hold) root.querySelector(`.tabs a[href="${hold}"], .bell[href="${hold}"]`)?.focus({ preventScroll: true });
  }
  async function draw(keep) {
    if (!me) return;
    const turn = ++drawing, [page, a, b] = location.hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent);
    frame();
    const y = scrollY, slow = setTimeout(() => { if (turn === drawing && keep !== true) main.replaceChildren(h('p.loading', t('Loading'))); }, 250);
    let out;
    try {
      const run = me.role === 'staff' ? (page === 'password' ? password : schedule) : Object.hasOwn(ROUTES, page) ? ROUTES[page] : null;
      out = run ? await run(a, b) : [title(t('Page not found')), h('p', h('a', { href: '#/' }, t('Go home')))];
    } catch (e) {
      if (!me || e.status === 401) { clearTimeout(slow); return; }
      if (e.status === undefined) console.error(e);
      out = [title([404, 422].includes(e.status) ? t('Not found') : t('This did not load')), h('p', says(e)), h('div.row', h('button.btn', { type: 'button', onclick: () => draw() }, t('Try again')))];
    }
    clearTimeout(slow);
    if (turn !== drawing || !me) return;
    main.replaceChildren(...[out].flat(Infinity).filter(Boolean));
    const head = main.querySelector('h1');
    document.title = `${head ? head.textContent : ''} | TC Tacos Manager`;
    if (keep === true) scrollTo(0, y); else { scrollTo(0, 0); head?.focus({ preventScroll: true }); }
  }
  async function refreshCounts() {
    if (!me || me.role === 'staff' || document.hidden) return;
    try { Object.assign(counts, (await api('manager/home')).counts); frame(); } catch { /* shown on the next action */ }
  }
  async function boot() {
    try {
      const s = await api('auth/session');
      me = s.user; env = s.environment;
    } catch (e) {
      me = null; root.className = '';
      if (e.status === 401) return signIn(root, 'Manager', boot);
      return root.replaceChildren(h('main.gate', brand('Manager'), h('div.card', h('h1', t('This did not load')), h('p', says(e)), h('button.btn', { type: 'button', onclick: boot }, t('Try again')))));
    }
    if (me.mustChangePassword) return mustChange(root, 'Manager', boot);
    if (me.role === 'agency') return location.replace('/agency');
    if (me.role === 'customer') return location.replace('/portal');
    await draw();
    if (location.hash.replace(/^#\/?/, '')) refreshCounts();
  }
  addEventListener('hashchange', () => { document.querySelectorAll('dialog[open]').forEach((d) => d.close()); draw(); });
  addEventListener('online', () => { if (me) draw(true); }); addEventListener('offline', () => frame());
  document.addEventListener('visibilitychange', refreshCounts); setInterval(refreshCounts, 60000);
  document.addEventListener('tcm:signed-out', () => { if (me) { me = null; root.className = ''; signIn(root, 'Manager', boot); } });
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/manager/sw.js', { scope: '/manager' }).catch(() => {});
  boot();
})();
