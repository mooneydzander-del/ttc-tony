/* ============================================================
   TC TACOS — BOOKING   booking.js
   ------------------------------------------------------------
   Static site (no build step). This file is the single place
   the Calendly link and contact details are configured.

   >>> TO GO LIVE: replace CALENDLY_URL with Tony's real
       Calendly event link, commit, and push. <<<

   The URL below is the TEST account that was already in the
   site. It has NOT been changed or invented.
   ============================================================ */

var TC_BOOKING = {
  // Calendly "reserve your date" event (collects the $200 deposit).
  // Set to '' to hide the embed and fall back to phone / email only.
  CALENDLY_URL: 'https://calendly.com/cinemlanding/reserve-tc-tacos-catering-test',

  // The planner on the site pre-fills these Calendly invitee questions.
  // Calendly numbers custom questions a1…a10 in the order they appear on
  // the event, so Tony's event should ask, in this order:
  //   1 Type of event   2 Number of guests   3 Event location
  //   4 Package         5 Menu choices       6 Notes / dietary needs
  CALENDLY_ANSWERS: { eventType: 'a1', guests: 'a2', location: 'a3', package: 'a4', menu: 'a5', notes: 'a6' },

  PHONE_DISPLAY: '(509) 713-3555',
  TEL_HREF: 'tel:+15097133555',
  SMS_HREF: 'sms:+15097133555',
  EMAIL: 'tctacoscatering@yahoo.com',

  // How long to wait for Calendly's script before showing the error state
  LOAD_TIMEOUT_MS: 12000
};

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
    if (typeof window.fbq === 'function' && name === 'booking_scheduled') window.fbq('track', 'Schedule');
  } catch (e) { /* analytics must never break the page */ }
}
window.track = track;

/* ============================================================
   UTM attribution — read once on landing, kept for the visit
   (sessionStorage only), passed to Calendly so the consultation
   record shows which ad / post the customer came from.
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

/* ============================================================
   Calendly booking component
   ------------------------------------------------------------
   Markup contract (index.html, #book):
     [data-booking]           wrapper
       [data-booking-embed]   where the inline widget mounts
       [data-booking-state]   loading / error / success messages
       [data-booking-link]    direct-link fallback (href set here)
   Behaviour:
     • Calendly's script + CSS load only after the visitor finishes the
       planner (or skips ahead) — never on initial page load.
     • The planner's answers are passed to Calendly as prefilled
       invitee answers, so nothing is typed twice. Editing the plan
       remounts the calendar with the new answers.
     • Loading state while the script/iframe load; error state with
       direct link + phone if the script fails or times out.
     • Listens for Calendly postMessage events from the verified
       https://calendly.com origin only.
     • calendly.event_scheduled fires the 'booking_scheduled'
       conversion ONCE per appointment (deduped by event URI).
   ============================================================ */
(function () {
  var CAL_ORIGIN = 'https://calendly.com';
  var SCRIPT_SRC = 'https://assets.calendly.com/assets/external/widget.js';
  var CSS_HREF   = 'https://assets.calendly.com/assets/external/widget.css';

  var root, embed, stateEl, started = false, mounted = false, timer = null, lastPrefill = {};

  function setState(name) {
    if (!root) return;
    root.setAttribute('data-state', name);   // idle | loading | slow | ready | error | scheduled
  }

  function loadCalendly() {
    return new Promise(function (resolve, reject) {
      if (window.Calendly && window.Calendly.initInlineWidget) return resolve();
      if (!document.querySelector('link[href="' + CSS_HREF + '"]')) {
        var l = document.createElement('link');
        l.rel = 'stylesheet'; l.href = CSS_HREF;
        document.head.appendChild(l);
      }
      var s = document.createElement('script');
      s.src = SCRIPT_SRC; s.async = true;
      s.onload = function () { window.Calendly ? resolve() : reject(new Error('Calendly missing')); };
      s.onerror = function () { reject(new Error('Calendly script blocked or offline')); };
      document.head.appendChild(s);
    });
  }

  /* Second "ready" signal that doesn't depend on Calendly's postMessage:
     once the scheduling iframe has loaded, drop our overlay so a slow or
     missing message can never hide a working calendar. */
  function markReady() {
    mounted = true;
    clearTimeout(timer);
    // also recovers from a timeout "error" if the calendar arrives late
    var s = root && root.getAttribute('data-state');
    if (s === 'loading' || s === 'slow' || s === 'error') setState('ready');
  }
  function watchIframeLoad() {
    function hook(ifr) { ifr.addEventListener('load', markReady, { once: true }); }
    var existing = embed.querySelector('iframe');
    if (existing) return hook(existing);
    var mo = new MutationObserver(function () {
      var ifr = embed.querySelector('iframe');
      if (ifr) { mo.disconnect(); hook(ifr); }
    });
    mo.observe(embed, { childList: true, subtree: true });
  }

  /* mount(prefill): load the inline calendar. Called again with new
     answers (after the visitor edits their plan) it rebuilds the embed. */
  function mount(prefill) {
    if (!root) return;
    if (prefill) lastPrefill = prefill;
    if (started) {
      if (!prefill || !window.Calendly) return;
      embed.innerHTML = '';            // remount with the updated answers
      mounted = false;
    }
    started = true;
    var url = (TC_BOOKING.CALENDLY_URL || '').trim();
    if (!url) { setState('error'); return; }

    setState('loading');
    timer = setTimeout(function () {
      // Not an error yet: keep the calendar visible and offer the direct link
      if (!mounted) { setState('slow'); track('booking_embed_slow'); }
    }, TC_BOOKING.LOAD_TIMEOUT_MS);

    loadCalendly().then(function () {
      // Calendly's documented embed options: match the site's terracotta
      window.Calendly.initInlineWidget({
        url: url + (url.indexOf('?') > -1 ? '&' : '?') + 'hide_gdpr_banner=1&primary_color=b4472d',
        parentElement: embed,
        prefill: lastPrefill,
        utm: TC_UTM
      });
      watchIframeLoad();
    }).catch(function (err) {
      clearTimeout(timer);
      setState('error');
      track('booking_embed_error', { reason: String(err && err.message || err) });
    });
  }

  /* Calendly → parent window events (origin-validated) */
  window.addEventListener('message', function (e) {
    if (e.origin !== CAL_ORIGIN) return;
    var d = e.data;
    if (!d || typeof d.event !== 'string' || d.event.indexOf('calendly.') !== 0) return;

    switch (d.event) {
      case 'calendly.event_type_viewed':
      case 'calendly.profile_page_viewed':
        markReady();
        track('booking_widget_viewed');
        break;
      case 'calendly.date_and_time_selected':
        track('booking_time_selected');
        break;
      case 'calendly.event_scheduled':
        var uri = (d.payload && d.payload.event && d.payload.event.uri) || 'unknown';
        var seen = [];
        try { seen = JSON.parse(localStorage.getItem('tc-booked') || '[]'); } catch (x) {}
        if (seen.indexOf(uri) === -1) {
          seen.push(uri);
          try { localStorage.setItem('tc-booked', JSON.stringify(seen.slice(-20))); } catch (x) {}
          track('booking_scheduled', Object.assign({ value: 1 }, TC_UTM));
        }
        mounted = true; clearTimeout(timer);
        setState('scheduled');
        var msg = root && root.querySelector('[data-booking-success]');
        if (msg) { msg.setAttribute('tabindex', '-1'); msg.focus({ preventScroll: true }); }
        break;
    }
  });

  /* Public API */
  window.TCBooking = {
    /* Every "Plan Your Event" button: go to the planner (or straight to
       the calendar if the plan is already done). */
    open: function (source) {
      track('booking_cta_click', { location: source || 'unknown' });
      var reserve = document.getElementById('reserve');
      var target = (reserve && !reserve.hidden) ? reserve : document.getElementById('book');
      var smooth = !matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (target) target.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'start' });
      var first = target === reserve ? null : document.querySelector('#planner select, #planner input');
      if (first) setTimeout(function () { first.focus({ preventScroll: true }); }, smooth ? 600 : 0);
    },
    mount: mount
  };

  document.addEventListener('DOMContentLoaded', function () {
    root    = document.querySelector('[data-booking]');
    if (!root) return;
    embed   = root.querySelector('[data-booking-embed]');
    stateEl = root.querySelector('[data-booking-state]');
    setState('idle');

    var url = (TC_BOOKING.CALENDLY_URL || '').trim();
    root.querySelectorAll('[data-booking-link]').forEach(function (a) {
      if (url) { a.href = url; } else { a.hidden = true; }
      a.addEventListener('click', function () { track('booking_direct_link_click'); });
    });
    root.querySelectorAll('[data-booking-retry]').forEach(function (b) {
      b.addEventListener('click', function () { started = false; mounted = false; embed.innerHTML = ''; mount(); });
    });

    // Every "Plan Your Event" control
    document.querySelectorAll('[data-book]').forEach(function (el) {
      el.addEventListener('click', function (e) {
        e.preventDefault();
        window.TCBooking.open(el.getAttribute('data-book'));
      });
    });

    // The calendar is mounted by planner.js once the plan is complete.
  });
})();
