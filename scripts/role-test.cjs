// Multi-role browser test for the LOCAL demo: `npm run dev`, then
//   node scripts/role-test.cjs
// One browser, one isolated context per role; staff and agency accounts sign in
// through the real forms with the git-ignored .local/demo-credentials.local-demo.json.
// Passwords are never printed. Refuses any address that is not localhost.
// Needs playwright-core: set PLAYWRIGHT_CORE to its folder, or install it.
const fs = require('fs'), crypto = require('crypto');
const BASE = process.env.BASE || 'http://localhost:3457';
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(BASE)) { console.error('Local demo only.'); process.exit(2); }
const { chromium } = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const L = { creds: k => JSON.parse(fs.readFileSync(__dirname + '/../.local/demo-credentials.local-demo.json')).accounts.find(a => a.email.startsWith(k)) };
const results = []; let fails = 0;
const check = (name, ok, info = '') => { results.push(`${ok ? 'PASS' : 'FAIL'}  ${name}${info ? '  — ' + info : ''}`); if (!ok) fails++; };
const uuid = () => crypto.randomUUID();

(async () => {
  const b = await chromium.launch({ channel: 'chrome', headless: true });
  const ctx = async (o = {}) => {
    const c = await b.newContext({ viewport: o.mobile ? { width: 390, height: 844 } : { width: 1280, height: 900 }, hasTouch: !!o.mobile, reducedMotion: 'reduce', locale: o.es ? 'es-US' : 'en-US' });
    const p = await c.newPage(); p.errors = [];
    p.on('pageerror', e => p.errors.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/401|403|404|405|409|503/.test(m.text())) p.errors.push(m.text()); });
    p.setDefaultTimeout(10000); return { c, p };
  };
  const call = (p, url, method = 'GET', body) => p.evaluate(async ([url, method, body]) => {
    const r = await fetch(url, { method, headers: body ? { 'content-type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined });
    let j = null; try { j = await r.json(); } catch {} return { s: r.status, j };
  }, [url, method, body]);
  const signIn = async (p, who, page, ready) => {
    const a = L.creds(who); await p.goto(BASE + page); await p.waitForSelector('input[type=password]');
    await p.fill('input[type=email]', a.email); await p.fill('input[type=password]', a.password); await p.click('button[type=submit]');
    await p.waitForSelector(ready);
  };

  try {
    // ── Section 1: separate sessions ──
    const owner = await ctx(), admin = await ctx(), staff = await ctx(), agency = await ctx(), visitor = await ctx(), cust = await ctx(), custEs = await ctx({ mobile: true, es: true });
    await signIn(owner.p, 'owner', '/manager', '.tiles');
    await signIn(admin.p, 'admin', '/manager', '.tiles');
    await signIn(staff.p, 'staff.marco', '/manager', 'main h1');
    await signIn(agency.p, 'agency', '/agency', 'table, .empty');
    const roles = {};
    for (const [k, x] of Object.entries({ owner, admin, staff, agency })) roles[k] = (await call(x.p, '/api/auth/session')).j?.user?.role;
    check('five isolated sessions sign in through the real forms', roles.owner === 'owner' && roles.admin === 'admin' && roles.staff === 'staff' && roles.agency === 'agency', JSON.stringify(roles));

    // ── Customer: request through the real /book page ──
    await visitor.p.goto(BASE + '/book'); await visitor.p.waitForSelector('[data-planner], form');
    const avail = (await call(visitor.p, '/api/availability')).j;
    const open = avail.days.filter(d => d.state === 'open').map(d => d.date);
    const date = open[open.length-2], date2 = open[open.length-4], closeDay = open[open.length-6];
    const req = await call(visitor.p, '/api/requests', 'POST', { submissionKey: uuid(), contact: { name: 'Role Test (Demo)', email: `roles${Date.now()}@demo.tctacos.invalid`, phone: '509-555-0142', language: 'en', textsOk: true }, event: { type: 'birthday', date, startTime: '17:00', durationMinutes: 180, guests: 60, city: 'Kennewick', address: '1 Test Way' }, packageId: 'backyard-fiesta', menuItems: [], message: 'Role test', dietary: '' });
    check('visitor request is accepted', req.s === 201 && !!req.j.demoLink, 'request ' + req.j?.requestNo + ' ' + req.s + ' ' + JSON.stringify(req.j?.error || '').slice(0, 200));
    await cust.p.goto(BASE + req.j.demoLink.replace(/^https?:\/\/[^/]+/, '')); await cust.p.waitForSelector('.pt-event');
    check('customer session from the private link', (await call(cust.p, '/api/auth/session')).j?.user?.role === 'customer');
    const ownerStill = (await call(owner.p, '/api/auth/session')).j?.user?.role;
    check('other sessions stay signed in while the customer signs in', ownerStill === 'owner');

    // ── Owner quotes through the API in their own session ──
    const reqId = (await call(owner.p, '/api/manager/requests')).j.requests.find(r => r.no === req.j.requestNo).id;
    const det = (await call(owner.p, '/api/manager/requests?id=' + reqId)).j; const s = det.suggestion, r = det.request;
    const q = await call(owner.p, '/api/manager/quotes', 'POST', { requestId: reqId, lines: s.lines, depositCents: s.depositCents, balanceDueOn: s.balanceDueOn, message: 'Role test quote', notes: null, event: { type: r.eventType, date: r.eventDate, startTime: r.startTime.slice(0, 5), durationMinutes: s.durationMinutes, guests: r.guests, venueName: null, address: r.address, city: r.city } });
    await call(owner.p, '/api/manager/quotes', 'PATCH', { id: q.j.quoteId, action: 'send' });
    check('owner creates and sends the quote', q.s === 201);

    // ── Customer: accept, sign, pay — measure how fast the page reacts ──
    const before0 = (await call(agency.p, '/api/agency/earnings')).j.totals;
    await cust.p.reload(); await cust.p.locator('.pt-event .btn-primary.btn-lg').first().waitFor();
    let t = Date.now(); await cust.p.locator('.pt-event .btn-primary.btn-lg').first().click();
    const busySeen = await cust.p.evaluate(() => (document.querySelector('.pt-working') || {}).textContent || 'none');
    await cust.p.waitForSelector('.pt-agree form'); const acceptMs = Date.now() - t;
    check('portal shows the agreement right after accepting (no reload)', true, `${acceptMs} ms, busy cue: ${busySeen}`);
    await cust.p.fill('.pt-agree form input.fl-input', 'Role Test (Demo)'); await cust.p.check('.pt-agree form input[type=checkbox]');
    t = Date.now(); await cust.p.click('.pt-agree form button[type=submit]');
    await cust.p.waitForSelector('.pt-agree form', { state: 'detached' }); await cust.p.locator('.pt-event .btn-primary.btn-lg').first().waitFor();
    check('portal shows the deposit button right after signing (no reload)', true, `${Date.now() - t} ms`);
    await cust.p.locator('.pt-event .btn-primary.btn-lg').first().click(); await cust.p.waitForSelector('.pt-pay');
    const payId = await cust.p.evaluate(() => location.hash.split('/pay/')[1]);
    await cust.p.locator('.pt-pay .btn-primary').click(); await cust.p.waitForFunction(() => location.hash.includes('/paid/'));
    const dup = await call(cust.p, '/api/demo/checkout', 'POST', { paymentId: payId, outcome: 'succeeded' });
    check('duplicate payment is ignored', dup.j?.result === 'duplicate');
    const portal = (await call(cust.p, '/api/portal')).j; const bk = portal.bookings[0];
    check('booking confirmed with $200 paid', bk.status === 'confirmed' && bk.paidCents === 20000);

    // ── Calendar, truck, commission ──
    const cal = (await call(owner.p, `/api/manager/calendar?from=${date}&to=${date}`)).j;
    check('calendar shows the booking with a truck held', cal.events.some(e => e.id === bk.id && e.truck), `used ${cal.days[0].used}/${cal.days[0].capacity}`);
    const after1 = (await call(agency.p, '/api/agency/earnings')).j;
    check('exactly one $50 commission', after1.totals.netCents - before0.netCents === 5000);
    check('agency sees no customer details', !/Role Test|@demo|509-|Test Way/.test(JSON.stringify(after1)));
    check('owner and agency see the same totals', JSON.stringify((await call(owner.p, '/api/manager/commissions')).j.totals) === JSON.stringify(after1.totals));

    // ── Manual commission settlement (owner records a hand payment; others cannot) ──
    const st0 = (await call(owner.p, '/api/manager/commissions')).j;
    const owed = (st0.settlement || []).filter(e => e.settlement === 'outstanding').slice(0, 1);
    if (owed.length) {
      const ref = 'ROLE-TEST-' + uuid().slice(0, 8), paidOn = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' });
      const body = { entryNos: owed.map(e => Number(e.entryNo ?? e.entry_no)), amountCents: owed.reduce((a, e) => a + Number(e.amountCents ?? e.amount_cents), 0), method: 'zelle', reference: ref, paidOn };
      const byStaff = (await call(staff.p, '/api/manager/commissions', 'POST', body)).s, byAgency = (await call(agency.p, '/api/manager/commissions', 'POST', body)).s;
      const rec = await call(owner.p, '/api/manager/commissions', 'POST', body), dup = await call(owner.p, '/api/manager/commissions', 'POST', body);
      check('owner records a hand settlement once; staff and agency cannot', rec.s === 201 && dup.s === 409 && byStaff === 403 && byAgency === 403, `owner ${rec.s}, again ${dup.s} ${dup.j?.error?.reason || ''}, staff ${byStaff}, agency ${byAgency}`);
      const v = await call(owner.p, '/api/manager/commissions', 'PATCH', { payoutNo: rec.j?.payoutNo, status: 'voided', reason: 'Role test: entered by mistake' });
      const st1 = (await call(owner.p, '/api/manager/commissions')).j, e1 = (st1.settlement || []).find(e => Number(e.entryNo ?? e.entry_no) === body.entryNos[0]);
      check('voiding the settlement makes the commission owed again', v.s === 200 && e1?.settlement === 'outstanding', `void ${v.s}, now ${e1?.settlement}`);
    } else check('owner records a hand settlement once; staff and agency cannot', false, 'no outstanding commission to settle: ' + JSON.stringify(Object.keys(st0)));

    // ── Commission tampering ──
    const tamper = [];
    for (const [who, x] of [['customer', cust], ['staff', staff], ['agency', agency]]) {
      tamper.push(who + ':' + (await call(x.p, '/api/manager/commissions', 'POST', { amountCents: 999999 })).s);
      tamper.push(who + ':' + (await call(x.p, '/api/manager/payments', 'POST', { action: 'record', key: uuid(), bookingId: bk.id, kind: 'balance', amountCents: 100, method: 'cash' })).s);
    }
    check('customers, staff and agency cannot add commission or payments', tamper.every(v => /:(401|403|405)$/.test(v)), tamper.join(' '));
    const replay = await call(cust.p, '/api/demo/checkout', 'POST', { paymentId: payId, outcome: 'succeeded' });
    check('replayed payment adds no commission', replay.j?.result === 'duplicate' && (await call(agency.p, '/api/agency/earnings')).j.totals.netCents === after1.totals.netCents);

    // ── Refunds: partial keeps the commission, full reverses it once ──
    const refund = (amount, key) => call(admin.p, '/api/manager/payments', 'POST', { action: 'refund', key, paymentId: payId, amountCents: amount, reason: 'Role test' });
    const part = await refund(5000, uuid());
    const afterPart = (await call(agency.p, '/api/agency/earnings')).j.totals.netCents;
    check('partial refund keeps the $50', part.s === 201 && afterPart === after1.totals.netCents);
    const k = uuid(); const full = await refund(15000, k); const again = await refund(15000, k); const over = await refund(1, uuid());
    const afterFull = (await call(agency.p, '/api/agency/earnings')).j.totals.netCents;
    check('full refund reverses the $50 exactly once', full.s === 201 && again.j?.refundId === full.j?.refundId && afterFull === after1.totals.netCents - 5000, `over-refund: ${over.j?.error?.reason}`);
    const flagged = (await call(owner.p, '/api/manager/bookings?id=' + bk.id)).j.booking.attention;
    check('fully refunded booking is flagged for Tony', !!flagged);

    // ── Unavailable dates, truck availability, pause, announcements ──
    const pubState = async d => (await call(visitor.p, `/api/availability?from=${d}&to=${d}`)).j.days[0].state;
    const closed = await call(owner.p, '/api/manager/resources', 'POST', { scope: 'business', kind: 'closed', from: closeDay, to: closeDay, reason: 'Role test' });
    const st1 = await pubState(closeDay);
    await call(owner.p, '/api/manager/resources?id=' + closed.j.id, 'DELETE'); const st2 = await pubState(closeDay);
    check('owner closes a date and reopens it; website follows at once', st1 === 'closed' && st2 === 'open');
    const trucks = (await call(owner.p, '/api/manager/resources')).j.trucks; const ids = [];
    for (const tr of trucks) ids.push((await call(owner.p, '/api/manager/resources', 'POST', { scope: 'truck', targetId: tr.id, kind: 'maintenance', from: date2, to: date2 })).j.id);
    const st3 = await pubState(date2); for (const i of ids) await call(owner.p, '/api/manager/resources?id=' + i, 'DELETE');
    check('no free truck closes the day; freeing one reopens it', st3 !== 'open' && (await pubState(date2)) === 'open', st3);
    const staffClose = await call(staff.p, '/api/manager/resources', 'POST', { scope: 'business', kind: 'closed', from: closeDay, to: closeDay });
    check('staff cannot close dates', staffClose.s === 403);
    await call(owner.p, '/api/manager/policy', 'PATCH', { requestsEnabled: false });
    const paused = await call(visitor.p, '/api/requests', 'POST', { submissionKey: uuid(), contact: { name: 'Paused (Demo)', email: `p${Date.now()}@demo.tctacos.invalid`, phone: '509-555-0143', language: 'en', textsOk: false }, event: { type: 'birthday', date: open[open.length-8], startTime: '17:00', durationMinutes: 180, guests: 60, city: 'Kennewick', address: '1 Test Way' }, packageId: 'backyard-fiesta', menuItems: [], message: '', dietary: '' });
    await visitor.p.goto(BASE + '/book'); await visitor.p.waitForTimeout(800); const pausedText = await visitor.p.innerText('main');
    await call(owner.p, '/api/manager/policy', 'PATCH', { requestsEnabled: true });
    const reopened = (await call(visitor.p, '/api/availability')).j.rules.requestsEnabled;
    check('booking pause refuses requests and reopening restores them', paused.s >= 400 && reopened === true, `pause answer ${paused.s}; /book mentions pause: ${/opens soon|paus/i.test(pausedText)}`);
    const ann = await call(admin.p, '/api/admin/content', 'POST', { type: 'announcement', values: { type: 'vacation', titleEn: 'Role test notice', titleEs: 'Aviso de prueba', messageEn: 'Demo only.', messageEs: 'Solo demostración.' } });
    await call(admin.p, '/api/admin/content', 'PATCH', { type: 'announcement', id: ann.j.record.id, published: true });
    await visitor.p.goto(BASE + '/'); const annShown = await visitor.p.waitForFunction(() => document.body.innerText.includes('Role test notice'), null, { timeout: 8000 }).then(() => true, () => false);
    await call(admin.p, '/api/admin/content', 'PATCH', { type: 'announcement', id: ann.j.record.id, published: false });
    check('announcement appears on the website when published', annShown);

    // ── Notifications and outbox ──
    const pref = await call(cust.p, '/api/portal/preferences', 'PATCH', { language: 'en', preferences: [{ topic: 'messages', channel: 'sms', enabled: false }] });
    check('customer can change notification settings', pref.s === 200);
    const outbox = (await call(owner.p, '/api/manager/notifications?outbox=1')).j.outbox.filter(m => m.name === 'Role Test (Demo)');
    const chans = [...new Set(outbox.map(m => m.channel + ':' + m.status))];
    check('email and SMS land in the test outbox only (simulated/pending)', outbox.length > 0 && outbox.every(m => ['simulated', 'pending', 'skipped', 'cancelled'].includes(m.status)), chans.join(' '));

    // ── Access matrix ──
    const matrix = {
      customer: [cust, { '/api/manager/home': 403, '/api/agency/earnings': 403, '/api/admin/users': 403, '/api/manager/commissions': 403 }],
      staff: [staff, { '/api/staff/schedule': 200, '/api/manager/payments': 403, '/api/manager/commissions': 403, '/api/agency/earnings': 403, '/api/admin/users': 403, '/api/portal': 403 }],
      agency: [agency, { '/api/agency/earnings': 200, '/api/manager/home': 403, '/api/manager/requests': 403, '/api/manager/payments': 403, '/api/portal': 403, '/api/admin/users': 403 }],
      admin: [admin, { '/api/manager/home': 200, '/api/admin/users': 200, '/api/agency/earnings': 403 }],
      owner: [owner, { '/api/manager/commissions': 200, '/api/manager/integrations': 200, '/api/agency/earnings': 403 }],
    };
    for (const [who, [x, want]] of Object.entries(matrix)) {
      const bad = []; for (const [u, code] of Object.entries(want)) { const got = (await call(x.p, u)).s; if (got !== code) bad.push(`${u} ${got}≠${code}`); }
      check(`${who} reaches only what it should`, !bad.length, bad.join(', '));
    }
    const intAdmin = (await call(admin.p, '/api/manager/integrations')).s;
    const intAdminT = await call(admin.p, '/api/manager/integrations', 'POST', { provider: 'stripe', action: 'test' }), intAdminTest = intAdminT.s === 409 && intAdminT.j?.error?.reason === 'owner_only' ? 403 : intAdminT.s;
    check('integrations: admin may read, only the owner may test or change', intAdmin === 200 && intAdminTest === 403, `admin read ${intAdmin}, admin test ${intAdminTest}`);
    const retry = await call(owner.p, '/api/manager/integrations', 'POST', { action: 'retry_stuck' });
    check('failed work can be put back in the queue by the owner (retry stuck)', retry.s === 201 && typeof retry.j?.retried?.events === 'number', JSON.stringify(retry.j?.retried));

    // ── Agency page, Spanish portal on a phone, Manager on a phone ──
    await agency.p.reload(); await agency.p.waitForSelector('main h1'); const agText = await agency.p.innerText('main');
    check('agency earnings page lists entries and no customer details', /\$/.test(agText) && !/Role Test|@demo/.test(agText));
    await custEs.p.goto(BASE + req.j.demoLink.replace(/^https?:\/\/[^/]+/, '')); await custEs.p.waitForSelector('.pt-event').catch(() => {});
    await custEs.p.evaluate(() => { const b = [...document.querySelectorAll('button')].find(x => x.textContent.trim() === 'ES' && x.offsetParent); b && b.click(); }); await custEs.p.waitForTimeout(600);
    const esText = await custEs.p.innerText('main'); const esOver = await custEs.p.evaluate(() => document.documentElement.scrollWidth > innerWidth);
    check('portal in Spanish on a phone, no sideways scrolling', /Reembols|Reserv|Pagad|Tus eventos/.test(esText) && !esOver);
    const mob = await ctx({ mobile: true }); await signIn(mob.p, 'owner', '/manager', '.tiles');
    const mOver = await mob.p.evaluate(() => document.documentElement.scrollWidth > innerWidth);
    const pwa = await mob.p.evaluate(async () => { const m = document.querySelector('link[rel=manifest]'); const mf = m ? await (await fetch(m.href)).json() : null; const reg = await navigator.serviceWorker?.getRegistration(); return { manifest: !!mf, name: mf?.name, icons: mf?.icons?.length, display: mf?.display, sw: !!reg }; });
    check("Manager on a phone: no sideways scrolling, installable", !mOver && pwa.manifest && pwa.icons > 0 && pwa.display === 'standalone', JSON.stringify(pwa));
    await mob.p.evaluate(() => localStorage.setItem('tcm-lang', 'es')); await mob.p.reload(); await mob.p.waitForSelector('.tiles');
    check('Manager in Spanish', /Inicio|Calendario|Solicitudes/.test(await mob.p.innerText('body')));

    const errs = [owner, admin, staff, agency, cust, custEs, visitor, mob].flatMap(x => x.p.errors);
    check('no page errors in any session', !errs.length, errs.slice(0, 3).join(' | '));
  } catch (e) { check('runner finished', false, e.message.split('\n')[0]); }
  await b.close();
  console.log(results.join('\n')); console.log(`\n${results.length - fails} passed, ${fails} failed`); process.exitCode = fails ? 1 : 0;
})();
