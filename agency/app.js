/* TC TACOS — AGENCY EARNINGS   agency/app.js
   Its own sign-in role. Shows the commission ledger and nothing else:
   the server never sends this role customer, menu or payment details. */
(function () {
  'use strict';
  const { t, h, api, act, signIn, mustChange, langSwitch, brand, money, says } = window.TCM;
  const root = document.getElementById('app'), sub = 'Agency';
  async function boot() {
    let s, d;
    try { s = await api('auth/session'); } catch (e) {
      if (e.status === 401) return signIn(root, sub, boot);
      return root.replaceChildren(h('main.gate', brand(sub), h('div.card', h('p', says(e)), h('button.btn', { type: 'button', onclick: boot }, t('Try again')))));
    }
    if (s.user.mustChangePassword) return mustChange(root, sub, boot);
    const out = act(t('Sign out'), async () => { await api('auth/logout', 'POST', {}); boot(); }, { kind: 'quiet small' });
    try { d = await api('agency/earnings'); } catch (e) {
      if (e.status !== 403) return root.replaceChildren(h('main.gate', brand(sub), h('div.card', h('p', says(e)), h('button.btn', { type: 'button', onclick: boot }, t('Try again')))));
      return root.replaceChildren(h('main.gate', brand(sub), h('div.card', h('h1', t('This account cannot open earnings')), h('p', t('Sign in with the agency account.')), out)));
    }
    root.replaceChildren(h('header.top', brand(sub), langSwitch(boot)), s.demo ? h('p.strip', t('Demo with fictional customers. No real money or messages.')) : '', h('main',
      h('div.title', h('h1', t('Agency earnings')), out),
      h('section.card', { class: d.terms.isActive ? 'ok' : 'warn' }, h('p.next', d.terms.isActive ? t('{n} for each paid booking', { n: money(d.terms.amountCents) }) : t('The commission agreement is not active')), h('p.hint', t('Earned when a booking is confirmed and its deposit is paid. Reversed if everything is refunded. TC Tacos sees this same statement.'))),
      window.TCMStatement(d)));
  }
  boot();
})();
