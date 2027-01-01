// Living Muslim: anonymous visit counter (no cookies, no IP). Usage: <script src="/hit.js" data-page="landing" defer></script>
// A visit counts only when the page was really looked at: 4 seconds on screen, or a scroll, tap or key.
// Robots that open a page and leave at once are not counted. Automated browsers and the owner's own phone
// (Profile → Аналитика → «Не считать этот телефон») are sent with a mark, and the server keeps them apart.
(function () {
  try {
    var s = document.currentScript, page = (s && s.getAttribute('data-page')) || 'landing';
    var ls = window.localStorage, vid = ls.getItem('lm.vid');
    if (!vid) { vid = (Math.random().toString(36).slice(2) + Date.now().toString(36)).replace(/[^a-z0-9]/g, '').slice(0, 24); ls.setItem('lm.vid', vid); }
    var ref = '';
    try { var h = document.referrer && new URL(document.referrer).hostname.replace(/^www\./, ''); if (h && h !== location.hostname && !/^living-muslim\.(app|vercel\.app)$/.test(h)) ref = h; } catch (e) {}
    var q0 = new URLSearchParams(location.search), nets = { tg: 't.me', ig: 'instagram.com', fb: 'facebook.com', th: 'threads.com', yt: 'youtube.com' };
    // A link of Сафир's post says its network (?src=s12&n=tg): the apps of the networks often hide where a person came from.
    if (!ref && /^s\d+$/.test(q0.get('src') || '')) ref = nets[q0.get('n')] || '';
    var q = new URLSearchParams(location.search), utm = q.get('utm_source') || q.get('ref') || q.get('src') || (q.get('r') === 's' ? 'share' : '');
    // An article without a mark: its own address is the mark (blog:slug, blog:en/slug), so «Источники и сервисы» shows which article works.
    if (!utm && page === 'blog') { var a = /^\/(en\/)?blog\/([\w-]+)\/?$/.exec(location.pathname); if (a) utm = ('blog:' + (a[1] || '') + a[2]).slice(0, 60); }
    // Every article counts for itself (supabase/blog-views.sql): opened, read to the end, went on to the app.
    var am = page === 'blog' && /^\/(en\/)?blog\/([a-z0-9-]{1,80})\/?$/.exec(location.pathname), art = am ? (am[1] || '') + am[2] : '', own = false;
    try { own = !!document.referrer && (new URL(document.referrer).hostname === location.hostname || window.top !== window); } catch (e) { own = true; }
    // «Откуда пришли анкеты» (supabase/nikah-grow.sql): the link of a partner (/nikah?p=amina), a meeting (/nikah/m/<code>), a post
    // (?src=s12 on any page) or a shared profile; else the site a person came from. src/nikahGrow.ts sends it once the profile exists.
    var nk = /^\/(?:en\/)?nikah(?:\/(m|a)\/([a-z0-9]{6,12}))?/.exec(location.pathname), np = (q.get('p') || '').toLowerCase();
    var mark = nk && nk[1] === 'm' ? 'm:' + nk[2] : nk && /^[a-z0-9-]{2,30}$/.test(np) ? 'p:' + np : /^s\d{1,9}$/.test(q.get('src') || '') ? q.get('src') : nk && nk[1] === 'a' ? 'a' : '';
    if (nk && /^[pm]:/.test(mark)) utm = mark;
    if (mark || (nk && ref && !ls.getItem('lm.nk.src'))) ls.setItem('lm.nk.src', (mark || 'r:' + ref).slice(0, 70) + '|' + Date.now());
    var w = Math.min(screen.width, screen.height), device = w < 600 ? 'mobile' : w < 1000 ? 'tablet' : 'desktop';
    var tz = ''; try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) {}
    // TOUCH: only a person does it (a robot's window.scrollTo gives «scroll» alone). A touch after the visit was sent
    // goes as a second short message («up»), so the reports can tell people from pages that were only opened.
    // «Сейчас в приложении» (supabase/online.sql): while the page is on screen, a sign once a minute with the section opened
    // last. Not from the Штаб, not from a robot or the owner's phone; on the site only after a touch; stops after 30 minutes
    // without a touch, so a forgotten screen is not a person.
    var hq = /^\/hq(\/|$)/.test(location.pathname), app = page === 'app' || /\/app\/?$/.test(location.pathname);
    var seen = Date.now(), pinged = 0;
    var here = function () { return !hq && (app || touched) && document.visibilityState === 'visible' && Date.now() - seen < 18e5; };
    var sec = function () { return page === 'app' ? String(window.__lmSec || '').slice(0, 48) : page; };
    var sent = false, touched = false, timer = null, TOUCH = ['pointerdown', 'keydown', 'touchstart', 'wheel'];
    var post = function (up) {
      var body = JSON.stringify({ vid: vid, page: page, ref: ref, utm: utm, device: device, lang: (navigator.language || '').slice(0, 2), tz: tz.slice(0, 40),
        act: touched ? 1 : 0, up: up ? 1 : 0, wd: navigator.webdriver === true ? 1 : 0, me: ls.getItem('lm.notrack') === '1' ? 1 : 0,
        on: here() ? 1 : 0, app: app ? 1 : 0, sec: sec(), art: art, own: own ? 1 : 0 });
      if (here()) pinged = Date.now();
      if (navigator.sendBeacon) navigator.sendBeacon('/api/hit', new Blob([body], { type: 'application/json' }));
      else fetch('/api/hit', { method: 'POST', body: body, headers: { 'Content-Type': 'application/json' }, keepalive: true });
    };
    var ping = function () {
      if (!sent || !here() || navigator.webdriver === true || ls.getItem('lm.notrack') === '1') return;
      pinged = Date.now();
      fetch('/api/hit', { method: 'POST', body: JSON.stringify({ now: 1, on: 1, vid: vid, app: app ? 1 : 0, sec: sec() }), headers: { 'Content-Type': 'application/json' }, keepalive: true }).catch(function () {});
    };
    var send = function () {
      if (sent) return;
      sent = true; clearTimeout(timer);
      window.removeEventListener('scroll', scrolled, true);
      document.removeEventListener('visibilitychange', vis);
      post(false);
    };
    var touch = function (e) {
      if (touched || e.isTrusted === false) return;
      touched = true;
      TOUCH.forEach(function (n) { window.removeEventListener(n, touch, true); });
      if (sent) post(true); else send();
    };
    // A finger or a wheel comes a moment before «scroll», so a person's scroll is already sent as a touch.
    var scrolled = function () { setTimeout(send, 50); };
    var arm = function () { if (!timer && document.visibilityState === 'visible') timer = setTimeout(send, 4000); };
    var vis = function () { if (document.visibilityState === 'visible') arm(); else { clearTimeout(timer); timer = null; } };
    TOUCH.forEach(function (n) { window.addEventListener(n, touch, { capture: true, passive: true }); });
    window.addEventListener('scroll', scrolled, { capture: true, passive: true });
    document.addEventListener('visibilitychange', vis);
    arm();
    if (art) {
      var opened = Date.now(), did = {}, tell = function (k) {
        if (did[k] || !touched) return;
        did[k] = 1;
        var m = { vid: vid, art: art, ref: ref, utm: utm, own: own ? 1 : 0, wd: navigator.webdriver === true ? 1 : 0, me: ls.getItem('lm.notrack') === '1' ? 1 : 0 };
        m[k] = 1;
        fetch('/api/hit', { method: 'POST', body: JSON.stringify(m), headers: { 'Content-Type': 'application/json' }, keepalive: true }).catch(function () {});
      };
      // Read: the end of the text was on screen, and not sooner than 20 seconds after the page opened (a quick scroll is not reading).
      var ended = function () {
        var el = document.querySelector('.art .body');
        if (!el || did.read || document.visibilityState !== 'visible') return;
        if (Date.now() - opened >= 20000 && el.getBoundingClientRect().bottom <= window.innerHeight + 40) tell('read');
      };
      setInterval(ended, 2000);
      document.addEventListener('click', function (e) {
        var l = e.target.closest && e.target.closest('a[href]');
        if (l && window.top === window && (/^\/app(\/|\?|$)/.test(l.getAttribute('href')) || l.closest('.try'))) { touched = true; tell('toapp'); }
      }, true);
    }
    TOUCH.forEach(function (n) { window.addEventListener(n, function () { seen = Date.now(); }, { capture: true, passive: true }); });
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') { seen = Date.now(); if (Date.now() - pinged > 30000) ping(); } });
    setInterval(ping, 60000);
  } catch (e) {}
})();
