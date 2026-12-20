/* The same commission statement for TC Tacos and for the agency.
   Owner only (opts.canSettle): record a commission paid by hand, mark it failed or voided.
   A recorded payment is the owner's record, never a verified transfer. */
(function () {
  'use strict';
  const { t, h, act, api, dialog, form, toast, money, day, stamp, today, cap, fmt, noon } = window.TCM;
  const SETTLE = () => ({
    outstanding: [t('Owed'), 'hot'], failed: [t('Payment failed, owed again'), 'hot'], paid: [t('Paid, recorded by hand'), 'go'],
    collected: [t('Collected by Stripe automatically'), 'go'], reversed: [t('Reversed: refunded before payment'), ''], reversed_after_payment: [t('Refunded after payment: the agency owes it back'), 'hot'],
  });
  const METHOD = () => ({ paypal: 'PayPal', zelle: 'Zelle', check: t('Check'), bank_transfer: t('Bank transfer'), cash: t('Cash'), other: t('Other') });
  const PSTATE = () => ({ paid: [t('Paid'), 'go'], failed: [t('Failed'), 'hot'], voided: [t('Voided'), ''] });
  const tag = (pair) => pair && h('span.tag', { class: pair[1] }, pair[0]);

  function record(d, done) {
    const open = d.settlement.filter((e) => e.settlement === 'outstanding' || e.settlement === 'failed');
    const f = form([
        ...open.map((e) => ({ key: `e${e.entryNo}`, type: 'check', value: true, label: `${t('Commission')} ${e.entryNo} · ${t('booking')} ${e.bookingNo} · ${day(e.eventDate)} · ${money(e.amountCents)}` })),
        { key: 'amountCents', label: t('Amount sent'), type: 'money', required: true, value: open.reduce((a, e) => a + e.amountCents, 0) },
        { key: 'method', label: t('How it was sent'), type: 'select', options: Object.entries(METHOD()) },
        { key: 'reference', label: t('Reference (PayPal transaction ID, check number…)'), required: true, max: 200 },
        { key: 'paidOn', label: t('Date sent'), type: 'date', required: true, value: today() },
        { key: 'note', label: t('Note'), type: 'area' },
      ], { submit: t('Record payment'), save: async (v) => {
        const entryNos = open.filter((e) => v[`e${e.entryNo}`]).map((e) => e.entryNo);
        const r = await api('manager/commissions', 'POST', { entryNos, amountCents: v.amountCents, method: v.method, reference: v.reference, paidOn: v.paidOn, note: v.note || undefined });
        s.close(); toast(t('Payment {n} recorded.', { n: r.payoutNo })); done();
      } });
    // The amount follows the ticked commissions; the owner can still type what was actually sent.
    f.addEventListener('change', (ev) => {
      if (ev.target.type !== 'checkbox') return;
      const sum = open.filter((e) => f.items[`e${e.entryNo}`].input.checked).reduce((a, e) => a + e.amountCents, 0);
      f.items.amountCents.input.value = sum / 100;
    });
    const s = dialog(t('Record a payment to the agency'),
      h('p.hint', t('Only for money you already sent, for example by PayPal or Zelle. This app does not move money: it records what you tell it. Check the payment in your PayPal or bank account first.')), f);
  }
  function change(p, status, done) {
    const s = dialog(status === 'failed' ? t('The payment failed') : t('Void this record'),
      h('p.hint', status === 'failed' ? t('For a payment that was returned or did not arrive. Its commissions become owed again.') : t('For a record entered by mistake. Its commissions become owed again. The record stays in the history.')),
      form([{ key: 'reason', label: t('Why'), required: true, wide: true, max: 300 }], { submit: status === 'failed' ? t('Mark failed') : t('Void'), save: async (v) => {
        await api('manager/commissions', 'PATCH', { payoutNo: p.no, status, reason: v.reason }); s.close(); toast(t('Saved.')); done();
      } }));
  }

  window.TCMStatement = (d, opts = {}) => {
    const month = (m) => cap(fmt({ timeZone: 'UTC', month: 'long', year: 'numeric' }, noon(`${m}-01`)));
    const demo = d.environment === 'demo' || d.payouts.some((p) => p.verification === 'simulated') || d.entries.some((e) => e.status === 'simulated');
    const x = d.totals, reload = opts.reload || (() => {});
    const tiles = [[money(x.outstandingCents), t('owed to the agency')], [money(x.paidCents), t('paid, recorded by hand')], [money(x.collectedCents), t('collected by Stripe')], [money(-Math.abs(x.reversedCents) || 0), t('reversed')]];
    const canPay = opts.canSettle && d.settlement.some((e) => e.settlement === 'outstanding' || e.settlement === 'failed');
    const row = (e) => h('tr', h('td', e.entryNo), h('td', e.bookingNo), h('td', day(e.eventDate)), h('td', tag(SETTLE()[e.settlement]), e.payoutNo && h('div.hint', `${t('Payment')} ${e.payoutNo} · ${day(e.paidOn)}`)), h('td.r', money(e.amountCents)));
    const payout = (p) => h('li', h('div',
      h('strong', `${t('Payment')} ${p.no} · ${money(p.amountCents)} · ${METHOD()[p.method] || p.method}`), ' ', tag(PSTATE()[p.status]),
      h('div.hint', [`${t('Reference')} ${p.reference}`, `${t('sent')} ${day(p.paidOn)}`, `${t('commissions')} ${p.entryNos.join(', ')}`].join(' · ')),
      h('div.hint', p.verification === 'simulated' ? t('Demo record: no money moved.') : t('Recorded by hand. Not a verified transfer.'), ' ', t('Recorded by {who} on {when}.', { who: p.recordedBy || '—', when: stamp(p.recordedAt) })),
      p.statusChangedAt && h('div.hint', t('Marked {what} by {who} on {when}: {why}', { what: PSTATE()[p.status][0].toLowerCase(), who: p.statusChangedBy || '—', when: stamp(p.statusChangedAt), why: p.statusReason })),
      p.note && h('div.hint', p.note)),
      opts.canSettle && p.status === 'paid' && h('div.row', act(t('Mark failed'), () => change(p, 'failed', reload), { kind: 'quiet small' }), act(t('Void'), () => change(p, 'voided', reload), { kind: 'quiet small danger' })));
    return h('div.cols',
      demo && h('section.card.warn', h('h2', t('Test entries only')), h('p', t('Entries marked Simulated come from demo payments. They are a record in this app, not money: nothing was paid to the agency and no bank or payment account was touched.'))),
      h('div.tiles', tiles.map(([a, b]) => h('div', h('span.big.num', a), h('span', b)))),
      (x.failedCount > 0 || x.owedBackCents > 0) && h('section.card.warn', h('h2', t('Needs attention')),
        x.failedCount > 0 && h('p', t('{n} commission payments failed and are owed again.', { n: x.failedCount })),
        x.owedBackCents > 0 && h('p', t('{n} was paid to the agency for bookings that were later refunded.', { n: money(x.owedBackCents) }))),
      h('section.card', h('div.title', h('h2', t('Every commission')), canPay && act(t('Record a payment to the agency'), async () => record(d, reload), { kind: 'small' })), d.settlement.length
        ? h('div.scroll', { tabIndex: 0, role: 'region', 'aria-label': t('Every commission') }, h('table', h('thead', h('tr', h('th', t('Entry')), h('th', t('Booking')), h('th', t('Event')), h('th', t('Status')), h('th.r', t('Amount')))), h('tbody', d.settlement.map(row))))
        : h('p.empty', t('No commissions yet. One is added with each paid booking.'))),
      h('section.card', h('h2', t('Payments to the agency')), d.payouts.length ? h('ul.rows', d.payouts.map(payout)) : h('p.empty', t('No payments recorded yet.')),
        h('p.hint', t('Stripe pays the agency automatically with each card payment. PayPal and other methods are paid by TC Tacos and recorded here.'))),
      d.months.length > 0 && h('section.card', h('h2', t('By month')), h('table', h('tbody', d.months.map((m) => h('tr', h('td', month(m.month)), h('td', m.bookings === 1 ? t('1 booking') : t('{n} bookings', { n: m.bookings })), h('td.r', money(m.netCents))))))));
  };
})();
