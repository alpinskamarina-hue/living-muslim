// Living Muslim moved from living-muslim.vercel.app to living-muslim.app. Phone data (habits, marks, settings)
// lives in localStorage, which belongs to one address, so the old address packs it into the link and opens the new
// one; the new address unpacks it before the app starts. Nothing goes through a server: the part after # stays
// in the browser. Usage: <script src="/move.js"></script> in <head>, before the app.
(function () {
  var OLD = 'living-muslim.vercel.app', NEW = 'https://living-muslim.app';
  // Keys that tie the phone to a person: on the new address the login made there wins.
  var MINE = ['lm.auth', 'lm.cloud', 'lm.claimed2'];
  var TAG = '#lmmove=';
  var ls;
  try { ls = window.localStorage; } catch (e) { return; }
  if (!ls) return;

  function b64(bytes) {
    var s = '', i, CH = 0x8000;
    for (i = 0; i < bytes.length; i += CH) s += String.fromCharCode.apply(null, bytes.subarray(i, i + CH));
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function unb64(s) {
    s = s.replace(/-/g, '+').replace(/_/g, '/');
    while (s.length % 4) s += '=';
    var bin = atob(s), out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  function pipe(bytes, stream) {
    return new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer().then(function (b) { return new Uint8Array(b); });
  }
  var zip = typeof CompressionStream === 'function';

  // Test link only: ?lmmoveto=<another address of the same test build> plays the old address.
  var target = NEW, test = '';
  try {
    test = new URLSearchParams(location.search).get('lmmoveto') || '';
    if (test && /^https:\/\/living-muslim-[a-z0-9-]+-habibi9\.vercel\.app$/.test(test) && test !== location.origin) target = test;
    else test = '';
  } catch (e) { test = ''; }

  // ── Old address: pack everything and go. ──
  if (location.hostname === OLD || test) {
    window.__lmMoveOut = true;
    document.documentElement.style.visibility = 'hidden';
    var path = location.pathname + location.search.replace(/[?&]lmmoveto=[^&]*/, '').replace(/^&/, '?');
    var go = function (pack) { location.replace(target + path + (pack ? TAG + pack : location.hash)); };
    var d = {}, n = 0, k;
    try {
      for (var i = 0; i < ls.length; i++) { k = ls.key(i); if (k && k !== 'lm.vid') { d[k] = ls.getItem(k); n++; } }
    } catch (e) { /* */ }
    if (!n) { go(''); return; }
    // Huge data would not fit into a link: keep the main state and the small keys.
    var json = JSON.stringify({ v: 1, at: Date.now(), d: d });
    if (json.length > 1200000) {
      var small = {};
      for (k in d) if (k === 'qadam.v1' || k === 'istiqama.v1' || (d[k] || '').length < 20000) small[k] = d[k];
      json = JSON.stringify({ v: 1, at: Date.now(), d: small });
    }
    var raw = new TextEncoder().encode(json);
    (zip ? pipe(raw, new CompressionStream('gzip')).then(function (z) { return 'z' + b64(z); }) : Promise.resolve('j' + b64(raw)))
      .then(go, function () { go('j' + b64(raw)); });
    setTimeout(function () { go(''); }, 8000);
    return;
  }

  // ── New address: unpack once, before the app reads anything. ──
  var h = location.hash;
  if (h.indexOf(TAG) !== 0) return;
  var pack = h.slice(TAG.length);
  var clean = location.pathname + location.search;
  document.documentElement.style.visibility = 'hidden';
  window.__lmMoveIn = new Promise(function () {
    var bytes;
    try { bytes = unb64(pack.slice(1)); } catch (e) { bytes = null; }
    var p = !bytes ? Promise.reject() : pack[0] === 'z' ? pipe(bytes, new DecompressionStream('gzip')) : Promise.resolve(bytes);
    p.then(function (b) {
      var x = JSON.parse(new TextDecoder().decode(b)), d = (x && x.d) || {};
      var first = !ls.getItem('lm.movedIn');
      var score = function (s) {
        try { var o = JSON.parse(s || 'null'); return o ? (o.habits || []).length * 5 + Object.keys(o.log || {}).length + Object.keys(o.prayers || {}).length : -1; } catch (e) { return -1; }
      };
      for (var k in d) {
        if (typeof d[k] !== 'string') continue;
        var have = ls.getItem(k);
        if (have === null) { ls.setItem(k, d[k]); continue; }
        // Already moved once (or an old link opened again later): only fill in what is missing.
        if (k === 'lm.cloud') {
          // The same person on both addresses: keep the new login, add circles only the old phone knew.
          try {
            var a = JSON.parse(have), o = JSON.parse(d[k]);
            if (a && o && a.uid === o.uid) {
              var codes = (a.circles || []).map(function (c) { return c.code; });
              a.circles = (a.circles || []).concat((o.circles || []).filter(function (c) { return c && codes.indexOf(c.code) < 0; }));
              ls.setItem(k, JSON.stringify(a));
            }
          } catch (e) { /* */ }
          continue;
        }
        if (k === 'lm.dm') {
          try { var l = JSON.parse(have) || []; ls.setItem(k, JSON.stringify(l.concat((JSON.parse(d[k]) || []).filter(function (c) { return l.indexOf(c) < 0; })).slice(-500))); } catch (e) { /* */ }
          continue;
        }
        if (!first || MINE.indexOf(k) >= 0) continue;
        if (k === 'qadam.v1' && score(have) > score(d[k])) continue;
        ls.setItem(k, d[k]);
      }
      ls.setItem('lm.movedIn', String(Date.now()));
    }).catch(function () { /* broken link: start as usual */ }).then(function () {
      location.replace(clean);
    });
  });
})();
