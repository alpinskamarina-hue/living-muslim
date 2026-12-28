// Telegram opens links in a browser of its own (28.12.2026, mockup approved by Ильгиз: /mnt/project-files/come-back-link/mockup.png).
// That browser has a storage of its own, so an account of Safari or Chrome is not seen in it, and Google often refuses to sign in there.
// A thin strip on top offers the real browser; the person may also stay. On the landing and in the app:
//   <script src="/tg-bar.js" defer></script>
// Not shown: outside Telegram, signed in, with marks on this phone (they would stay behind), after ✕, and on links of the bot (src/tgGate.ts).
// The browsers of Instagram, Facebook, Threads and TikTok get the same strip (28.12.2026, /mnt/project-files/install-easy/mockup.png):
// nothing can be installed from them. The way out carries ?install=1, and public/install.js opens the steps there.
// Others use window.__lmTg: in() is this Telegram, app() the name of any such app or '', install() leaves to install, free() may leave without losing marks, out(path) opens the path in the real browser.
(function () {
  if (window.__lmTg) return;
  var ua = navigator.userAgent, ios = /iphone|ipad|ipod/i.test(ua) || (/macintosh/i.test(ua) && navigator.maxTouchPoints > 1), phone = ios || /android/i.test(ua), bar = null;
  var other = !phone ? '' : /instagram/i.test(ua) ? 'Instagram' : /barcelona/i.test(ua) ? 'Threads' : /fban|fbav|fb_iab/i.test(ua) ? 'Facebook' : /musical_ly|bytedance|tiktok|trill/i.test(ua) ? 'TikTok' : '';
  function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } }
  function json(k) { try { return JSON.parse(ls(k) || 'null'); } catch (e) { return null; } }
  function inTg() { return phone && ('TelegramWebview' in window || 'TelegramWebviewProxy' in window || 'TelegramWebviewProxyProto' in window); }
  function app() { return other || (inTg() ? 'Telegram' : ''); }
  function marks() { var s = json('qadam.v1') || {}, any = function (o) { return Boolean(o) && Object.keys(o).length > 0; }; return (s.habits || []).length > 0 || any(s.log) || any(s.prayers) || any(s.notes); }
  function free() { var a = json('lm.auth'); return !(a && a.access_token) && !marks(); }
  function en() { return /[?&]lang=en(&|$)/.test(location.search) || (document.documentElement.lang || 'ru').slice(0, 2) === 'en'; }
  function url(path) {
    var u = new URL(path || location.pathname + location.search, location.origin), rest = u.host + u.pathname + u.search;
    return ios ? 'x-safari-https://' + rest : 'intent://' + rest + '#Intent;scheme=https;action=android.intent.action.VIEW;category=android.intent.category.BROWSABLE;end';
  }
  /** Still here a moment later: this Telegram did not let the address out, so say how to do it by hand. */
  function out(path) {
    location.href = url(path);
    setTimeout(function () { if (document.visibilityState === 'visible') { if (other && window.__lmInst) { hide(); window.__lmInst.hand(other); } else show(true); } }, 1800);
  }
  /** To the real browser to install there. The mark is in the address here too: the menu of the app opens this very address. */
  function install() {
    var u = new URL(location.href); u.searchParams.set('install', '1');
    try { history.replaceState(history.state, '', u.pathname + u.search + u.hash); } catch (e) { /* */ }
    out(u.pathname + u.search);
  }
  function hide() { if (bar) { bar.remove(); bar = null; } }
  function show(hand) {
    hide();
    var e = en(), t = function (r, x) { return e ? x : r; };
    bar = document.createElement('div'); bar.id = 'lm-tg'; bar.setAttribute('role', 'region'); bar.setAttribute('aria-label', 'Telegram');
    bar.style.cssText = 'position:' + (hand ? 'fixed;left:0;right:0;top:0' : 'relative') + ';z-index:2147483640;display:flex;align-items:center;gap:8px;box-sizing:border-box;padding:calc(8px + env(safe-area-inset-top,0px)) 6px 8px 14px;background:#fffaf0;color:#16241c;border-bottom:1px solid #e6dcc4;font:13px/1.35 Manrope,system-ui,-apple-system,sans-serif;text-align:left';
    var p = document.createElement('span'); p.style.cssText = 'flex:1;min-width:0';
    var b = document.createElement('b'); b.style.cssText = 'display:block;font-size:14px';
    b.textContent = hand ? t('Не открылось?', 'It did not open?') : t('Это браузер ' + app(), 'This is ' + app() + '’s browser');
    p.appendChild(b);
    if (hand || innerWidth >= 350) p.appendChild(document.createTextNode(hand ? t('Открой меню Telegram ⋯ и выбери «Открыть в браузере».', 'Open the Telegram menu ⋯ and choose to open in the browser.') : other ? t('Отсюда приложение не поставить', 'The app cannot be installed from here') : t('В браузере вход сохранится надёжнее', 'A browser keeps you signed in more reliably')));
    bar.appendChild(p);
    if (!hand) {
      var a = document.createElement('button'); a.type = 'button'; a.textContent = ios ? t('Открыть в Safari', 'Open in Safari') : t('Открыть в браузере', 'Open in browser');
      a.style.cssText = 'flex:none;min-height:44px;padding:0 13px;border:0;border-radius:13px;background:#0f5132;color:#fff;font:800 13px Manrope,system-ui,sans-serif;cursor:pointer';
      a.onclick = function () { if (other) install(); else out(); }; bar.appendChild(a);
    }
    var x = document.createElement('button'); x.type = 'button'; x.textContent = '✕'; x.setAttribute('aria-label', t('Скрыть', 'Hide'));
    x.style.cssText = 'flex:none;width:40px;min-height:44px;border:0;background:none;color:#5b6a61;font-size:15px;cursor:pointer';
    x.onclick = function () { ls(OFF, '1'); hide(); }; bar.appendChild(x);
    document.body.insertBefore(bar, document.body.firstChild);
  }
  var OFF = other ? 'lm.iaBar' : 'lm.tgBar';
  window.__lmTg = { ios: ios, in: inTg, app: app, free: free, out: out, install: install };
  if (!phone || ls(OFF) || /[?&]via=tg(&|$)/.test(location.search)) return;
  // Telegram may add its object a moment after the page has started
  var left = 6, look = function () { if (app()) { if (free()) show(false); } else if (left-- > 0) setTimeout(look, 300); };
  look();
  window.addEventListener('lm:auth', hide);
})();
