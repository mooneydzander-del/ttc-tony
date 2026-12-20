/* ============================================================
   TC TACOS — SHARED APP TOOLKIT   manager/ui.js
   Used by the Manager (/manager) and agency earnings (/agency):
   element builder, English/Spanish, API calls, forms, sign-in.
   Text is written in English as t('…'); Spanish is in es.js.
   Server data is only ever added as text, never as HTML.
   ============================================================ */
(function () {
  'use strict';
  const TZ = 'America/Los_Angeles';
  let lang = localStorage.getItem('tcm-lang') || ((navigator.language || '').startsWith('es') ? 'es' : 'en');
  document.documentElement.lang = lang;

  const t = (s, vars) => {
    let out = lang === 'es' ? (window.TCM_ES || {})[s] || s : s;
    if (vars) for (const k in vars) out = out.split(`{${k}}`).join(vars[k] ?? '');
    return out;
  };
  const setLang = (l) => { lang = l; localStorage.setItem('tcm-lang', l); document.documentElement.lang = l; };
  const locale = () => (lang === 'es' ? 'es-US' : 'en-US');

  /** h('div.card', { onclick }, 'text', child, [children]) */
  function h(tag, props, ...kids) {
    if (props === null || typeof props !== 'object' || props instanceof Node || Array.isArray(props)) { kids.unshift(props); props = {}; }
    const [name, ...cls] = tag.split('.');
    const el = document.createElement(name || 'div');
    if (cls.length) el.className = cls.join(' ');
    for (const [k, v] of Object.entries(props)) {
      if (v === undefined || v === null || v === false) continue;
      if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'class') el.className += ` ${v}`;
      else if (k in el && !['list', 'form', 'role', 'type'].includes(k)) el[k] = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (const c of kids.flat(Infinity)) if (c !== null && c !== undefined && c !== false && c !== '') el.append(c);
    return el;
  }

  // ---------------------------------------------------------- formatting
  const money = (cents) => new Intl.NumberFormat(locale(), { style: 'currency', currency: 'USD', minimumFractionDigits: cents % 100 ? 2 : 0 }).format((cents || 0) / 100);
  const fmt = (o, d) => new Intl.DateTimeFormat(locale(), o).format(d);
  const noon = (iso) => new Date(`${String(iso).slice(0, 10)}T12:00:00Z`);
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const day = (iso, long) => (iso ? cap(fmt({ timeZone: 'UTC', weekday: long ? 'long' : 'short', month: long ? 'long' : 'short', day: 'numeric', ...(long ? { year: 'numeric' } : {}) }, noon(iso))) : t('No date'));
  const time = (at) => (at ? fmt({ timeZone: TZ, hour: 'numeric', minute: '2-digit' }, new Date(at)) : '');
  const clock = (hhmm) => (hhmm ? fmt({ timeZone: 'UTC', hour: 'numeric', minute: '2-digit' }, new Date(`2000-01-01T${String(hhmm).slice(0, 5)}:00Z`)) : '');
  const stamp = (at) => (at ? fmt({ timeZone: TZ, month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }, new Date(at)) : '');
  const addDays = (iso, n) => { const d = noon(iso); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date());
  const partsAt = (at) => { const p = {}; for (const x of new Intl.DateTimeFormat('en-CA', { timeZone: TZ, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(new Date(at))) p[x.type] = x.value; return p; };
  /** Business-time value for <input type=datetime-local>, and back to an exact instant. */
  const toLocal = (at) => { if (!at) return ''; const p = partsAt(at); return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`; };
  const fromLocal = (s) => { if (!s) return null; let guess = Date.parse(`${s}:00Z`); for (let i = 0; i < 2; i++) guess += Date.parse(`${s}:00Z`) - Date.parse(`${toLocal(guess)}:00Z`); return new Date(guess).toISOString(); };

  // ---------------------------------------------------------- server
  class ApiError extends Error {
    constructor(status, e) { super((e && e.message) || ''); this.status = status; this.reason = e && e.reason; this.fields = (e && (e.details || e.fields)) || []; }
  }
  async function api(path, method = 'GET', body) {
    let res;
    try {
      res = await fetch(`/api/${path}`, { method, credentials: 'same-origin', headers: body === undefined ? { Accept: 'application/json' } : { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
    } catch { throw new ApiError(0, { message: t('No connection. Check your internet and try again.') }); }
    const data = await res.json().catch(() => ({}));
    if (res.ok) return data;
    const err = new ApiError(res.status, data.error);
    if (res.status === 401 && !path.startsWith('auth/')) { document.dispatchEvent(new Event('tcm:signed-out')); }
    throw err;
  }
  const says = (e) => {
    if (e.status === 0) return e.message;
    const known = t(e.message);
    if (lang === 'en' || known !== e.message) return known || t('Something went wrong. Try again.');
    return t('That did not work. Check the details and try again.');
  };

  // ---------------------------------------------------------- feedback
  let toastBox;
  function toast(text, bad) {
    toastBox = toastBox || document.body.appendChild(h('div.toasts', { role: 'status', 'aria-live': 'polite' }));
    const el = h('p.toast', { class: bad ? 'is-bad' : '' }, text);
    toastBox.replaceChildren(el);
    setTimeout(() => el.remove(), bad ? 7000 : 3500);
  }
  /** Button that runs something once, shows it is busy and reports problems. */
  function act(label, fn, { kind = '', confirm: question, done } = {}) {
    const b = h('button.btn', { type: 'button', class: kind }, label);
    b.addEventListener('click', async () => {
      if (b.disabled || (question && !(await ask(question, label, kind.includes('danger'))))) return;
      b.disabled = true; b.setAttribute('aria-busy', 'true');
      try { await fn(); if (done) toast(done); } catch (e) { toast(says(e), true); }
      b.disabled = false; b.removeAttribute('aria-busy');
    });
    return b;
  }
  function dialog(title, ...kids) {
    const d = h('dialog.sheet', { 'aria-label': title }, h('div.sheet-head', h('h2', title), h('button.icon-btn', { type: 'button', 'aria-label': t('Close'), onclick: () => d.close() }, '×')), ...kids);
    d.addEventListener('close', () => d.remove());
    d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
    document.body.append(d); d.showModal();
    return d;
  }
  const ask = (question, yes, danger) => new Promise((resolve) => {
    let answer = false;
    const d = dialog(yes, h('p', question), h('div.row-end',
      h('button.btn.quiet', { type: 'button', onclick: () => d.close() }, t('Go back')),
      h('button.btn', { type: 'button', class: danger ? 'danger' : '', onclick: () => { answer = true; d.close(); } }, yes)));
    d.addEventListener('close', () => resolve(answer));
  });

  // ---------------------------------------------------------- forms
  let uid = 0;
  const DAYS = () => [0, 1, 2, 3, 4, 5, 6].map((n) => cap(fmt({ timeZone: 'UTC', weekday: 'short' }, new Date(Date.UTC(2023, 0, 1 + n, 12)))));
  /**
   * fields: { key, label, type, options, hint, wide, required, max }
   * types: text email tel number money percent date time datetime area select check days list numbers
   */
  function field(f, value) {
    const id = `f${++uid}`, base = { id, name: f.key, required: !!f.required };
    let input, read;
    const simple = (type, val, extra) => { input = h('input.input', { ...base, type, value: val ?? '', autocomplete: f.autocomplete || 'off', ...extra }); };
    switch (f.type) {
      case 'area': input = h('textarea.input', { ...base, rows: f.rows || 3, value: value ?? '' }); read = () => input.value.trim() || null; break;
      case 'select':
        input = h('select.input', base, f.options.map(([v, l]) => h('option', { value: v ?? '' }, l))); input.value = value ?? (f.options.some(([v]) => v === null || v === '') ? '' : f.options[0]?.[0] ?? '');
        read = () => { const o = f.options.find(([v]) => String(v ?? '') === input.value); return o ? o[0] : null; }; break;
      case 'check':
        input = h('input', { id, name: f.key, type: 'checkbox', checked: !!value }); read = () => input.checked;
        return { key: f.key, read, input, node: h('div.field.check', { class: f.wide === false ? '' : 'wide' }, h('label', { htmlFor: id }, input, h('span', f.label)), f.hint && h('p.hint', f.hint), h('p.err', { id: `${id}e`, hidden: true })) };
      case 'days': {
        const set = new Set(value || []);
        input = h('div.chips', { role: 'group', 'aria-label': f.label, tabIndex: -1 }, DAYS().map((l, n) => h('label.chip', h('input', { type: 'checkbox', checked: set.has(n), onchange: (e) => { e.target.checked ? set.add(n) : set.delete(n); } }), l)));
        read = () => (set.size ? [...set].sort() : undefined); break;
      }
      case 'number': simple('number', value, { inputMode: 'numeric', min: f.min ?? 0, step: 1 }); read = () => (input.value === '' ? null : Number(input.value)); break;
      case 'money': simple('number', value === null || value === undefined ? '' : value / 100, { inputMode: 'decimal', min: 0, step: '0.01' }); read = () => (input.value === '' ? null : Math.round(Number(input.value) * 100)); break;
      case 'percent': simple('number', value === null || value === undefined ? '' : value / 100, { inputMode: 'decimal', min: 0, max: 100, step: '0.01' }); read = () => (input.value === '' ? null : Math.round(Number(input.value) * 100)); break;
      case 'datetime': simple('datetime-local', toLocal(value)); read = () => fromLocal(input.value); break;
      case 'list': simple('text', (value || []).join(', ')); read = () => input.value.split(',').map((s) => s.trim()).filter(Boolean); break;
      case 'numbers': simple('text', (value || []).join(', '), { inputMode: 'numeric' }); read = () => input.value.split(',').map((s) => s.trim()).filter(Boolean).map(Number); break;
      default: simple(f.type || 'text', f.type === 'time' ? String(value || '').slice(0, 5) : value, { maxLength: f.max || 4000 }); read = () => input.value.trim() || null;
    }
    const node = h('div.field', { class: f.wide || ['area', 'days', 'list'].includes(f.type) ? 'wide' : '' },
      h('label', { htmlFor: id }, f.label, f.type === 'money' ? ' ($)' : f.type === 'percent' ? ' (%)' : ''), f.hint && h('p.hint', { id: `${id}h` }, f.hint), input, h('p.err', { id: `${id}e`, hidden: true }));
    input.setAttribute('aria-describedby', `${id}e${f.hint ? ` ${id}h` : ''}`);
    return { key: f.key, read, input, node };
  }
  const PATTERNS = [[/^must be at least (\d+)( characters)?$/, (m) => `Mínimo ${m[1]}${m[2] ? ' letras' : ''}.`], [/^must be at most (\d+)( characters)?$/, (m) => `Máximo ${m[1]}${m[2] ? ' letras' : ''}.`], [/^must be a whole number$/, () => 'Escribe un número entero.'], [/^must be a valid email/, () => 'Escribe un correo válido.'], [/^must be a date/, () => 'Elige una fecha.'], [/^must be one of/, () => 'Elige una opción de la lista.']];
  const issue = (text) => {
    if (lang !== 'es') return cap(`${text}.`.replace('..', '.'));
    if (t(text) !== text) return t(text);
    for (const [re, say] of PATTERNS) { const m = re.exec(text); if (m) return say(m); }
    return t('Check this field.');
  };
  /** Returns a <form>. `save(values)` may throw an API error: problems appear beside the field. */
  function form(fields, { values = {}, submit = t('Save'), save, done, extra } = {}) {
    const items = fields.filter(Boolean).map((f) => (f instanceof Node ? { node: f } : field(f, values[f.key] ?? f.value)));
    const note = h('p.form-note', { role: 'alert', hidden: true });
    const button = h('button.btn', { type: 'submit' }, submit);
    const el = h('form.form', { noValidate: true }, items.map((i) => i.node), note, h('div.form-end.wide', extra, button));
    el.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (button.disabled) return;
      note.hidden = true;
      for (const i of items) if (i.input) { i.input.removeAttribute('aria-invalid'); i.node.querySelector('.err').hidden = true; }
      const bad = items.find((i) => i.input && i.input.required && !i.input.value);
      const mark = (i, text) => { const p = i.node.querySelector('.err'); p.textContent = text; p.hidden = false; i.input.setAttribute('aria-invalid', 'true'); };
      if (bad) { mark(bad, t('Fill this in.')); bad.input.focus(); return; }
      const out = {};
      for (const i of items) if (i.read) { const v = i.read(); if (v !== undefined) out[i.key] = v; }
      button.disabled = true; button.setAttribute('aria-busy', 'true');
      try { await save(out, el); if (done) toast(done); } catch (err) {
        if (!(err instanceof ApiError)) { console.error(err); }
        let first;
        for (const x of err.fields || []) {
          const name = String(x.field).replace(/^.*\./, '').replace(/\[.*$/, '');
          const i = items.find((y) => y.input && (y.key === x.field || y.key === name));
          if (i) { mark(i, issue(x.issue)); first = first || i; }
        }
        if (first) first.input.focus();
        else { note.textContent = (err.fields || []).length ? err.fields.map((x) => issue(x.issue)).join(' ') : says(err); note.hidden = false; }
      }
      button.disabled = false; button.removeAttribute('aria-busy');
    });
    el.items = Object.fromEntries(items.filter((i) => i.key).map((i) => [i.key, i]));
    return el;
  }

  // ---------------------------------------------------------- sign in
  const langSwitch = (redraw) => h('button.link', { type: 'button', lang: lang === 'es' ? 'en' : 'es', onclick: () => { setLang(lang === 'es' ? 'en' : 'es'); redraw(); } }, lang === 'es' ? 'English' : 'Español');
  const brand = (sub) => h('p.brand', h('b', 'TC'), ' Tacos ', h('span', sub));
  function signIn(root, sub, onDone) {
    const draw = () => root.replaceChildren(h('main.gate', brand(sub), h('div.card', h('h1', t('Sign in')),
      form([{ key: 'email', label: t('Email'), type: 'email', wide: true, required: true, autocomplete: 'username' }, { key: 'password', label: t('Password'), type: 'password', wide: true, required: true, autocomplete: 'current-password' }],
        { submit: t('Sign in'), save: async (v) => { await api('auth/login', 'POST', v); await onDone(); } }),
      h('p.hint', t('Forgot your password? Ask the owner to create a new one for you.'))), langSwitch(draw)));
    draw();
  }
  const passwordForm = (onDone) => form([
    { key: 'currentPassword', label: t('Current password'), type: 'password', required: true, wide: true, autocomplete: 'current-password' },
    { key: 'newPassword', label: t('New password'), type: 'password', required: true, wide: true, autocomplete: 'new-password', hint: t('At least 12 characters.') }],
  { submit: t('Change password'), done: t('Password changed.'), save: async (v) => { await api('auth/password', 'POST', v); await onDone(); } });
  function mustChange(root, sub, onDone) {
    root.replaceChildren(h('main.gate', brand(sub), h('div.card', h('h1', t('Choose your own password')), h('p.hint', t('This is your first sign-in, so replace the temporary password.')), passwordForm(onDone))));
  }

  window.TCM = { t, h, api, act, ask, dialog, form, field, toast, says, signIn, mustChange, passwordForm, langSwitch, brand, money, day, time, clock, stamp, today, addDays, toLocal, partsAt, cap, fmt, noon, DAYS, TZ, lang: () => lang, locale };
})();
