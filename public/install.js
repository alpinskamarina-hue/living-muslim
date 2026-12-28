// «Поставить на телефон» (28.12.2026, mockup approved by Ильгиз: /mnt/project-files/install-easy/mockup.png). The one place that
// knows how the site gets on the home screen of each phone; the landing and the app both load it, before /tg-bar.js:
//   <script src="/install.js" defer></script>
// Android, desktop Chrome: the system window. iPhone and iPad: Apple has no button for sites, so pictures of the steps, by the
// version of Safari (support.apple.com/ru-ru/guide/iphone/iphea86e5236/ios): 27 «≡» left of the address, 26 «•••» right of it,
// older the Share button at the bottom, iPad the Share button at the top. Inside Instagram, Facebook, Threads, TikTok, Telegram
// nothing can be installed: public/tg-bar.js leads to the real browser with ?install=1, and the steps open there.
//   window.__lmInst.open({ en, close })   the sheet;   .lines(en)   the two steps as words;   buttons .js-install open it by themselves
(function () {
  if (window.__lmInst) return;
  var ua = navigator.userAgent, root = document.documentElement, box = null, after = null;
  var pad = /ipad/i.test(ua) || (/macintosh/i.test(ua) && navigator.maxTouchPoints > 1);
  var ios = pad || /iphone|ipod/i.test(ua);
  var safari = /version\/\d+.*safari/i.test(ua) && !/crios|fxios|edgios|opios|opt\/|yabrowser|gsa\/|ddg\/|duckduckgo/i.test(ua);
  // iOS 26 and later write «iPhone OS 18_…» for good: only Safari's own version tells them apart.
  var ver = Number((ua.match(/Version\/(\d+)/) || [])[1] || 0);
  var kind = !ios ? 'menu' : pad ? 'pad' : ver >= 27 ? '27' : ver === 26 || !ver ? '26' : 'old';
  function installed() { return matchMedia('(display-mode: standalone)').matches || navigator.standalone === true; }
  function english() {
    if (root.hasAttribute('data-l')) return root.getAttribute('data-l') === 'en';
    if (/[?&]lang=en(&|$)/.test(location.search) || /^\/en(\/|$)/.test(location.pathname)) return true;
    if (/[?&]lang=ru(&|$)/.test(location.search)) return false;
    try { var l = (JSON.parse(localStorage.getItem('qadam.v1') || 'null') || { settings: {} }).settings.lang; if (l) return l === 'en'; } catch (e) { /* */ }
    return /^en\b/i.test(navigator.language);
  }
  function data() { try { return Boolean(localStorage.getItem('qadam.v1')) && !root.hasAttribute('data-l'); } catch (e) { return false; } }

  // ── the system window ──
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); window.__lmInstall = e; if (box && box.redraw) box.redraw(); });
  window.addEventListener('appinstalled', function () { window.__lmInstall = null; close(); done(); });
  function prompt() {
    var e = window.__lmInstall; if (!e) return false;
    window.__lmInstall = null; window.dispatchEvent(new Event('lm-inst-used')); // it works once: src/push.ts forgets it too
    e.prompt(); e.userChoice.then(function (c) { if (c && c.outcome === 'accepted') { close(); done(); } }).catch(function () { /* */ });
    return true;
  }
  /** The buttons of the landing after it is done. */
  function done() {
    document.querySelectorAll('.js-install').forEach(function (b) {
      if (b.classList.contains('hero-inst')) { b.remove(); return; }
      var p = document.createElement('p'); p.className = 'inst-done';
      p.textContent = english() ? '✓ Installed. Open Living Muslim from your home screen.' : '✓ Установлено. Открой Living Muslim с экрана телефона.';
      b.replaceWith(p);
    });
  }

  // ── pictures ──
  function svg(d, s) { return '<svg viewBox="0 0 24 24" width="' + (s || 20) + '" height="' + (s || 20) + '" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>'; }
  var SHARE = '<path d="M12 3v12M8 7l4-4 4 4"/><path d="M7 11H5v10h14V11h-2"/>', PLUS = '<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8v8M8 12h8"/>',
    LINES = '<path d="M5 7h14M5 12h14M5 17h14"/>', DOTS = '<g fill="currentColor" stroke="none"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></g>',
    BACK = '<path d="M15 5l-7 7 7 7"/>', NEXT = '<path d="M9 5l7 7-7 7"/>', BOOK = '<path d="M12 6c-2-1.5-5-2-8-1.5V18c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5V4.500c-3-.5-6 0-8 1.5zM12 6v13.5"/>', TABS = '<rect x="4" y="8" width="12" height="12" rx="2"/><path d="M8 8V4h12v12h-4"/>';
  var HOST = 'living-muslim.app';
  function rb(d, hit) { return '<i class="li-rb' + (hit ? ' li-hit' : '') + '">' + svg(d) + '</i>'; }
  function bar() {
    if (kind === '27') return '<div class="li-sb">' + rb(BACK) + '<div class="li-ad"><em class="li-hit">' + svg(LINES, 18) + '</em>' + HOST + '</div></div>';
    if (kind === '26') return '<div class="li-sb">' + rb(BACK) + '<div class="li-ad">' + HOST + '</div>' + rb(DOTS, true) + '</div>';
    if (kind === 'pad') return '<div class="li-sb">' + rb(BACK) + '<div class="li-ad">' + HOST + '</div>' + rb(SHARE, true) + '</div>';
    return '<div class="li-sb li-old">' + rb(BACK) + rb(NEXT) + rb(SHARE, true) + rb(BOOK) + rb(TABS) + '</div>';
  }
  function row(d, t) { return '<div class="li-rw"><span>' + t + '</span>' + svg(d) + '</div>'; }
  function step(n, t, pic) { return '<li><div class="li-tx"><i>' + n + '</i><span>' + t + '</span></div><div class="li-pic" aria-hidden="true">' + pic + '</div></li>'; }

  // ── words ──
  function words(en) {
    var t = function (ru, e) { return en ? e : ru; };
    var press = { 27: t('Нажми <b>три полоски</b> слева от адреса', 'Tap the <b>three lines</b> left of the address'), 26: t('Нажми <b>три точки</b> справа от адреса', 'Tap the <b>three dots</b> right of the address'),
      old: t('Нажми <b>«Поделиться»</b> внизу экрана', 'Tap <b>Share</b> at the bottom of the screen'), pad: t('Нажми <b>«Поделиться»</b> вверху справа', 'Tap <b>Share</b> at the top right') }[kind];
    return { t: t, press: press, share: t('Выбери <b>«Поделиться»</b>', 'Choose <b>Share</b>'),
      home: t('Прокрути вниз: <b>«На экран „Домой“»</b>, потом <b>«Добавить»</b>', 'Scroll down: <b>Add to Home Screen</b>, then <b>Add</b>') };
  }
  /** Two steps as plain words, for the places that have their own list. */
  function lines(en) {
    var w = words(en), plain = function (s) { return s.replace(/<[^>]+>/g, ''); };
    return [(ios && !safari ? w.t('Открой сайт в Safari. ', 'Open the site in Safari. ') : '') + plain(w.press) + (kind === '26' || kind === '27' ? w.t(', потом «Поделиться»', ', then Share') : ''), plain(w.home)];
  }

  var CSS = '#lm-inst{position:fixed;inset:0;z-index:2147483600;font:15px/1.4 Manrope,system-ui,-apple-system,sans-serif;text-align:left;--b:#fffaf0;--s:#fff;--k:#2b2219;--m:#6b5b47;--l:#e6dcc4;--g:#11553a}' +
    '#lm-inst *{box-sizing:border-box}#lm-inst .li-dm{position:absolute;inset:0;background:rgba(10,26,18,.65)}' +
    '#lm-inst .li-sh{position:absolute;left:50%;transform:translateX(-50%);bottom:0;width:100%;max-width:480px;max-height:calc(100% - 24px);overflow:auto;direction:ltr;overscroll-behavior:contain;background:var(--b);color:var(--k);border-radius:26px 26px 0 0;padding:14px 16px calc(20px + env(safe-area-inset-bottom,0px))}' +
    '#lm-inst.li-pt .li-sh{bottom:calc(46px + env(safe-area-inset-bottom,0px));width:calc(100% - 16px);max-height:calc(100% - 66px - env(safe-area-inset-bottom,0px));border-radius:26px;padding-bottom:14px}' +
    '#lm-inst.li-up .li-sh{bottom:auto;top:50%;transform:translate(-50%,-50%);max-height:calc(100% - 120px);border-radius:26px;padding:20px}' +
    '#lm-inst h3{font:700 28px/1.05 "Cormorant Garamond",Georgia,serif;color:var(--g);margin:0 44px 0 0;outline:0}#lm-inst p{margin:4px 0 12px;font-size:14.5px;color:var(--m)}#lm-inst ol{list-style:none;margin:0;padding:0}' +
    '#lm-inst .li-x{position:absolute;top:8px;right:8px;width:44px;height:44px;border:0;background:none;color:var(--m);font:inherit;font-size:17px;cursor:pointer}' +
    '#lm-inst li{border:1px solid var(--l);background:var(--s);border-radius:18px;padding:10px;margin:0 0 8px}#lm-inst .li-tx{display:flex;gap:10px;align-items:center}#lm-inst .li-tx i{flex:none;width:28px;height:28px;border-radius:50%;background:#11553a;color:#fff;font-style:normal;font-weight:800;display:grid;place-items:center}' +
    '#lm-inst .li-pic{margin-top:8px;background:#e3e6ea;border-radius:13px;padding:7px 9px;color:#111}#lm-inst .li-rw{display:flex;justify-content:space-between;align-items:center;background:#fff;border-radius:11px;padding:8px 13px;font:500 15px/1.4 -apple-system,system-ui,sans-serif;box-shadow:0 0 0 2.5px #d9a43c}' +
    '#lm-inst .li-sb{display:flex;gap:8px;align-items:center}#lm-inst .li-sb.li-old{justify-content:space-between}#lm-inst .li-rb{flex:none;width:36px;height:36px;border-radius:50%;background:#fff;display:grid;place-items:center}#lm-inst .li-ad{flex:1;min-width:0;height:36px;border-radius:18px;background:#fff;position:relative;display:flex;align-items:center;justify-content:center;font:500 13.5px -apple-system,system-ui,sans-serif}#lm-inst .li-ad em{position:absolute;left:3px;width:30px;height:30px;border-radius:50%;display:grid;place-items:center}#lm-inst .li-hit{background:#fff6de;box-shadow:0 0 0 3px #e0b45c}' +
    '#lm-inst .li-alt{margin:4px 2px 0;font-size:13px}#lm-inst .li-alt svg{width:16px;height:16px;vertical-align:-3px}' +
    '#lm-inst .li-go{display:block;width:100%;min-height:50px;margin-top:10px;border:0;border-radius:15px;background:#11553a;color:#fff;font:800 16px Manrope,system-ui,sans-serif;cursor:pointer}' +
    '#lm-inst .li-ar{position:absolute;display:flex;align-items:center;gap:8px;color:#f6dca0;font-weight:700;bottom:calc(10px + env(safe-area-inset-bottom,0px));animation:lmi 1.4s ease-in-out infinite}#lm-inst .li-ar.li-a27{left:84px}#lm-inst .li-ar.li-a26{right:22px}#lm-inst .li-ar.li-aold{left:50%;margin-left:-11px}#lm-inst .li-ar.li-apad{bottom:auto;top:12px;right:22px}#lm-inst .li-ar.li-atop{bottom:auto;top:10px;right:12px}' +
    '@keyframes lmi{50%{transform:translateY(5px)}}@media (prefers-reduced-motion:reduce){#lm-inst .li-ar{animation:none}}@media (max-width:350px){#lm-inst .li-rb{width:30px;height:30px}#lm-inst .li-ad{font-size:12px;padding-left:28px}}@media (max-height:480px){#lm-inst .li-ar{display:none}#lm-inst.li-pt .li-sh{bottom:0;max-height:100%}}';
  var DARK = '{--b:#17221b;--s:#1f2c24;--k:#f1e8d8;--m:#b9ac95;--l:#33443a;--g:#e0b45c}';
  CSS += 'html[data-theme="dark"] #lm-inst' + DARK + '@media (prefers-color-scheme:dark){html:not([data-theme="light"]) #lm-inst' + DARK + '}';
  function arrow(up) { return '<svg width="22" height="26" viewBox="0 0 22 26" fill="none" stroke="#e0b45c" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="' + (up ? 'M11 24V4M4 11l7-7 7 7' : 'M11 2v20M4 15l7 7 7-7') + '"/></svg>'; }

  /** Gone without telling who opened it: the screen under it has closed itself. */
  function drop() { after = null; close(); }
  function close() {
    if (!box) return;
    var b = box, f = after; box = after = null; document.removeEventListener('keydown', key); b.remove();
    if (b.was && b.was.focus) try { b.was.focus(); } catch (e) { /* */ }
    if (f) f();
  }
  function key(e) { if (e.key === 'Escape') close(); }
  /** cls: pt = room for an arrow at the bottom, up = a card in the middle (iPad). */
  function sheet(cls, title, html, tail) {
    if (!document.getElementById('lm-inst-css')) { var s = document.createElement('style'); s.id = 'lm-inst-css'; s.textContent = CSS; document.head.appendChild(s); }
    var was = document.activeElement, f = after; after = null; close(); after = f;
    box = document.createElement('div'); box.id = 'lm-inst'; box.className = cls; box.was = was;
    box.innerHTML = '<div class="li-dm"></div><div class="li-sh" role="dialog" aria-modal="true" aria-label="' + title + '"><button type="button" class="li-x" aria-label="' + (english() ? 'Close' : 'Закрыть') + '">✕</button><h3 tabindex="-1">' + title + '</h3>' + html + '</div>' + (tail || '');
    box.querySelector('.li-dm').onclick = close; box.querySelector('.li-x').onclick = close;
    document.body.appendChild(box); document.addEventListener('keydown', key); box.querySelector('h3').focus({ preventScroll: true });
    return box;
  }

  function open(o) {
    o = o || {};
    if (installed()) { if (o.close) o.close(); return; }
    var en = o.en === undefined ? english() : o.en, w = words(en), t = w.t, tg = window.__lmTg, app = tg && tg.app && tg.app();
    if (box) drop();
    after = o.close || null;
    if (app) {
      var note = tg.free() ? '' : '<p>' + t('Чтобы отметки не потерялись, войди здесь: Профиль → «Аккаунт и вход», а потом так же там.', 'To keep your marks, sign in here: Profile → Account and sign-in, and then the same way there.') + '</p>';
      sheet('', ios ? t('Открой в Safari', 'Open in Safari') : t('Открой в браузере', 'Open in the browser'),
        '<p>' + t('Это браузер ' + app + '. Отсюда приложение не поставить.', 'This is the browser of ' + app + '. The app cannot be installed from here.') + '</p>' + note +
        '<button type="button" class="li-go">' + (ios ? t('Открыть в Safari', 'Open in Safari') : t('Открыть в браузере', 'Open in browser')) + '</button>').querySelector('.li-go').onclick = function () { close(); tg.install(); };
      return;
    }
    if (ios && !safari) {
      var url = location.origin + (data() ? '/app/' : location.pathname) + '?install=1';
      sheet('', t('Открой в Safari', 'Open in Safari'), '<p>' + t('Надёжнее всего ставить из Safari. Скопируй ссылку и вставь её там, шаги откроются сами.', 'Installing works best from Safari. Copy the link and paste it there, the steps open by themselves.') + '</p><button type="button" class="li-go">' + t('Скопировать ссылку', 'Copy link') + '</button>').querySelector('.li-go').onclick = function () {
        var b = this; if (navigator.clipboard) navigator.clipboard.writeText(url).then(function () { b.textContent = t('Ссылка скопирована', 'Link copied'); }).catch(function () { b.textContent = url; });
      };
      return;
    }
    if (ios) {
      var n = 1, menu = kind === '26' || kind === '27', li = step(n++, w.press, bar());
      if (menu) li += step(n++, w.share, row(SHARE, t('Поделиться', 'Share')));
      li += step(n, w.home, row(PLUS, t('На экран „Домой“', 'Add to Home Screen')));
      sheet(pad ? 'li-up' : 'li-pt', pad ? t('Поставь на iPad', 'Put it on your iPad') : t('Поставь на iPhone', 'Put it on your iPhone'),
        '<p>' + t('Несколько нажатий в Safari, около 10 секунд', 'A few taps in Safari, about 10 seconds') + '</p><ol>' + li + '</ol><p class="li-alt">' +
        (menu ? t('Кнопка ' + svg(SHARE) + ' видна сразу? Нажми её и переходи к шагу 3.<br>', 'Is the ' + svg(SHARE) + ' button already there? Tap it and go to step 3.<br>') : '') +
        t('Нет пункта «Домой»? Нажми в списке кружок со стрелкой вниз.', 'No “Home Screen” in the list? Tap the circle with an arrow down.') +
        (data() ? '<br>' + t('Потом открывай с иконки: твой прогресс уже там.', 'Then open it from the icon: your progress is already there.') : '') + '</p>',
        '<div class="li-ar li-a' + kind + '" aria-hidden="true">' + (kind === '26' || pad ? '<span>' + t('Нажми сюда', 'Tap here') + '</span>' + arrow(pad) : arrow() + '<span>' + t('Нажми сюда', 'Tap here') + '</span>') + '</div>');
      return;
    }
    // Android and computers: the button when the browser gives its window, the menu until then.
    var draw = function () {
      var one = window.__lmInstall;
      var b = sheet('', t('Поставь на телефон', 'Put it on your phone'), one
        ? '<p>' + t('Иконка на экране, открывается без браузера и работает без интернета.', 'An icon on your screen, opens without the browser and works offline.') + '</p><button type="button" class="li-go">' + t('Установить', 'Install') + '</button>'
        : '<p>' + t('Два шага в меню браузера:', 'Two steps in the browser menu:') + '</p><ol>' + step(1, t('Открой меню браузера <b>⋮</b>', 'Open the browser menu <b>⋮</b>'), row(DOTS, t('Меню', 'Menu'))) +
          step(2, t('Выбери <b>«Установить приложение»</b> или <b>«Добавить на главный экран»</b>', 'Choose <b>Install app</b> or <b>Add to Home screen</b>'), row(PLUS, t('Установить приложение', 'Install app'))) + '</ol>');
      if (one) b.querySelector('.li-go').onclick = prompt; else b.redraw = draw;
    };
    draw();
  }

  /** The app would not let the page out: where to tap by hand (public/tg-bar.js). */
  function hand(app) {
    var en = english(), t = words(en).t, ig = app === 'Instagram', w = ios ? 'Safari' : t('браузере', 'the browser');
    after = null;
    sheet('', t('Открой в ' + w, 'Open in ' + w), '<p>' + t(app + ' не отпустил сам. Два нажатия:', app + ' did not let you out by itself. Two taps:') + '</p><ol>' +
      step(1, ig ? t('Нажми <b>три точки</b> вверху справа', 'Tap the <b>three dots</b> at the top right') : t('Нажми <b>три точки</b>, обычно вверху справа', 'Tap the <b>three dots</b>, usually at the top right'), row(DOTS, t('Меню ' + app, 'Menu of ' + app))) +
      step(2, t('Выбери <b>«Открыть во внешнем браузере»</b>' + (ios ? ' или «Открыть в Safari»' : ''), 'Choose <b>Open in external browser</b>' + (ios ? ' or Open in Safari' : '')), row(SHARE, t('Открыть во внешнем браузере', 'Open in external browser'))) +
      '</ol><p class="li-alt">' + t('Там сразу откроются шаги установки.', 'The steps of installing open there right away.') + '</p>',
      ig ? '<div class="li-ar li-atop" aria-hidden="true"><span>' + t('Нажми сюда', 'Tap here') + '</span>' + arrow(true) + '</div>' : '');
  }

  /** The button «Поставить»: the system window where there is one, else the sheet. */
  function start() { if (!prompt()) open(); }

  window.__lmInst = { kind: kind, ios: ios, start: start, drop: drop, open: open, close: close, lines: lines, hand: hand };

  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('.js-install'); if (!b) return;
    e.preventDefault(); start();
  });
  if (installed()) { done(); return; }
  // Came from Instagram or from another browser to install: the steps at once. The mark leaves the address, the icon must not keep it.
  if (/[?&]install=1(&|$)/.test(location.search)) {
    var u = new URL(location.href); u.searchParams.delete('install');
    window.addEventListener('load', function () { setTimeout(function () { if (window.__lmTg && window.__lmTg.app()) return; history.replaceState(history.state, '', u.pathname + u.search + u.hash); if (!installed() && !box) open(); }, 700); });
  }
})();
