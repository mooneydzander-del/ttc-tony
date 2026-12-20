/* ============================================================
   TC TACOS — CHAT SUPPORT   chat.js
   ------------------------------------------------------------
   Site chat that answers questions first, so Tony is contacted
   only when the chat can't help. Answers come from the n8n
   workflow "TC Tacos site chat support" (AI agent + memory).

   In the isolated demo environment the chat uses /api/assistant
   (the published FAQ) and never calls the n8n workflow.

   Gatekeeping:
   • Every [data-contact] link (call / text / email / chat) opens
     the chat. Tony's number and email are not in the page markup.
   • Contact unlocks when the assistant decides it can't help
     (escalate: true), or after a few messages the visitor can
     choose "Still need help? Contact Tony". If the chat service is
     unreachable, contact unlocks so nobody gets stuck.
   • Once unlocked (for this visit), the gated links work normally.
   ============================================================ */
(function () {
  'use strict';

  var CFG = {
    URL: 'https://devoted-cedar-831191.hostingersite.com/webhook/tc-tacos-chat',
    MIN_USER_MESSAGES_FOR_CONTACT: 3,
    TIMEOUT_MS: 45000,
    MAX_LEN: 800
  };

  // Assembled at runtime and only shown/used once contact is unlocked.
  var CONTACT = (function () {
    var d = ['509', '713', '3555'];
    return {
      display: '(' + d[0] + ') ' + d[1] + '-' + d[2],
      tel: 'tel:+1' + d.join(''),
      sms: 'sms:+1' + d.join(''),
      email: ['tctacoscatering', 'yahoo.com'].join('@')
    };
  })();

  /* Public contact details set by TC Tacos in the database replace the
     built-in ones. The gate above still applies to the page's links. */
  function applyContact() {
    var b = window.TC_BUSINESS || {};
    if (b.phone) {
      var n = b.phone.replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '');
      CONTACT.display = n.length === 10 ? '(' + n.slice(0, 3) + ') ' + n.slice(3, 6) + '-' + n.slice(6) : b.phone;
      CONTACT.tel = 'tel:+' + (n.length === 10 ? '1' : '') + n;
      CONTACT.sms = 'sms:+' + (n.length === 10 ? '1' : '') + n;
    }
    if (b.email) CONTACT.email = b.email;
  }

  var T = {
    en: {
      launcher: 'Chat with us',
      title: 'TC Tacos assistant',
      subtitle: 'Menu, prices and booking help',
      welcome: 'Hi there! How can we help today? Ask about our menu, prices, availability or how booking works, and you’ll get an answer right away.',
      chips: ['How do I book?', "What's on the menu?", 'Prices and deposit', 'Do you serve my area?'],
      placeholder: 'Type your question…',
      send: 'Send',
      close: 'Close chat',
      typing: 'Typing',
      stillNeed: 'Prefer to talk to Tony? Get his contact info',
      contactTitle: 'Contact Tony',
      contactNote: 'Tony will get back to you as soon as he can.',
      call: 'Call', text: 'Text', email: 'Email',
      error: "I couldn't connect just now. Here's how to reach Tony directly.",
      privacy: 'Please don’t share payment details in chat.'
    },
    es: {
      launcher: 'Chatea con nosotros',
      title: 'Asistente de TC Tacos',
      subtitle: 'Ayuda con menú, precios y reservas',
      welcome: '¡Hola! ¿En qué te podemos ayudar hoy? Pregunta sobre el menú, precios, disponibilidad o cómo reservar, y te respondemos al instante.',
      chips: ['¿Cómo reservo?', '¿Qué hay en el menú?', 'Precios y depósito', '¿Atienden mi zona?'],
      placeholder: 'Escribe tu pregunta…',
      send: 'Enviar',
      close: 'Cerrar chat',
      typing: 'Escribiendo',
      stillNeed: '¿Prefieres hablar con Tony? Ver su contacto',
      contactTitle: 'Contactar a Tony',
      contactNote: 'Tony te responderá lo antes posible.',
      call: 'Llamar', text: 'Mensaje', email: 'Correo',
      error: 'No pude conectarme ahora. Así puedes contactar a Tony directamente.',
      privacy: 'Por favor no compartas datos de pago en el chat.'
    }
  };
  function lang() { return document.documentElement.lang === 'es' ? 'es' : 'en'; }
  function t(k) { return T[lang()][k]; }
  var track = function (n, p) { if (window.track) window.track(n, p || {}); };

  /* ── State (this visit only) ─────────────────────────── */
  var KEY = 'tc-chat';
  var state;
  try { state = JSON.parse(sessionStorage.getItem(KEY) || 'null'); } catch (e) { state = null; }
  if (!state || !state.sid) {
    state = { sid: 's' + Math.random().toString(36).slice(2, 12) + Date.now().toString(36), msgs: [], userCount: 0, unlocked: false };
  }
  state.msgs = (state.msgs || []).filter(function (m) { return m.key !== 'gated'; });
  function save() { try { sessionStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {} }

  /* ── Build the widget ───────────────────────────────── */
  var root = document.createElement('div');
  root.className = 'chat';
  root.innerHTML =
    '<button type="button" class="chat-launcher" aria-expanded="false" aria-controls="chatPanel">' +
      '<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/></svg>' +
      '<span class="chat-launcher-label"></span>' +
    '</button>' +
    '<section class="chat-panel" id="chatPanel" role="dialog" aria-modal="false" aria-labelledby="chatTitle" hidden>' +
      '<header class="chat-head">' +
        '<div><h2 class="chat-title" id="chatTitle"></h2><p class="chat-sub"></p></div>' +
        '<button type="button" class="chat-close"><span aria-hidden="true">×</span></button>' +
      '</header>' +
      '<div class="chat-log" role="log" aria-live="polite"></div>' +
      '<div class="chat-chips"></div>' +
      '<div class="chat-gate" hidden><button type="button" class="chat-gate-btn"></button></div>' +
      '<div class="chat-contact" hidden>' +
        '<p class="chat-contact-title"></p>' +
        '<div class="chat-contact-actions"></div>' +
        '<p class="chat-contact-note"></p>' +
      '</div>' +
      '<form class="chat-form">' +
        '<label class="sr-only" for="chatInput"></label>' +
        '<textarea id="chatInput" rows="1" maxlength="' + CFG.MAX_LEN + '"></textarea>' +
        '<button type="submit" class="chat-send"><svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg><span class="sr-only"></span></button>' +
      '</form>' +
      '<p class="chat-privacy"></p>' +
    '</section>';
  document.body.appendChild(root);

  var launcher = root.querySelector('.chat-launcher');
  var panel = root.querySelector('.chat-panel');
  var log = root.querySelector('.chat-log');
  var chips = root.querySelector('.chat-chips');
  var gate = root.querySelector('.chat-gate');
  var gateBtn = root.querySelector('.chat-gate-btn');
  var contactBox = root.querySelector('.chat-contact');
  var form = root.querySelector('.chat-form');
  var input = root.querySelector('#chatInput');
  var sendBtn = root.querySelector('.chat-send');
  var busy = false, lastOpener = null;

  /* ── Rendering ──────────────────────────────────────── */
  function renderStatic() {
    root.querySelector('.chat-launcher-label').textContent = t('launcher');
    root.querySelector('.chat-title').textContent = t('title');
    root.querySelector('.chat-sub').textContent = t('subtitle');
    root.querySelector('.chat-close').setAttribute('aria-label', t('close'));
    root.querySelector('label[for="chatInput"]').textContent = t('placeholder');
    input.placeholder = t('placeholder');
    sendBtn.querySelector('.sr-only').textContent = t('send');
    root.querySelector('.chat-privacy').textContent = t('privacy');
    gateBtn.textContent = t('stillNeed');
    root.querySelector('.chat-contact-title').textContent = t('contactTitle');
    root.querySelector('.chat-contact-note').textContent = t('contactNote');
    // Tony's details enter the page only once contact is unlocked
    var actions = root.querySelector('.chat-contact-actions');
    actions.innerHTML = '';
    if (state.unlocked) {
      [['call', CONTACT.tel, t('call') + ' ' + CONTACT.display],
       ['text', CONTACT.sms, t('text') + ' ' + CONTACT.display],
       ['email', 'mailto:' + CONTACT.email, CONTACT.email]].forEach(function (c) {
        var a = document.createElement('a');
        a.className = 'chat-c'; a.href = c[1]; a.textContent = c[2];
        a.addEventListener('click', function () { track('contact_click', { type: c[0], where: 'chat' }); });
        actions.appendChild(a);
      });
    }
    chips.innerHTML = '';
    if (state.userCount === 0) {
      t('chips').forEach(function (label) {
        var b = document.createElement('button');
        b.type = 'button'; b.className = 'chat-chip'; b.textContent = label;
        b.addEventListener('click', function () { send(label); });
        chips.appendChild(b);
      });
    }
    renderLog();
    renderGate();
  }
  function bubble(role, text, actions) {
    var p = document.createElement('p');
    p.className = 'chat-msg chat-msg-' + role;
    p.textContent = text;              // textContent: replies are never parsed as HTML
    (actions || []).forEach(function (x) {
      if (!/^\/(?![\/\\])/.test(x.href)) return;
      var a = document.createElement('a');
      a.className = 'chat-link'; a.href = x.href; a.textContent = x.label;
      p.appendChild(a);
    });
    log.appendChild(p);
  }
  function renderLog() {
    log.innerHTML = '';
    state.msgs.forEach(function (m) { bubble(m.role, m.key ? t(m.key) : m.text, m.actions); });
    log.scrollTop = log.scrollHeight;
  }
  function renderGate() {
    contactBox.hidden = !state.unlocked;
    gate.hidden = state.unlocked || state.userCount < CFG.MIN_USER_MESSAGES_FOR_CONTACT;
    applyUnlockToPage();
  }

  /* ── Unlock: real contact links on the page ─────────── */
  function applyUnlockToPage() {
    document.querySelectorAll('[data-contact]').forEach(function (a) {
      var type = a.getAttribute('data-contact');
      if (type === 'chat') return;
      if (state.unlocked) {
        a.href = type === 'call' ? CONTACT.tel : type === 'text' ? CONTACT.sms : 'mailto:' + CONTACT.email;
        a.setAttribute('data-unlocked', '');
      } else {
        a.href = '#chat';
        a.removeAttribute('data-unlocked');
      }
    });
  }
  function unlock(via) {
    if (state.unlocked) return;
    state.unlocked = true; save();
    track('contact_unlocked', { via: via, messages: state.userCount });
    renderStatic();
    setTimeout(function () { contactBox.scrollIntoView({ block: 'nearest' }); }, 50);
  }

  /* ── Open / close ───────────────────────────────────── */
  function open(source, gatedType) {
    // Same friendly greeting however the chat was opened
    if (!state.msgs.length) state.msgs.push({ role: 'bot', key: 'welcome' });
    save();
    panel.hidden = false;
    if (window.matchMedia('(max-width: 960px)').matches) document.documentElement.style.overflow = 'hidden';
    root.classList.add('is-open');
    launcher.setAttribute('aria-expanded', 'true');
    renderStatic();
    track('chat_open', { source: source || 'launcher', gated: gatedType || '' });
    setTimeout(function () { input.focus({ preventScroll: true }); }, 30);
  }
  function close() {
    panel.hidden = true;
    document.documentElement.style.overflow = '';
    root.classList.remove('is-open');
    launcher.setAttribute('aria-expanded', 'false');
    if (lastOpener && lastOpener.focus) lastOpener.focus({ preventScroll: true });
  }
  window.TCChat = { open: open, close: close };

  launcher.addEventListener('click', function () { lastOpener = launcher; panel.hidden ? open('launcher') : close(); });
  root.querySelector('.chat-close').addEventListener('click', close);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !panel.hidden) close(); });
  gateBtn.addEventListener('click', function () { unlock('still_need_help'); });

  // Every gated link on the page
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('[data-contact]');
    if (!a) return;
    var type = a.getAttribute('data-contact');
    var where = a.getAttribute('data-track-location') || '';
    if (type !== 'chat' && state.unlocked) { track('contact_click', { type: type, where: where }); return; }
    e.preventDefault();
    lastOpener = a;
    open(where, type === 'chat' ? null : type);
  });

  /* ── Sending ────────────────────────────────────────── */
  function setBusy(b) {
    busy = b; sendBtn.disabled = b; input.disabled = b;
    var ind = log.querySelector('.chat-typing');
    if (b && !ind) {
      ind = document.createElement('p');
      ind.className = 'chat-msg chat-msg-bot chat-typing';
      ind.setAttribute('aria-label', t('typing'));
      ind.innerHTML = '<span></span><span></span><span></span>';
      log.appendChild(ind);
    } else if (!b && ind) ind.remove();
    log.scrollTop = log.scrollHeight;
  }

  function send(text) {
    text = String(text || '').trim().slice(0, CFG.MAX_LEN);
    if (!text || busy) return;
    state.msgs.push({ role: 'user', text: text });
    state.userCount += 1; save();
    chips.innerHTML = '';
    renderLog();
    input.value = ''; autosize();
    setBusy(true);
    track('chat_message', { n: state.userCount });

    var ctrl = 'AbortController' in window ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, CFG.TIMEOUT_MS);

    var demo = window.TC_ENV === 'demo';
    fetch(demo ? '/api/assistant' : CFG.URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(demo ? { message: text, language: lang() } : { sessionId: state.sid, message: text, lang: lang(), turns: state.userCount }),
      signal: ctrl ? ctrl.signal : undefined
    }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }).then(function (d) {
      clearTimeout(timer);
      setBusy(false);
      state.msgs.push({ role: 'bot', text: String((d && (d.reply || d.answer)) || '').slice(0, 2000) || t('error'), actions: (d && d.actions) || [] });
      save(); renderLog();
      if (d && d.escalate === true) { track('chat_escalated'); unlock('assistant'); }
      else renderGate();
    }).catch(function (err) {
      clearTimeout(timer);
      setBusy(false);
      state.msgs.push({ role: 'bot', key: 'error' });
      save(); renderLog();
      track('chat_error', { reason: String(err && err.name || err) });
      unlock('chat_error');
    }).then(function () { input.focus({ preventScroll: true }); });
  }

  form.addEventListener('submit', function (e) { e.preventDefault(); send(input.value); });
  input.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(input.value); }
  });
  function autosize() { input.style.height = 'auto'; input.style.height = Math.min(input.scrollHeight, 120) + 'px'; }
  input.addEventListener('input', autosize);

  document.addEventListener('tc:lang', renderStatic);
  document.addEventListener('tc:content', function (e) {
    if (e.detail.changed.business) { applyContact(); if (state.unlocked) renderStatic(); }
  });
  applyContact();
  renderStatic();
})();
