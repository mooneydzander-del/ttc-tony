/* The same commission statement for TC Tacos and for the agency. */
(function () {
  'use strict';
  const { t, h, money, day, stamp, cap, fmt, noon } = window.TCM;
  window.TCMStatement = (d) => {
    const month = (m) => cap(fmt({ timeZone: 'UTC', month: 'long', year: 'numeric' }, noon(`${m}-01`)));
    const tiles = [[money(d.totals.netCents), t('earned after reversals')], [money(d.totals.outstandingCents), t('not paid out yet')], [d.totals.bookings, t('paid bookings')], [money(-Math.abs(d.totals.reversedCents) || 0), t('reversed')]];
    const row = (e) => h('tr', h('td', e.no), h('td', e.bookingNo, e.kind === 'reversal' && h('div.hint', t('reversed: refunded'))), h('td', day(e.eventDate)), h('td', stamp(e.at)), h('td.r', money(e.amountCents)));
    return h('div.cols',
      h('div.tiles', tiles.map(([a, b]) => h('div', h('span.big.num', a), h('span', b)))),
      h('section.card', h('h2', t('Every commission')), d.entries.length
        ? h('div.scroll', { tabIndex: 0, role: 'region', 'aria-label': t('Every commission') }, h('table', h('thead', h('tr', h('th', t('Entry')), h('th', t('Booking')), h('th', t('Event')), h('th', t('Added')), h('th.r', t('Amount')))), h('tbody', d.entries.map(row))))
        : h('p.empty', t('No commissions yet. One is added with each paid booking.'))),
      d.months.length > 0 && h('section.card', h('h2', t('By month')), h('table', h('tbody', d.months.map((m) => h('tr', h('td', month(m.month)), h('td', t('{n} bookings', { n: m.bookings })), h('td.r', money(m.netCents))))))));
  };
})();
