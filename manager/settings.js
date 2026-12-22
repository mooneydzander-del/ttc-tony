/* ============================================================
   TC TACOS MANAGER — SETTINGS SCREENS   manager/settings.js
   Website, menu, prices, rules, agreement, wording, reports,
   commission, connections, accounts, notifications.
   ============================================================ */
window.TCMSettings = function (app) {
  'use strict';
  const { t, h, api, act, dialog, form, toast, says, money, day, stamp, today, addDays, cap, fmt, noon, DAYS, lang } = window.TCM;
  const { draw, go, tag, options, facts, clean, name, item, list, card, title, back, KIND, STATUS, SOURCE } = app;
  const toMore = () => back('#/more', t('More'));
  const snake = (k) => k.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);
  const siteSaved = () => t('Saved. The website updates in about a minute.');

  // ---------------------------------------------------------- website: status, hours, contact
  async function website() {
    const [{ settings: s }, { policy: p }] = await Promise.all([api('admin/settings'), api('manager/policy')]);
    const known = new Map((s.business_hours || []).map((x) => [x.day, x]));
    const rows = DAYS().map((label, n) => {
      const x = known.get(n), on = h('input', { type: 'checkbox', checked: !!x });
      const a = h('input.input', { type: 'time', value: x ? x.opens : '', 'aria-label': `${label}, ${t('opens')}` }), z = h('input.input', { type: 'time', value: x ? x.closes : '', 'aria-label': `${label}, ${t('closes')}` });
      const sync = () => { a.disabled = z.disabled = !on.checked; };
      on.onchange = sync; sync();
      return { node: h('div.hours', h('label.row', on, label), a, z), read: () => (on.checked && a.value && z.value ? { day: n, opens: a.value, closes: z.value } : null) };
    });
    const saveHours = act(t('Save hours'), async () => { const v = rows.map((r) => r.read()).filter(Boolean); await api('admin/settings', 'PATCH', { settings: { businessHours: v.length ? v : null } }); }, { done: siteSaved() });
    const contact = ['depositCents', 'serviceArea', 'publicPhone', 'publicEmail', 'instagramUrl', 'facebookUrl'];
    return [toMore(), title(t('Bookings and hours')), h('div.cols.two', h('div.cols',
      card(t('Are you taking bookings?'),
        form([{ key: 'status', label: t('Status'), type: 'select', options: options(STATUS()), hint: t('Paused and Closed stop new requests. Booked events do not change.') }, { key: 'resumesOn', label: t('Bookings reopen on'), type: 'date', hint: t('Only while paused or closed') }, { key: 'messageEn', label: t('Message in English'), type: 'area' }, { key: 'messageEs', label: t('Message in Spanish'), type: 'area' }],
          { values: { status: s.operating_status, resumesOn: s.status_resumes_on, messageEn: s.status_message_en, messageEs: s.status_message_es }, done: siteSaved(), save: (v) => api('admin/settings', 'PATCH', { operatingStatus: v }) })),
      card(t('Online requests'), form([{ key: 'requestsEnabled', label: t('Customers can send requests from the website'), type: 'check', hint: t('When this is off, the website tells customers to use the chat.') }, { key: 'instantBooking', label: t('Instant booking for standard events'), type: 'check', hint: t('Customers reserve and pay the deposit right away when your prices cover the whole event. Everything else still comes to you as a request.') }], { values: p, done: siteSaved(), save: (v) => api('manager/policy', 'PATCH', v) })),
      card(t('Opening hours'), h('p.hint', t('Leave every day off to hide hours on the website.')), rows.map((r) => r.node), h('div.row-end', saveHours))),
    card(t('Contact and area'), form([{ key: 'depositCents', label: t('Deposit that reserves a date'), type: 'money', required: true, wide: true }, { key: 'serviceArea', label: t('Cities you serve'), type: 'list', hint: t('Separate with commas') }, { key: 'publicPhone', label: t('Public phone'), type: 'tel', wide: true, hint: t('Empty keeps it behind the chat') }, { key: 'publicEmail', label: t('Public email'), type: 'email', wide: true }, { key: 'instagramUrl', label: 'Instagram', type: 'url', wide: true }, { key: 'facebookUrl', label: 'Facebook', type: 'url', wide: true }],
      { values: Object.fromEntries(contact.map((k) => [k, s[snake(k)]])), done: siteSaved(), save: (v) => api('admin/settings', 'PATCH', { settings: v }) })))];
  }

  // ---------------------------------------------------------- website records
  const two = (k, label, type = 'text', more = {}) => [{ key: `${k}En`, label: `${label} (${t('English')})`, type, ...more }, { key: `${k}Es`, label: `${label} (${t('Spanish')})`, type, ...more }];
  const slugOf = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80).replace(/-$/, '');
  const fromRow = (fields, r) => Object.fromEntries(fields.filter((f) => f && f.key).map((f) => [f.key, r[snake(f.key)]]));
  function editContent(type, heading, fields, r, { onColumn = 'is_active', remove } = {}) {
    const s = dialog(heading, form([...fields, { key: 'on', label: t('Show on the website'), type: 'check' }], {
      values: r ? { ...fromRow(fields, r), on: r[onColumn] === true || r[onColumn] === 'published' } : { on: false },
      extra: r && remove && act(t('Delete'), async () => { await api('admin/content', 'DELETE', { type, id: r.id }); s.close(); draw(true); }, { kind: 'quiet danger', confirm: t('Delete this for good?') }),
      save: async (v) => {
        const { on, ...values } = v;
        if (r) await api('admin/content', 'PATCH', { type, id: r.id, values, published: on });
        else {
          if (type !== 'announcement') values.slug = slugOf(values.nameEn || values.questionEn);
          const { record } = await api('admin/content', 'POST', { type, values: clean(values) });
          if (on) await api('admin/content', 'PATCH', { type, id: record.id, published: true });
        }
        s.close(); toast(siteSaved()); draw(true);
      } }));
  }
  const editRow = (heading, small, on, open, words = [t('On the site'), t('Hidden')]) => h('li', h('button.item', { type: 'button', onclick: open }, h('strong', heading), small && h('small', small), h('span.end', tag(on ? [words[0], 'go'] : [words[1], '']))));
  const addButton = (label, open) => h('button.btn.small', { type: 'button', onclick: open }, label);
  const must = { required: true };

  async function announcements() {
    const d = await api('admin/content'), types = { notice: t('Notice'), closure: t('Closed'), vacation: t('Vacation'), holiday_hours: t('Holiday hours'), promotion: t('Promotion') };
    const F = [{ key: 'type', label: t('Kind'), type: 'select', options: options(types), wide: true }, ...two('title', t('Title'), 'text', must), ...two('message', t('Message'), 'area'), { key: 'startsAt', label: t('Show from'), type: 'datetime' }, { key: 'endsAt', label: t('Show until'), type: 'datetime' }, ...two('ctaLabel', t('Button text')), { key: 'ctaUrl', label: t('Button link'), wide: true, hint: t('A page like /book. Leave the button empty if you do not need one.') }];
    const open = (r) => editContent('announcement', r ? t('Edit announcement') : t('New announcement'), F, r, { onColumn: 'status', remove: true });
    const when = (a) => [types[a.type], a.starts_at && `${t('from')} ${stamp(a.starts_at)}`, a.ends_at && `${t('until')} ${stamp(a.ends_at)}`].filter(Boolean).join(' · ');
    return [toMore(), title(t('Announcements'), addButton(t('New announcement'), () => open())), h('section.card', list(d.announcements.map((a) => editRow(name(a, 'title') || t('Untitled'), when(a), a.status === 'published', () => open(a))), t('No announcements. Add one for a vacation, holiday hours or a promotion.')))];
  }
  async function menu() {
    const d = await api('admin/content'), cats = d.menuCategories.map((c) => [c.id, name(c)]);
    const F = (r) => [!r && { key: 'categoryId', label: t('Section'), type: 'select', options: cats, required: true, wide: true }, ...two('name', t('Name'), 'text', must), ...two('description', t('Description'), 'area'), ...two('ingredients', t('Ingredients'), 'area', { hint: t('Only what you are sure about') }), { key: 'cateringEligible', label: t('Customers can choose it in the planner'), type: 'check' }, { key: 'sortOrder', label: t('Position'), type: 'number' }, { key: 'imageBase', label: t('Photo file'), hint: t('Photos are added by your developer, like assets/menu/asada-tacos') }].filter(Boolean);
    return [toMore(), title(t('Menu'), addButton(t('Add a dish'), () => editContent('menu_item', t('Add a dish'), F(), null))),
      d.menuCategories.map((c) => h('section.card', h('div.title', h('h2', name(c)), h('button.link', { type: 'button', onclick: () => editContent('menu_category', t('Edit section'), [...two('name', t('Name'), 'text', must), ...two('blurb', t('Short text'), 'area')], c) }, t('Edit section'))),
        h('ul.rows', d.menuItems.filter((m) => m.category_id === c.id).map((m) => editRow(name(m), name(m, 'description'), m.is_active, () => editContent('menu_item', name(m), F(m), m))))))];
  }
  async function packages() {
    const d = await api('admin/content'), units = { flat: t('One price'), per_guest: t('Per guest'), per_hour: t('Per hour'), quoted: t('Priced in the quote') };
    const P = [...two('name', t('Name'), 'text', must), { key: 'startingPriceCents', label: t('Starting price'), type: 'money', required: true }, { key: 'sortOrder', label: t('Position'), type: 'number' }, ...two('idealFor', t('Good for'), 'area'), { key: 'isFeatured', label: t('Highlight this package'), type: 'check' }];
    const A = [...two('name', t('Name'), 'text', must), ...two('description', t('Description'), 'area'), { key: 'pricingUnit', label: t('How it is priced'), type: 'select', options: options(units) }, { key: 'priceCents', label: t('Price'), type: 'money' }];
    const extra = (a) => editContent('add_on', a ? name(a) : t('Add an extra'), A, a, { onColumn: 'is_approved' });
    return [toMore(), title(t('Packages and extras')), h('div.cols.two', card(t('Packages'), h('p.hint', t('These are starting prices. The final price is in your quote.')), h('ul.rows', d.packages.map((p) => editRow(name(p), t('from {n}', { n: money(p.starting_price_cents) }), p.is_active, () => editContent('package', name(p), P, p))))),
      h('section.card', h('div.title', h('h2', t('Extras')), h('button.btn.quiet.small', { type: 'button', onclick: () => extra() }, t('Add an extra'))), list(d.addOns.map((a) => editRow(name(a), a.price_cents ? `${money(a.price_cents)} · ${units[a.pricing_unit]}` : units[a.pricing_unit], a.is_approved, () => extra(a))), t('No extras yet.'))))];
  }
  async function faq() {
    const d = await api('admin/content'), cats = { booking: t('Booking'), pricing: t('Prices'), food: t('Food'), service: t('Service'), events: t('Events') };
    const F = [{ key: 'category', label: t('Topic'), type: 'select', options: options(cats) }, { key: 'homeOrder', label: t('Position on the homepage'), type: 'number', min: 1, hint: t('Empty: only on the FAQ page') }, ...two('question', t('Question'), 'area', { required: true, rows: 2 }), ...two('answer', t('Answer'), 'area', { required: true, rows: 5, hint: t('Write {deposit} to show your current deposit') })];
    const open = (r) => editContent('faq', r ? t('Edit question') : t('New question'), F, r, { onColumn: 'is_published' });
    return [toMore(), title(t('Questions and answers'), addButton(t('New question'), () => open())), Object.entries(cats).map(([k, label]) => { const xs = d.faq.filter((f) => f.category === k); return xs.length > 0 && card(label, h('ul.rows', xs.map((f) => editRow(name(f, 'question'), '', f.is_published, () => open(f))))); })];
  }

  // ---------------------------------------------------------- booking rules
  async function rules() {
    const d = await api('manager/policy'), values = { ...d.policy, ...d.capacity }, n = (key, label, hint) => ({ key, label, type: 'number', hint });
    const decide = t('Empty: you decide each time'), section = (heading, fields) => card(heading, form(fields, { values, done: t('Saved.'), save: (v) => api('manager/policy', 'PATCH', v) }));
    return [toMore(), title(t('Booking rules')), h('p.hint', t('An empty field means there is no rule, so nothing is promised to customers.')), h('div.cols.two',
      h('div.cols', section(t('Dates and trucks'), [n('minNoticeDays', t('Days of notice needed')), n('maxAdvanceDays', t('Days ahead you accept')), n('maxEventsPerDay', t('Events per day')), n('defaultEventMinutes', t('Usual service, in minutes'), decide), n('setupMinutes', t('Minutes to set up')), n('teardownMinutes', t('Minutes to pack up')), { key: 'oneEventPerTruckDay', label: t('One event per truck each day'), type: 'check' }]),
        section(t('Guests'), [n('minGuests', t('Fewest guests')), n('maxGuests', t('Most guests'))]),
        section(t('Reminders'), [{ key: 'reminderDays', label: t('Remind, days before the event'), type: 'numbers', hint: t('For example: 7, 2') }, n('followupDays', t('Thank-you message, days after'))])),
      h('div.cols', section(t('Quote and payment'), [n('quoteValidDays', t('Days a quote is valid')), n('holdMinutes', t('Minutes to finish paying'), t('The date is held during checkout')), n('balanceDueDays', t('Rest is due, days before the event'), decide), n('depositRefundDays', t('Deposit refundable until, days before'), t('Empty: you review each cancellation')), { key: 'requireAgreement', label: t('Customers sign an agreement before paying'), type: 'check' }]),
        section(t('Cancellation policy'), [{ key: 'cancellationPolicyEn', label: t('In English'), type: 'area', rows: 5 }, { key: 'cancellationPolicyEs', label: t('In Spanish'), type: 'area', rows: 5 }])))];
  }

  // ---------------------------------------------------------- prices, promotions, agreement, wording
  function recordEditor(type, heading, fields, r, opt = {}) {
    const values = r ? { ...fromRow(fields, r), ...(opt.read ? opt.read(r) : {}) } : opt.values || {};
    const s = dialog(heading, opt.intro, form(fields, { values,
      extra: r && act(t('Delete'), async () => { await api(`manager/records?type=${type}&id=${r.id}`, 'DELETE'); s.close(); draw(true); }, { kind: 'quiet danger', confirm: t('Delete this for good?') }),
      save: async (v) => { await api('manager/records', r ? 'PATCH' : 'POST', { type, ...(r ? { id: r.id } : {}), values: opt.write ? opt.write(v) : v }); s.close(); toast(t('Saved.')); draw(true); } }));
  }
  const amountOf = (r) => (r.amount_cents !== null ? money(r.amount_cents) : `${r.percent_bps / 100}%`);
  const packageField = (c) => ({ key: 'packageId', label: t('Only for package'), type: 'select', options: [[null, t('Every package')], ...c.packages.map((p) => [p.id, name(p)])] });
  async function prices() {
    const [{ records }, c, s] = await Promise.all([api('manager/records?type=pricing_rule'), api('admin/content'), api('admin/settings')]);
    const T = { guest_count: t('Number of guests'), travel: t('Travel'), day_of_week: t('Day of the week'), date: t('Season or dates'), fee: t('Fee'), discount: t('Discount'), tax: t('Tax'), package_base: t('Package price') };
    const F = [{ key: 'ruleType', label: t('What changes the price'), type: 'select', options: options(T), wide: true }, { key: 'labelEn', label: t('Name customers see (English)'), required: true }, { key: 'labelEs', label: t('Name customers see (Spanish)'), required: true },
      { key: 'amountCents', label: t('Amount'), type: 'money', hint: t('Use an amount or a percentage') }, { key: 'percentBps', label: t('Percentage'), type: 'percent' }, { key: 'perGuestOver', label: t('Charge per guest above'), type: 'number', hint: t('For guest rules: 100 means each guest after 100') }, packageField(c),
      { key: 'minGuests', label: t('From guests'), type: 'number' }, { key: 'maxGuests', label: t('To guests'), type: 'number' }, { key: 'validFrom', label: t('From date'), type: 'date' }, { key: 'validTo', label: t('Until date'), type: 'date' }, { key: 'days', label: t('Only on'), type: 'days' }, { key: 'cities', label: t('Only in these cities'), type: 'list', hint: s.settings.service_area.join(', ') }, { key: 'isActive', label: t('Use this rule'), type: 'check' }];
    const open = (r) => recordEditor('pricing_rule', r ? t('Edit price rule') : t('New price rule'), F, r, {
      values: { isActive: true, ruleType: 'guest_count' }, read: (x) => ({ days: x.conditions.days, cities: x.conditions.cities, perGuestOver: x.conditions.per_guest_over ?? null }),
      write: ({ days, cities, perGuestOver, ...v }) => ({ ...v, name: v.labelEn, conditions: { ...(days ? { days } : {}), ...(cities.length ? { cities } : {}), ...(perGuestOver !== null ? { per_guest_over: perGuestOver } : {}) } }) });
    return [toMore(), title(t('Price rules'), addButton(t('New price rule'), () => open())), h('p.hint', t('These build the website estimate and your suggested quote. Without rules, customers see only the starting price and you set the rest.')),
      h('section.card', list(records.map((r) => editRow(name(r, 'label'), `${T[r.rule_type]} · ${amountOf(r)}`, r.is_active, () => open(r), [t('In use'), t('Off')])), t('No price rules yet.')))];
  }
  async function promotions() {
    const [{ records }, c] = await Promise.all([api('manager/records?type=promotion'), api('admin/content')]);
    const F = [{ key: 'code', label: t('Code'), required: true, hint: t('Letters and numbers') }, packageField(c), { key: 'nameEn', label: t('Name customers see (English)'), required: true }, { key: 'nameEs', label: t('Name customers see (Spanish)'), required: true }, { key: 'amountCents', label: t('Amount off'), type: 'money', hint: t('Use an amount or a percentage') }, { key: 'percentBps', label: t('Percentage off'), type: 'percent' }, { key: 'startsOn', label: t('From date'), type: 'date' }, { key: 'endsOn', label: t('Until date'), type: 'date' }, { key: 'minSubtotalCents', label: t('Smallest order'), type: 'money' }, { key: 'maxRedemptions', label: t('How many times'), type: 'number', min: 1 }, { key: 'isActive', label: t('Code works now'), type: 'check' }];
    const open = (r) => recordEditor('promotion', r ? r.code : t('New code'), F, r, { values: { isActive: true }, write: (v) => ({ ...v, code: String(v.code || '').toUpperCase().replace(/\s/g, '') }) });
    return [toMore(), title(t('Promotions'), addButton(t('New code'), () => open())), h('section.card', list(records.map((r) => editRow(r.code, [name(r), amountOf(r), r.ends_on && `${t('until')} ${day(r.ends_on)}`].filter(Boolean).join(' · '), r.is_active, () => open(r), [t('Works'), t('Off')])), t('No codes yet. Customers type a code in the event planner.')))];
  }
  async function agreement() {
    const { records } = await api('manager/records?type=contract_template'), used = records.find((r) => r.status === 'approved');
    const hint = t('These are filled in for each booking: {customer}, {date}, {total}, {deposit}');
    const F = [{ key: 'name', label: t('Name for your list'), required: true, wide: true }, { key: 'titleEn', label: t('Title in English'), required: true }, { key: 'titleEs', label: t('Title in Spanish'), required: true }, { key: 'bodyEn', label: t('Text in English'), type: 'area', rows: 12, required: true, hint }, { key: 'bodyEs', label: t('Text in Spanish'), type: 'area', rows: 12, required: true }];
    const open = (r) => recordEditor('contract_template', t('Edit draft'), F, r);
    const fresh = () => recordEditor('contract_template', t('New version'), F, null, { values: used ? fromRow(F, used) : {} });
    const look = (r) => h('button.link', { type: 'button', onclick: () => dialog(name(r, 'title'), h('p.quote-text', name(r, 'body'))) }, t('Read it'));
    const draft = (r) => [h('button.link', { type: 'button', onclick: () => open(r) }, t('Edit')), act(t('Use this version'), async () => { await api('manager/records', 'PATCH', { type: 'contract_template', id: r.id, action: 'approve' }); draw(true); }, { kind: 'small', confirm: t('New bookings will use this text. Have you checked both languages?') })];
    return [toMore(), title(t('Agreement'), addButton(t('New version'), fresh)), h('section.card', { class: used ? 'ok' : 'warn' }, h('p.next', used ? t('In use: {name}', { name: used.name }) : t('No agreement in use')), h('p.hint', t('Customers sign the version in use. Signed copies never change. Have a lawyer read the text before you use it with real customers.')), used && h('div.row', look(used))),
      card(t('Drafts and old versions'), list(records.filter((r) => r !== used).map((r) => h('li', h('div.item', h('strong', r.name), h('small', r.status === 'draft' ? t('Draft') : t('Old version')), h('span.end.row', r.status === 'draft' ? draft(r) : look(r))))), t('No drafts.')))];
  }
  async function wording() {
    const { records, defaults } = await api('manager/records?type=message_template'), mine = new Map(records.map((r) => [r.key, r]));
    const F = [...two('subject', t('Subject'), 'text', must), ...two('body', t('Message'), 'area', { required: true, rows: 9 }), { key: 'isEnabled', label: t('Use my wording'), type: 'check' }];
    const open = (x) => {
      const r = mine.get(x.key);
      recordEditor('message_template', x.subject[lang()], F, r, { values: { subjectEn: x.subject.en, subjectEs: x.subject.es, bodyEn: x.body.en, bodyEs: x.body.es, isEnabled: true }, write: (v) => (r ? v : { key: x.key, ...v }), intro: h('p.hint', t('Keep the words in braces: they are filled in for each customer. Delete your version to go back to the original.')) });
    };
    const rows = (team) => h('ul.rows', defaults.filter((x) => (x.audience === 'team') === team).map((x) => editRow(x.subject[lang()], '', mine.get(x.key)?.is_enabled, () => open(x), [t('Your wording'), t('Original')])));
    return [toMore(), title(t('Message wording')), h('div.cols.two', card(t('Messages to customers'), rows(false)), card(t('Alerts to your team'), rows(true)))];
  }

  // ---------------------------------------------------------- reports
  let repFrom = null, repTo = null;
  async function reports() {
    repTo = repTo || today(); repFrom = repFrom || addDays(repTo, -90);
    const r = await api(`manager/reports?from=${repFrom}&to=${repTo}`);
    const month = (m, long) => cap(fmt({ timeZone: 'UTC', month: long ? 'long' : 'short', ...(long ? { year: 'numeric' } : {}) }, noon(`${m}-01`)));
    const bars = (key, show, label) => {
      const max = Math.max(1, ...r.months.map((m) => m[key]));
      return h('div.chart', h('div.bars', { role: 'group', 'aria-label': label }, r.months.map((m) => h('button.bar', { type: 'button', 'aria-label': `${month(m.month, true)}: ${show(m[key])}` }, h('span.tip', `${month(m.month, true)}: ${show(m[key])}`), m[key] === max && h('b', show(m[key])), h('i', { style: `height:${(Math.max(0, m[key]) / max) * 84}%` })))), h('div.bar-names', { 'aria-hidden': 'true' }, r.months.map((m) => h('span', month(m.month)))));
    };
    const small = (xs, empty) => (xs.length ? h('table', h('tbody', xs.map(([k, n]) => h('tr', h('td', k), h('td.r', n))))) : h('p.empty', empty));
    const csv = () => {
      const rows = [['month', 'received_usd', 'events'], ...r.months.map((m) => [m.month, (m.receivedCents / 100).toFixed(2), m.events])];
      h('a', { href: URL.createObjectURL(new Blob([rows.map((x) => x.join(',')).join('\n')], { type: 'text/csv' })), download: `tc-tacos-${repFrom}-${repTo}.csv` }).click();
    };
    const tiles = [[money(r.receivedCents), t('received')], [money(r.refundedCents), t('refunded')], [money(r.bookedCents), t('booked value')], [money(r.outstandingCents), t('still to collect')], [r.requests, t('requests')], [r.quotesSent, t('quotes sent')], [r.quotesAccepted, t('quotes accepted')], [r.bookingsConfirmed, t('bookings confirmed')]];
    const none = t('No events in these dates.');
    return [toMore(), title(t('Reports'), h('button.btn.quiet.small', { type: 'button', onclick: csv }, t('Download CSV'))),
      h('section.card', form([{ key: 'from', label: t('From'), type: 'date', required: true }, { key: 'to', label: t('To'), type: 'date', required: true }], { values: { from: repFrom, to: repTo }, submit: t('Show'), save: async (v) => { repFrom = v.from; repTo = v.to; await draw(true); } })),
      h('div.tiles', tiles.map(([a, b]) => h('div', h('span.big.num', a), h('span', b)))),
      h('div.cols.more-grid', card(t('Money received by month'), bars('receivedCents', money, t('Money received by month'))), card(t('Events by month'), bars('events', String, t('Events by month')))),
      h('details.card', h('summary', t('Monthly numbers as a table')), h('table', h('thead', h('tr', h('th', t('Month')), h('th.r', t('Received')), h('th.r', t('Events')))), h('tbody', r.months.map((m) => h('tr', h('td', month(m.month, true)), h('td.r', money(m.receivedCents)), h('td.r', m.events)))))),
      h('div.cols.more-grid', card(t('Events by kind'), small(r.byType.map((x) => [KIND()[x.type] || x.type, x.events]), none)), card(t('Events by package'), small(r.byPackage.map((x) => [x[lang()], x.events]), none)), card(t('Where requests came from'), small(r.sources.map((x) => [SOURCE()[x.source] || x.source, x.requests]), t('No requests in these dates.'))))];
  }

  // ---------------------------------------------------------- commission
  async function commission() {
    const d = await api('manager/commissions'), on = d.terms.isActive, n = money(d.terms.amountCents);
    return [toMore(), title(t('Agency commission')), h('section.card', { class: on ? 'ok' : 'warn' }, h('p.next', on ? t('{n} per booking, for {who}', { n, who: d.terms.agencyName }) : t('The commission agreement is not active')), h('p', t('One commission is added when a booking is confirmed and its deposit is paid. If everything is refunded, it is reversed. The agency sees booking numbers and dates, never customer details.')),
      app.me().role === 'owner' && h('div.row', act(on ? t('Stop new commissions') : t('Approve the agreement'), async () => { await api('manager/commissions', 'PATCH', { isActive: !on }); draw(true); }, { kind: on ? 'quiet small' : 'small', confirm: on ? t('New bookings will not add a commission. Earlier ones stay.') : t('Each new paid booking will add {n} to what you owe the agency.', { n }) }))),
    window.TCMStatement(d, { canSettle: app.me().role === 'owner', reload: () => draw(true) })];
  }

  // ---------------------------------------------------------- outbox, connections, accounts
  const NSTATE = () => ({ pending: [t('Waiting'), 'hot'], processing: [t('Sending'), 'hot'], sent: [t('Sent'), 'go'], simulated: [t('Test only'), 'go'], delivered: [t('Delivered'), 'go'], read: [t('Read'), 'go'], failed: [t('Failed'), 'hot'], blocked: [t('Not sent'), ''], cancelled: [t('Cancelled'), ''], skipped: [t('Not sent'), ''] });
  async function sent() {
    const { outbox } = await api('manager/notifications?outbox=1'), CH = { email: t('Email'), sms: t('Text'), push: t('Phone alert') };
    const when = (n) => (n.status === 'pending' && Date.parse(n.scheduledFor) > Date.now() ? `${t('planned for')} ${stamp(n.scheduledFor)}` : stamp(n.sentAt || n.createdAt));
    return [toMore(), title(t('Sent messages')), app.env() === 'demo' && h('p.hint', t('This is the demo. These messages are only stored here: no email, text or alert leaves the system.')),
      h('section.card', list(outbox.map((n) => h('li', h('details', h('summary', h('span', h('strong', n.subject || n.template), h('br'), h('span.hint', [CH[n.channel], n.name, when(n)].filter(Boolean).join(' · ')), ' ', tag(NSTATE()[n.status]))), n.error && h('p.err', n.error), h('p.quote-text', n.body)))), t('Nothing sent yet.')))];
  }
  const ABOUT = () => ({ payments: t('Which service takes online payments.'), stripe: t('Card payments, with the agency fee split automatically.'), paypal: t('PayPal payments.'), email: t('Quotes, confirmations and reminders by email.'), sms: t('Texts to customers who asked for them.'), web_push: t('Alerts on your phone.'), google_calendar: t('Copies confirmed events to your Google Calendar.'), n8n: t('Runs scheduled work and automations.'), assistant: t('Smarter answers in the chat. Without it, the chat uses your FAQ.'), ads: t('Measures which ads bring requests.') });
  const GUIDE = () => t('Full steps: docs/INTEGRATION_SETUP_GUIDE.md.');
  const STEPS = () => ({
    stripe: [t('Tony signs in to Stripe and finishes the account (bank, identity).'), t('Copy his account ID (acct_…) into this screen.'), t('Server settings: STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET.'), t('Test connection, then choose Stripe as the payment service.'), GUIDE()],
    paypal: [t('Create an app in the PayPal Developer Dashboard (sandbox first).'), t('Server settings: PAYPAL_CLIENT_ID, PAYPAL_CLIENT_SECRET, PAYPAL_WEBHOOK_ID.'), t('Choose sandbox or live here, then Test connection.'), GUIDE()],
    email: [t('Create a Resend account and verify the sending domain.'), t('Server settings: EMAIL_API_KEY and EMAIL_FROM.'), t('Enter the reply-to address here, then Test connection.'), GUIDE()],
    sms: [t('Create a Twilio account and buy a number that can text.'), t('Server settings: SMS_ACCOUNT_ID, SMS_API_KEY, SMS_FROM.'), t('Test connection.'), GUIDE()],
    google_calendar: [t('Create a Google service account and download its key.'), t('Share Tony’s calendar with the service account email.'), t('Server setting: GOOGLE_SERVICE_ACCOUNT_JSON; calendar ID here.'), t('Test connection.'), GUIDE()],
    web_push: [t('Generate a key pair once (setup guide).'), t('Server settings: VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT.'), t('Test connection.'), GUIDE()],
    assistant: [t('Create an OpenAI API key with a spending limit.'), t('Server setting: OPENAI_API_KEY; model name here.'), t('Test connection.'), GUIDE()],
    n8n: [t('Publish the “TC Tacos: event receiver” workflow in n8n.'), t('Server settings: N8N_WEBHOOK_URL (its Production URL) and N8N_WEBHOOK_SECRET.'), t('Test connection.'), GUIDE()],
  });
  async function connections() {
    const d = await api('manager/integrations'), a = d.automation, demo = d.environment === 'demo';
    const LABEL = { provider: t('Payment service'), accountId: t('Stripe account ID'), environment: t('PayPal environment'), replyTo: t('Replies go to'), calendarId: t('Calendar ID'), model: t('AI model'), googleTagId: t('Google tag ID'), metaPixelId: t('Meta pixel ID') };
    const CHOICES = { provider: [...(demo ? [['simulated', t('Simulated')]] : []), ['stripe', 'Stripe'], ['paypal', 'PayPal']], environment: [['sandbox', 'sandbox'], ['live', 'live']] };
    const open = (i) => {
      const modes = { disabled: t('Off'), ...(demo ? { simulated: t('Simulated') } : { live: t('On') }) };
      const fields = [{ key: 'mode', label: t('Status'), type: 'select', options: options(modes), wide: true }, ...i.configFields.map((k) => (CHOICES[k] ? { key: k, label: LABEL[k], type: 'select', options: [[null, t('None')], ...CHOICES[k]] } : { key: k, label: LABEL[k] || k }))];
      const test = d.canEdit && i.testable && act(t('Test connection'), async () => { const r = await api('manager/integrations', 'POST', { provider: i.provider, action: 'test' }); s.close(); toast(r.result.message, !r.result.ok); draw(true); }, { kind: 'quiet' });
      const s = dialog(i.displayName, h('p', ABOUT()[i.provider]), h('p', tag(state(i)), i.lastTest && h('span.hint', ' ', t('Last test'), ' ', stamp(i.lastTest.at), ': ', i.lastTest.message)), STEPS()[i.provider] && h('details', h('summary', t('How to connect')), h('ol', STEPS()[i.provider].map((x) => h('li', x)))), test && h('div.row', test), i.missing.length > 0 && h('div', h('h3', t('Still missing for real use')), h('ul', i.missing.map((m) => h('li.hint', m)))), h('p.hint', t('Secret keys are added on the server, never here.')),
        d.canEdit ? form(fields, { values: { mode: i.mode, ...i.config }, save: async ({ mode, ...config }) => { await api('manager/integrations', 'PATCH', { provider: i.provider, ...(mode !== i.mode ? { mode } : {}), config: Object.fromEntries(Object.entries(config).map(([k, x]) => [k, x ?? ''])) }); s.close(); toast(t('Saved.')); draw(true); } }) : h('p', t('Only the owner can change connections.')));
    };
    const STATUS = () => ({ not_configured: [t('Not configured'), ''], configured_unverified: [t('Configured, not tested'), 'hot'], demo: [t('Demo mode'), 'go'], connected: [t('Connected'), 'go'], failed: [t('Connection failed'), 'hot'], live: [t('Live and on'), 'go'] });
    const state = (i) => STATUS()[i.status] || [t('Off'), ''];
    const retry = d.canEdit && (a.stuck > 0 || a.messagesFailed > 0) && act(t('Try stuck work again'), async () => { const r = await api('manager/integrations', 'POST', { action: 'retry_stuck' }); toast(t('{n} put back in the queue.', { n: r.retried.events + r.retried.messages })); draw(true); }, { kind: 'quiet small' });
    const reset = act(t('Reset the demo'), async () => { await api('demo/reset', 'POST', { confirm: 'RESET' }); go('#/'); }, { kind: 'quiet small danger', confirm: t('Remove everything you tested and restore the demo?'), done: t('Demo restored.') });
    return [toMore(), title(t('Connections')), h('div.cols.two', card(t('Services'), h('ul.rows', d.integrations.filter((i) => ABOUT()[i.provider]).map((i) => h('li', h('button.item', { type: 'button', onclick: () => open(i) }, h('strong', i.displayName), h('small', ABOUT()[i.provider]), h('span.end', tag(state(i)))))), h('li', h('div.item', h('strong', t('Wallets (Apple Pay, Google Pay, Venmo)')), h('small', t('Come with Stripe or PayPal. Nothing to set here.')), h('span.end', tag(STATUS()[d.wallets.status])))))),
      h('div.cols', h('section.card', { class: a.stuck || a.oldestWaitingMinutes > 30 ? 'warn' : 'ok' }, h('h2', t('Automatic work')), facts([[t('Waiting'), a.waiting + a.messagesWaiting], [t('Will retry'), a.failed], [t('Gave up'), a.stuck], [t('Messages failed'), a.messagesFailed], [t('Not sent, service off'), a.messagesBlocked]]), retry && h('div.row', retry), h('p.hint', t('Messages go out right after each action. Reminders and retries need the scheduled job.')), h('p.hint', d.automationSecret ? t('The scheduled job can connect.') : t('The scheduled job is not connected yet.'))),
        demo && card(t('Demo data'), h('p.hint', t('Puts back the original fictional customers and bookings. Your test requests are removed.')), h('div.row', reset))))];
  }
  async function accounts() {
    const { users } = await api('admin/users'), me = app.me(), R = { owner: t('Owner'), admin: t('Administrator'), staff: t('Crew'), agency: t('Agency') };
    const CAN = { staff: t('Crew: only their schedule'), admin: t('Administrator: everything except connections'), owner: t('Owner: everything') };
    const roles = me.role === 'owner' ? ['staff', 'admin', 'owner'] : ['staff'];
    const add = () => {
      const s = dialog(t('Add an account'), form([{ key: 'fullName', label: t('Name'), required: true }, { key: 'role', label: t('What they can use'), type: 'select', options: roles.map((r) => [r, CAN[r]]) }, { key: 'email', label: t('Email'), type: 'email', required: true }, { key: 'phone', label: t('Phone'), type: 'tel' }], { submit: t('Create account'), save: async (v) => {
        const r = await api('admin/users', 'POST', clean(v));
        s.close(); await draw(true);
        dialog(t('Temporary password'), h('p', t('Give it to {name} in person or by phone. It is shown only once, and they choose their own when they sign in.', { name: v.fullName })), h('input.input', { value: r.temporaryPassword, readOnly: true, 'aria-label': t('Temporary password'), onfocus: (e) => e.target.select() }));
      } }));
    };
    const off = (u) => (!u.isActive ? tag([t('Off'), '']) : u.id !== me.id && roles.includes(u.role) && act(t('Turn off'), async () => { await api(`admin/users?id=${u.id}`, 'DELETE'); draw(true); }, { kind: 'quiet small danger', confirm: t('{name} will be signed out and cannot sign in again.', { name: u.fullName }) }));
    return [toMore(), title(t('Accounts'), addButton(t('Add an account'), add)), h('section.card', h('ul.rows', users.filter((u) => R[u.role]).map((u) => item(null, u.fullName, [R[u.role], u.email, u.lastLoginAt && `${t('last sign-in')} ${stamp(u.lastLoginAt)}`].filter(Boolean).join(' · '), off(u)))))];
  }

  // ---------------------------------------------------------- notifications
  async function notifications() {
    const [d, p] = await Promise.all([api('manager/notifications'), api('manager/push')]), TOPIC = { requests: t('New requests'), quotes: t('Quote answers'), bookings: t('Bookings'), payments: t('Payments'), messages: t('Messages') };
    const CH = { push: t('Phone alert'), email: t('Email'), sms: t('Text') };
    const topics = [...new Set(d.preferences.map((x) => x.topic))], pref = new Map(d.preferences.map((x) => [`${x.topic}:${x.channel}`, x.enabled]));
    const box = (topic, channel) => h('input', { type: 'checkbox', checked: pref.get(`${topic}:${channel}`), 'aria-label': `${TOPIC[topic]}, ${CH[channel]}`, onchange: async (e) => {
      const el = e.target;
      try { await api('manager/notifications', 'PATCH', { preferences: [{ topic, channel, enabled: el.checked }] }); toast(t('Saved.')); } catch (err) { el.checked = !el.checked; toast(says(err), true); }
    } });
    const readAll = act(t('Mark all read'), async () => { await api('manager/notifications', 'PATCH', { readAll: true }); app.setCount('notifications', 0); draw(true); }, { kind: 'quiet small' });
    return [toMore(), title(t('Notifications'), d.notifications.some((n) => n.status !== 'read') && readAll),
      h('div.cols.two', h('section.card', list(d.notifications.map((n) => item(n.link ? n.link.replace(/^[^#]*/, '') : null, n.subject, [n.body, stamp(n.at)].filter(Boolean).join(' · '), n.status !== 'read' && tag([t('New'), 'hot']))), t('No alerts yet.'))),
        h('div.cols', card(t('Alerts on this phone'), pushBox(p)), card(t('What you want to hear about'), h('table.prefs', h('thead', h('tr', h('th', t('Topic')), Object.values(CH).map((c) => h('th', c)))), h('tbody', topics.map((x) => h('tr', h('td', TOPIC[x] || x), Object.keys(CH).map((c) => h('td', box(x, c))))))), h('p.hint', t('Alerts inside the app are always on.')))))];
  }
  function pushBox(p) {
    if (p.mode === 'simulated') return h('p.hint', t('Demo: phone alerts are simulated and listed under Sent messages.'));
    if (p.mode !== 'live') return h('p.hint', t('Phone alerts are not connected yet. See Connections.'));
    if (!('serviceWorker' in navigator && 'PushManager' in window)) return h('p.hint', t('Install the app on your home screen first, then open it there to turn on alerts.'));
    const turnOn = act(t('Turn on alerts here'), async () => {
      if (await Notification.requestPermission() !== 'granted') throw Object.assign(new Error(t('Alerts are blocked in this browser. Allow them in its settings.')), { status: 0 });
      const reg = await navigator.serviceWorker.ready, raw = atob(p.publicKey.replace(/-/g, '+').replace(/_/g, '/'));
      const sub = await reg.pushManager.getSubscription() || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: Uint8Array.from(raw, (c) => c.charCodeAt(0)) }), j = sub.toJSON();
      await api('manager/push', 'POST', { endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth, device: navigator.userAgentData?.platform || navigator.platform || 'Phone' });
      draw(true);
    }, { done: t('Alerts are on.') });
    return h('div.cols', p.devices.length > 0 && h('ul.rows', p.devices.map((x) => item(null, x.device || t('Device'), stamp(x.createdAt), act(t('Remove'), async () => { await api(`manager/push?id=${x.id}`, 'DELETE'); draw(true); }, { kind: 'quiet small' })))), h('div.row', turnOn));
  }

  return { website, announcements, menu, packages, faq, rules, prices, promotions, agreement, wording, reports, commission, sent, connections, accounts, notifications };
};
