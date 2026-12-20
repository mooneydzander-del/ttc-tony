/* ============================================================
   TC TACOS — BOOKING LINKS   booking.js
   ------------------------------------------------------------
   Loaded first on every page: analytics hook, campaign
   attribution and the "Plan Your Event" buttons. The calendar
   is calendar.js, the event planner is book.js (/book).
   ============================================================ */

/* ============================================================
   Analytics — privacy-conscious, no cookies set by this site.
   track() fans out to whatever is installed on the page:
     • window.dataLayer (Google Tag Manager / GA4)
     • window.va       (Vercel Web Analytics custom events)
     • window.plausible
     • window.fbq      (Meta Pixel)
   Nothing is sent if none of these are installed.
   No names, emails or phone numbers are ever passed.
   ============================================================ */
function track(name, props) {
  props = props || {};
  try {
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push(Object.assign({ event: name }, props));
    if (typeof window.va === 'function') window.va('event', { name: name, data: props });
    if (typeof window.plausible === 'function') window.plausible(name, { props: props });
    if (typeof window.fbq === 'function' && name === 'booking_request_sent') window.fbq('track', 'Lead');
  } catch (e) { /* analytics must never break the page */ }
}
window.track = track;

/* ============================================================
   UTM attribution — read once on landing, kept for the visit
   (sessionStorage only), sent with an event request so TC Tacos
   can see which ad or post the customer came from.
   ============================================================ */
var TC_UTM = (function () {
  var keys = { utm_source: 'utmSource', utm_medium: 'utmMedium', utm_campaign: 'utmCampaign', utm_content: 'utmContent', utm_term: 'utmTerm' };
  var out = {};
  try { out = JSON.parse(sessionStorage.getItem('tc-utm') || '{}'); } catch (e) { out = {}; }
  var params = new URLSearchParams(window.location.search);
  var found = false;
  Object.keys(keys).forEach(function (k) {
    var v = params.get(k);
    if (v) { out[keys[k]] = v.slice(0, 255); found = true; }
  });
  // Facebook / Google click IDs without UTMs → at least record the source
  if (!out.utmSource) {
    if (params.get('fbclid')) { out.utmSource = 'facebook'; found = true; }
    else if (params.get('gclid')) { out.utmSource = 'google'; out.utmMedium = out.utmMedium || 'cpc'; found = true; }
  }
  if (found) { try { sessionStorage.setItem('tc-utm', JSON.stringify(out)); } catch (e) {} }
  return out;
})();
window.TC_UTM = TC_UTM;

/* "Plan Your Event" buttons on the homepage ([data-book]) go to the
   calendar section; everywhere else they are plain links to /book. */
(function () {
  window.TCBooking = {
    open: function (source) {
      track('booking_cta_click', { location: source || 'unknown' });
      var section = document.getElementById('book');
      if (!section) { location.href = '/book'; return; }
      var smooth = !matchMedia('(prefers-reduced-motion: reduce)').matches;
      section.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'start' });
    }
  };
  document.addEventListener('click', function (e) {
    var el = e.target.closest && e.target.closest('[data-book]');
    if (!el) return;
    e.preventDefault();
    window.TCBooking.open(el.getAttribute('data-book'));
  });
})();
