/* TC Tacos Manager install page. Android and desktop Chrome/Edge: the browser's
   own install prompt behind one button. iPhone/iPad: Add to Home Screen steps.
   After installing, or when opened inside the installed app, it leads to the
   Manager sign-in. No sign-in happens on this page. */
(function () {
  'use strict';
  var T = {
    en: {
      title: 'Install TC Tacos Manager', lede: 'Requests, bookings, payments and trucks on your phone, one tap from your home screen.',
      install: 'Install Manager App', installing: 'Installing…',
      iosTitle: 'On iPhone or iPad', ios1: 'Open this page in Safari.', ios2: 'Tap the Share button (the square with an arrow) at the bottom of the screen.',
      ios3: 'Scroll down and tap Add to Home Screen, then tap Add.', ios4: 'Open TC Tacos from your home screen and sign in.',
      iosOther: 'You are not in Safari. Copy this link and open it in Safari to add the app.',
      manTitle: 'Install from your browser', man1: 'Android (Chrome): open the menu ⋮, then tap Install app or Add to Home screen.',
      man2: 'Computer (Chrome or Edge): click the install icon at the right of the address bar, then Install.',
      man3: 'Firefox does not install web apps. Use Chrome, Edge or Safari, or simply bookmark the Manager.',
      doneTitle: 'The app is installed', doneBody: 'Open TC Tacos from your home screen or app list and sign in with your Manager email and password.',
      signin: 'Go to Manager sign-in', open: 'Open the Manager', secure: 'You sign in inside the app. This page never asks for your password.',
      qrTitle: 'Install on your phone', qrBody: 'Scan with your phone camera to open this page there.', qrAlt: 'QR code that opens this install page',
      pageTitle: 'Install TC Tacos Manager'
    },
    es: {
      title: 'Instala TC Tacos Manager', lede: 'Solicitudes, reservas, pagos y camiones en tu teléfono, a un toque desde tu pantalla de inicio.',
      install: 'Instalar la app Manager', installing: 'Instalando…',
      iosTitle: 'En iPhone o iPad', ios1: 'Abre esta página en Safari.', ios2: 'Toca el botón Compartir (el cuadro con una flecha) abajo en la pantalla.',
      ios3: 'Desliza hacia abajo, toca Agregar a pantalla de inicio y luego Agregar.', ios4: 'Abre TC Tacos desde tu pantalla de inicio e inicia sesión.',
      iosOther: 'No estás en Safari. Copia este enlace y ábrelo en Safari para agregar la app.',
      manTitle: 'Instala desde tu navegador', man1: 'Android (Chrome): abre el menú ⋮ y toca Instalar app o Agregar a la pantalla principal.',
      man2: 'Computadora (Chrome o Edge): haz clic en el icono de instalar a la derecha de la barra de direcciones y luego en Instalar.',
      man3: 'Firefox no instala apps web. Usa Chrome, Edge o Safari, o simplemente guarda el Manager en favoritos.',
      doneTitle: 'La app está instalada', doneBody: 'Abre TC Tacos desde tu pantalla de inicio o tu lista de apps e inicia sesión con tu correo y contraseña del Manager.',
      signin: 'Ir al inicio de sesión del Manager', open: 'Abrir el Manager', secure: 'Inicias sesión dentro de la app. Esta página nunca te pide tu contraseña.',
      qrTitle: 'Instala en tu teléfono', qrBody: 'Escanéalo con la cámara de tu teléfono para abrir esta página ahí.', qrAlt: 'Código QR que abre esta página de instalación',
      pageTitle: 'Instala TC Tacos Manager'
    }
  };
  var lang = 'en';
  try { lang = localStorage.getItem('tcm-lang') || ((navigator.language || '').indexOf('es') === 0 ? 'es' : 'en'); } catch (e) {}
  var $ = function (id) { return document.getElementById(id); };
  var ua = navigator.userAgent || '';
  var ios = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var safari = ios && !/CriOS|FxiOS|EdgiOS|OPiOS|GSA\//.test(ua);
  var standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  var prompt = null, installed = false;

  function text() {
    var t = T[lang] || T.en;
    document.documentElement.lang = lang;
    document.title = t.pageTitle;
    [].forEach.call(document.querySelectorAll('[data-t]'), function (n) { if (t[n.getAttribute('data-t')]) n.textContent = t[n.getAttribute('data-t')]; });
    [].forEach.call(document.querySelectorAll('[data-t-alt]'), function (n) { n.alt = t[n.getAttribute('data-t-alt')]; });
    [].forEach.call(document.querySelectorAll('[data-lang]'), function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-lang') === lang)); });
    if (installed || standalone) $('inst-signin').textContent = t.open;
  }
  function show() {
    $('inst-ready').hidden = !prompt || installed || standalone;
    $('inst-ios').hidden = !ios || installed || standalone;
    $('inst-ios-safari').hidden = !ios || safari;
    $('inst-manual').hidden = ios || !!prompt || installed || standalone;
    $('inst-done').hidden = !installed;
    var go = $('inst-signin');
    go.className = 'btn ' + (installed || standalone ? '' : 'quiet ') + 'inst-signin';
  }

  // Already inside the installed app: straight to the Manager (it shows the sign-in when needed).
  if (standalone) { location.replace('/manager'); return; }

  addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); prompt = e; show(); });
  addEventListener('appinstalled', function () { installed = true; prompt = null; show(); text(); });
  $('inst-go').addEventListener('click', function () {
    if (!prompt) return;
    var b = $('inst-go'), p = prompt;
    b.disabled = true; b.textContent = T[lang].installing;
    p.prompt();
    p.userChoice.then(function (c) {
      prompt = null; b.disabled = false; b.textContent = T[lang].install;
      if (c && c.outcome === 'accepted') installed = true;
      show(); text();
    }, function () { b.disabled = false; b.textContent = T[lang].install; });
  });
  [].forEach.call(document.querySelectorAll('[data-lang]'), function (b) {
    b.addEventListener('click', function () { lang = b.getAttribute('data-lang'); try { localStorage.setItem('tcm-lang', lang); } catch (e) {} text(); });
  });
  // The same service worker as the Manager makes the page installable in every Chromium browser.
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/manager/sw.js', { scope: '/manager' }).catch(function () {});
  text(); show();
})();
