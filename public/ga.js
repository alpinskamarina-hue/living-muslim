// Living Muslim: Google Analytics 4 and PostHog with consent (GDPR). Usage: <script src="/ga.js" defer></script>
// Nothing goes to Google or PostHog until the visitor taps «Принять» / «Accept» on the thin strip at the bottom.
// PostHog (EU cloud, project «Living Muslim»): product analytics — which screens people open, funnels, retention,
// session replay is off, clicked elements are sent without their text. The app sends its section events through window.posthog (src/usage.ts).
// The choice is kept on the device (localStorage lm.consent = 'yes' | 'no'); «Отказаться» means GA never loads.
// Consent Mode v2: defaults are 'denied', switched to 'granted' for analytics only (no ads, no ad personalisation).
// Change the choice later: Privacy page → «Настройки cookies», or call window.lmConsent() from anywhere.
(function () {
  var GA_ID = 'G-0VQ2CW49PW';
  var PH_KEY = 'phc_B6acqacVezwzD848feg4ty39ku5FDEMkxGB3yJXRCPpE';
  var PH_HOST = 'https://eu.i.posthog.com';
  var KEY = 'lm.consent';
  if (window.__lmGa) return;
  window.__lmGa = 1;
  var host = location.hostname;
  // «Медицина Пророка ﷺ»: the address of one card says what somebody at home is ill with (/tibb/kashel). We promise not to
  // record it, so nothing is loaded there, and the next page is told only the site, not this address.
  if (/^\/(en\/)?tibb\/(?!app\/?$)[^/]/.test(location.pathname)) {
    var rf = document.createElement('meta'); rf.name = 'referrer'; rf.content = 'origin'; document.head.appendChild(rf);
    return;
  }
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

  // PostHog: the official loader snippet; queues calls until array.js arrives.
  var phLoaded = false;
  var loadPh = function () {
    if (phLoaded) return;
    phLoaded = true;
    !function (t, e) { var o, n, p, r; e.__SV || (window.posthog = e, e._i = [], e.init = function (i, s, a) { function g(t, e) { var o = e.split('.'); 2 == o.length && (t = t[o[0]], e = o[1]), t[e] = function () { t.push([e].concat(Array.prototype.slice.call(arguments, 0))); }; } (p = t.createElement('script')).type = 'text/javascript', p.crossOrigin = 'anonymous', p.async = !0, p.src = s.api_host.replace('.i.posthog.com', '-assets.i.posthog.com') + '/static/array.js', (r = t.getElementsByTagName('script')[0]).parentNode.insertBefore(p, r); var u = e; for (void 0 !== a ? u = e[a] = [] : a = 'posthog', u.people = u.people || [], u.toString = function (t) { var e = 'posthog'; return 'posthog' !== a && (e += '.' + a), t || (e += ' (stub)'), e; }, u.people.toString = function () { return u.toString(1) + '.people (stub)'; }, o = 'init capture register register_once register_for_session unregister unregister_for_session getFeatureFlag getFeatureFlagPayload isFeatureEnabled reloadFeatureFlags updateEarlyAccessFeatureEnrollment getEarlyAccessFeatures on onFeatureFlags onSurveysLoaded onSessionId getSurveys getActiveMatchingSurveys renderSurvey canRenderSurvey identify setPersonProperties group resetGroups setPersonPropertiesForFlags resetPersonPropertiesForFlags setGroupPropertiesForFlags resetGroupPropertiesForFlags reset get_distinct_id getGroups get_session_id get_session_replay_url alias set_config startSessionRecording stopSessionRecording sessionRecordingStarted captureException loadToolbar get_property getSessionProperty createPersonProfile opt_in_capturing opt_out_capturing has_opted_in_capturing has_opted_out_capturing clear_opt_in_out_capturing debug getPageViewId captureTraceFeedback captureTraceMetric'.split(' '), n = 0; n < o.length; n++) g(u, o[n]); e._i.push([i, s, a]); }, e.__SV = 1); }(document, window.posthog || []);
    window.posthog.init(PH_KEY, {
      api_host: PH_HOST,
      person_profiles: 'identified_only',
      capture_pageview: true,
      capture_pageleave: true,
      autocapture: true,
      // Never send what is written on screen: clicks in chats, DMs, nikah, assistant carry no message text.
      mask_all_text: true,
      mask_all_element_attributes: true,
      disable_session_recording: true,
      persistence: 'localStorage+cookie',
      opt_out_capturing_by_default: false
    });
    try { window.posthog.opt_in_capturing(); } catch (e) {}
    var pend = window.__lmPh || [];
    window.__lmPh = null;
    for (var i = 0; i < pend.length; i++) { try { window.posthog.capture(pend[i][0], pend[i][1]); } catch (e) {} }
  };

  var loaded = false;
  var load = function () {
    if (loaded) return;
    loaded = true;
    loadPh();
    gtag('consent', 'update', { analytics_storage: 'granted' });
    gtag('js', new Date());
    // Our short marks (?src=fb-…, ?ref=…) are the source for Google too: it knows only utm_source by itself.
    try {
      var q = new URLSearchParams(location.search), mk = q.get('utm_source') ? '' : (q.get('ref') || q.get('src') || (q.get('r') === 's' ? 'share' : ''));
      if (mk) gtag('set', { campaign_source: mk.slice(0, 60), campaign_medium: 'link' });
    } catch (e) {}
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
      if (!/^_ga|^ph_/.test(n)) return;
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
    ru: { l: 'Пользуясь сайтом, ты принимаешь <a href="/terms">Условия</a> и <a href="/privacy">Конфиденциальность</a>.', t: 'Можно включить статистику посещений (Google Analytics, PostHog)?', y: 'Принять', n: 'Отказаться', more: 'Подробнее' },
    en: { l: 'By using the site you accept the <a href="/terms">Terms</a> and <a href="/privacy">Privacy policy</a>.', t: 'May we turn on visit statistics (Google Analytics, PostHog)?', y: 'Accept', n: 'Decline', more: 'Details' }
  };

  var bar = null;
  // The round buttons of the helpers and of the app stand above the bar while it is on the screen (27.12.2026: it used to
  // cover them, so a new person could not reach «Я брат / Я сестра»).
  var lift = function () { if (bar) document.documentElement.style.setProperty('--lmc', bar.offsetHeight + 8 + 'px'); };
  var hide = function () { if (bar) { bar.remove(); bar = null; window.removeEventListener('resize', lift); document.documentElement.style.removeProperty('--lmc'); } };
  var show = function () {
    if (bar || !document.body) return;
    var t = TXT[lang()];
    var inApp = location.pathname.indexOf('/app') === 0;
    // The meeting screen and the first card of the app already say this line about the terms.
    var legal = inApp; try { legal = legal || !!ls.getItem('lm.meet.seen'); } catch (e) {}
    bar = document.createElement('div');
    bar.setAttribute('role', 'dialog');
    bar.setAttribute('aria-label', 'Cookies');
    bar.id = 'lm-consent';
    bar.innerHTML =
      '<style>#lm-consent{position:fixed;left:12px;right:12px;bottom:calc(' + (inApp ? '84px' : '12px') + ' + env(safe-area-inset-bottom,0px));z-index:2147483001;' +
      'max-width:560px;margin:0 auto;background:#fbf6ea;color:#14261c;border:1px solid #e3d7bb;border-radius:14px;' +
      'box-shadow:0 10px 30px rgba(20,38,28,.18);padding:8px 10px 8px 14px;font:13px/1.35 Manrope,system-ui,-apple-system,sans-serif;' +
      'display:flex;align-items:center;gap:8px}' +
      'body:has([aria-modal="true"]) #lm-consent{visibility:hidden}' + // never over a sheet: it covered «Согласен, продолжить» of the sign-in
      '.lmg-fab,.lmg-nudge,.ai-fab,.ai-tip,.fab,.wa-fab,.bw-fab{margin-bottom:var(--lmc,0px)}' +
      '#lm-consent p{margin:0;flex:1 1 0;min-width:0}#lm-consent a{color:#8a6a1f}' +
      '#lm-consent .b{display:flex;gap:6px;flex:none}@media (max-width:480px){#lm-consent .b{flex-direction:column-reverse}}' +
      '#lm-consent button{font:inherit;font-weight:700;border-radius:999px;min-height:36px;padding:6px 12px;cursor:pointer;border:1px solid #0f5132}' +
      '#lm-consent .y{background:#0f5132;color:#f6ecd4}#lm-consent .n{background:transparent;color:#0f5132}' +
      '@media (prefers-color-scheme:dark){#lm-consent{background:#13221a;color:#ecf1ed;border-color:#2a4034}#lm-consent a{color:#d9ad55}' +
      '#lm-consent .n{color:#ecf1ed;border-color:#4f6a5b}#lm-consent .y{background:#d9ad55;color:#14261c;border-color:#d9ad55}}</style>' +
      '<p>' + (legal ? '' : t.l + ' ') + t.t + ' <a href="/privacy#analytics' + (lang() === 'en' ? '-en' : '') + '">' + t.more + '</a></p>' +
      '<div class="b"><button type="button" class="n">' + t.n + '</button><button type="button" class="y">' + t.y + '</button></div>';
    bar.querySelector('.y').onclick = function () {
      set('yes'); hide();
      if (loaded) gtag('consent', 'update', { analytics_storage: 'granted' });
      load();
      // Accept again after «Отказаться» on the same page: PostHog is already loaded, switch it back on.
      if (phLoaded && window.posthog) { try { window.posthog.set_config({ disable_persistence: false }); window.posthog.opt_in_capturing(); } catch (e) {} }
    };
    bar.querySelector('.n').onclick = function () {
      var was = get() === 'yes';
      set('no'); hide();
      if (loaded || was) { gtag('consent', 'update', { analytics_storage: 'denied' }); clearCookies(); }
      window.__lmPh = null;
      // Opt out first and never call reset() after it: reset() wipes the opt-out flag and PostHog keeps sending.
      if (phLoaded && window.posthog) {
        try { window.posthog.opt_out_capturing(); window.posthog.set_config({ disable_persistence: true }); } catch (e) {}
        try { Object.keys(ls || {}).forEach(function (k) { if (/^ph_/.test(k)) ls.removeItem(k); }); } catch (e) {}
      }
    };
    document.body.appendChild(bar);
    lift(); window.addEventListener('resize', lift);
  };

  // Reopen the choice (Privacy page button, or any page).
  window.lmConsent = function () { hide(); show(); };

  var c = get();
  if (c === 'yes') load();
  else if (c === 'no') window.__lmPh = null;
  else {
    // A new person is met by Юсуф and Марьям first (/meet-new.js): the bar waits until that is over.
    var first = function () {
      var m = window.__lmMeet;
      if (m && m.wait()) window.addEventListener('lm:meet-end', function () { setTimeout(function () { if (!get()) show(); }, 600); }, { once: true });
      else show();
    };
    if (document.body) first();
    else document.addEventListener('DOMContentLoaded', first);
  }
})();
