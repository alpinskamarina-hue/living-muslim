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
    var q = new URLSearchParams(location.search), utm = q.get('utm_source') || q.get('ref') || q.get('src') || (q.get('r') === 's' ? 'share' : '');
    // An article without a mark: its own address is the mark (blog:slug, blog:en/slug), so «Источники и сервисы» shows which article works.
    if (!utm && page === 'blog') { var a = /^\/(en\/)?blog\/([\w-]+)\/?$/.exec(location.pathname); if (a) utm = ('blog:' + (a[1] || '') + a[2]).slice(0, 60); }
    var w = Math.min(screen.width, screen.height), device = w < 600 ? 'mobile' : w < 1000 ? 'tablet' : 'desktop';
    var sent = false, timer = null, EV = ['scroll', 'pointerdown', 'keydown', 'touchstart'];
    var send = function () {
      if (sent) return;
      sent = true; clearTimeout(timer);
      EV.forEach(function (e) { window.removeEventListener(e, send, true); });
      document.removeEventListener('visibilitychange', vis);
      var body = JSON.stringify({ vid: vid, page: page, ref: ref, utm: utm, device: device, lang: (navigator.language || '').slice(0, 2),
        wd: navigator.webdriver === true ? 1 : 0, me: ls.getItem('lm.notrack') === '1' ? 1 : 0 });
      if (navigator.sendBeacon) navigator.sendBeacon('/api/hit', new Blob([body], { type: 'application/json' }));
      else fetch('/api/hit', { method: 'POST', body: body, headers: { 'Content-Type': 'application/json' }, keepalive: true });
    };
    var arm = function () { if (!timer && document.visibilityState === 'visible') timer = setTimeout(send, 4000); };
    var vis = function () { if (document.visibilityState === 'visible') arm(); else { clearTimeout(timer); timer = null; } };
    EV.forEach(function (e) { window.addEventListener(e, send, { capture: true, passive: true }); });
    document.addEventListener('visibilitychange', vis);
    arm();
  } catch (e) {}
})();
