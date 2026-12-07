// Living Muslim: Google Analytics 4 with consent (GDPR). Usage: <script src="/ga.js" defer></script>
// Nothing goes to Google until the visitor taps «Принять» / «Accept» on the small bottom bar.
// The choice is kept on the device (localStorage lm.consent = 'yes' | 'no'); «Отказаться» means GA never loads.
// Consent Mode v2: defaults are 'denied', switched to 'granted' for analytics only (no ads, no ad personalisation).
// Change the choice later: Privacy page → «Настройки cookies», or call window.lmConsent() from anywhere.
(function () {
  var GA_ID = 'G-0VQ2CW49PW';
  var KEY = 'lm.consent';
  if (window.__lmGa) return;
  window.__lmGa = 1;
  var host = location.hostname;
  if (!/^G-[A-Z0-9]{6,}$/.test(GA_ID) || host === 'localhost' || host === '127.0.0.1') return;

  var ls = null;
  try { ls = window.localStorage; } catch (e) {}
  var get = function () { try { return ls && ls.getItem(KEY); } catch (e) { return null; } };
  var set = function (v) { try { ls && ls.setItem(KEY, v); } catch (e) {} };

  window.dataLayer = window.dataLayer || [];
  window.gtag = window.gtag || function () { window.dataLayer.push(arguments); };
  var gtag = window.gtag;
  gtag('consent', 'default', {
    analytics_storage: 'denied', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied',
    wait_for_update: 500
  });

  var loaded = false;
  var load = function () {
    if (loaded) return;
    loaded = true;
    gtag('consent', 'update', { analytics_storage: 'granted' });
    gtag('js', new Date());
    gtag('config', GA_ID, { anonymize_ip: true, allow_google_signals: false, allow_ad_personalization_signals: false });
    var s = document.createElement('script');
    s.async = true;
    s.src = 'https://www.googletagmanager.com/gtag/js?id=' + GA_ID;
    document.head.appendChild(s);
  };

  var clearCookies = function () {
    // Remove GA cookies (_ga, _ga_XXXX) if the visitor withdraws consent.
    document.cookie.split(';').forEach(function (c) {
      var n = c.split('=')[0].trim();
      if (!/^_ga/.test(n)) return;
      var parts = host.split('.');
      for (var i = 0; i < parts.length - 1; i++) {
        var d = parts.slice(i).join('.');
        document.cookie = n + '=; Max-Age=0; path=/; domain=.' + d;
      }
      document.cookie = n + '=; Max-Age=0; path=/';
    });
  };

  var lang = function () {
    var l = '';
    try {
      if (location.pathname.indexOf('/app') === 0) {
        // The app keeps its language in its own settings; otherwise English only for English browsers (src/i18n.ts).
        var raw = ls && (ls.getItem('qadam.v1') || ls.getItem('istiqama.v1'));
        l = (raw && (JSON.parse(raw).settings || {}).lang) || (/^en\b/i.test(navigator.language) ? 'en' : 'ru');
      } else {
        l = (ls && ls.getItem('lm.lang')) || document.documentElement.getAttribute('data-l') || '';
      }
    } catch (e) {}
    l = l || document.documentElement.lang || navigator.language || '';
    return /^(ru|uk|be|kk)/i.test(l) ? 'ru' : 'en';
  };

  var TXT = {
    ru: { l: 'Пользуясь сайтом, ты принимаешь <a href="/terms">Условия</a> и <a href="/privacy">Конфиденциальность</a>.', t: 'Мы используем Google Analytics, чтобы понимать, какие страницы полезны. Включим только с твоего согласия.', y: 'Принять', n: 'Отказаться', more: 'Подробнее' },
    en: { l: 'By using the site you accept the <a href="/terms">Terms</a> and <a href="/privacy">Privacy policy</a>.', t: 'We use Google Analytics to see which pages help people. It only turns on if you agree.', y: 'Accept', n: 'Decline', more: 'Details' }
  };

  var bar = null;
  var hide = function () { if (bar) { bar.remove(); bar = null; } };
  var show = function () {
    if (bar || !document.body) return;
    var t = TXT[lang()];
    var inApp = location.pathname.indexOf('/app') === 0;
    bar = document.createElement('div');
    bar.setAttribute('role', 'dialog');
    bar.setAttribute('aria-label', 'Cookies');
    bar.id = 'lm-consent';
    bar.innerHTML =
      '<style>#lm-consent{position:fixed;left:12px;right:12px;bottom:calc(' + (inApp ? '84px' : '12px') + ' + env(safe-area-inset-bottom,0px));z-index:2147483001;' +
      'max-width:560px;margin:0 auto;background:#fbf6ea;color:#14261c;border:1px solid #e3d7bb;border-radius:16px;' +
      'box-shadow:0 10px 30px rgba(20,38,28,.18);padding:12px 14px;font:14px/1.45 Manrope,system-ui,-apple-system,sans-serif;' +
      'display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px}' +
      '#lm-consent p{margin:0;flex:1 1 240px}#lm-consent a{color:#8a6a1f}' +
      '#lm-consent .b{display:flex;gap:8px;margin-left:auto}' +
      '#lm-consent button{font:inherit;font-weight:700;border-radius:999px;padding:8px 16px;cursor:pointer;border:1px solid #0f5132}' +
      '#lm-consent .y{background:#0f5132;color:#f6ecd4}#lm-consent .n{background:transparent;color:#0f5132}' +
      '@media (prefers-color-scheme:dark){#lm-consent{background:#13221a;color:#ecf1ed;border-color:#2a4034}#lm-consent a{color:#d9ad55}' +
      '#lm-consent .n{color:#ecf1ed;border-color:#4f6a5b}#lm-consent .y{background:#d9ad55;color:#14261c;border-color:#d9ad55}}</style>' +
      '<p>' + t.l + ' ' + t.t + ' <a href="/privacy#analytics' + (lang() === 'en' ? '-en' : '') + '">' + t.more + '</a></p>' +
      '<div class="b"><button type="button" class="n">' + t.n + '</button><button type="button" class="y">' + t.y + '</button></div>';
    bar.querySelector('.y').onclick = function () { set('yes'); hide(); load(); };
    bar.querySelector('.n').onclick = function () {
      var was = get() === 'yes';
      set('no'); hide();
      if (loaded || was) { gtag('consent', 'update', { analytics_storage: 'denied' }); clearCookies(); }
    };
    document.body.appendChild(bar);
  };

  // Reopen the choice (Privacy page button, or any page).
  window.lmConsent = function () { hide(); show(); };

  var c = get();
  if (c === 'yes') load();
  else if (c !== 'no') {
    if (document.body) show();
    else document.addEventListener('DOMContentLoaded', show);
  }
})();
