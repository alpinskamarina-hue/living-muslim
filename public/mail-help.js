// «Чтобы письмо с кодом не терялось» (28.12.2026, mockup approved by Ильгиз: /mnt/project-files/mail-safe/mockup.png).
// One helper for every form that sends a sign-in code, on the landing and in the app (src/mailHelp.ts):
//   lmMail.typo(email)     → the address the person probably meant, or ''. Only a question, they may keep their own.
//   lmMail.ask(email)      → a promise of the key of this request; call it just before the code is asked for.
//   lmMail.watch(key, cb)  → cb('ok' | 'slow' | 'noaddr' | 'full' | 'refused' | 'error') when it is known what became of the letter;
//                            returns stop(). Nothing is known (no answer, old database) → cb is never called.
//   lmMail.ev(key, 'err' | 'bad') → the code could not be sent / a wrong code was typed.
// The key is random and stays in this page, so only the phone that asked can learn about its own letter.
(function () {
  if (window.lmMail) return;
  var SB = 'https://pbpllsoiesquknuibyyj.supabase.co', KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';
  // Where people really have mail, most used first: a near miss of one of these is asked about.
  var BIG = ['gmail.com', 'icloud.com', 'hotmail.com', 'outlook.com', 'yahoo.com', 'yandex.ru', 'mail.ru', 'live.com', 'inbox.ru', 'rambler.ru', 'proton.me', 'protonmail.com', 'googlemail.com', 'yandex.com', 'abv.bg', 'hotmail.nl', 'hotmail.fr', 'hotmail.co.uk', 'outlook.fr', 'outlook.de', 'yahoo.fr', 'yahoo.co.uk', 'yahoo.de', 'live.nl', 'web.de', 'ziggo.nl', 'orange.fr'];
  // Real ones that look like a near miss, and short ones that are never guessed.
  var REAL = ['mail.com', 'email.com', 'ymail.com', 'gmx.com', 'gmx.de', 'gmx.net', 'gmx.at', 'gmx.ch', 'gmx.fr', 'me.com', 'mac.com', 'msn.com', 'aol.com', 'aol.de', 'pm.me', 'hey.com', 'zoho.com', 'zoho.eu', 'mail.bg', 'mail.de', 'mail.kz', 'mail.ua', 'mail.uz', 'mail.tj', 'mail.az', 'mai.ru', 'ya.ru', 'bk.ru', 'list.ru', 'internet.ru', 'inbox.lv', 'inbox.lt', 'inbox.com', 'tuta.com', 'tutanota.com', 'fastmail.com', 'yandex.kz', 'yandex.by', 'yandex.ua', 'yandex.uz', 'live.ru', 'live.fr', 'live.de', 'live.be', 'live.se', 'live.dk', 'live.it', 'live.co.uk', 'home.nl', 'kpnmail.nl', 'planet.nl', 'free.fr', 'sfr.fr', 'wanadoo.fr', 't-online.de', 'freenet.de', 'privaterelay.appleid.com'];
  // The same name in many countries (hotmail.es, yahoo.com.tr): a real country ending is left alone.
  var MANY = /^(hotmail|outlook|yahoo|live|yandex|ymail|gmx)\.(co\.|com\.)?[a-z]{2}$/;
  var NOT = /^(hotmail|outlook|yahoo|live|yandex|ymail|gmx)\.(co|cm|om|ry|tu|ey)$/;

  /** How many letters are wrong, missing, extra or swapped. */
  function far(a, b) {
    var d = [], i, j;
    for (i = 0; i <= a.length; i++) { d[i] = [i]; for (j = 1; j <= b.length; j++) d[i][j] = i ? 0 : j; }
    for (i = 1; i <= a.length; i++) for (j = 1; j <= b.length; j++) {
      var c = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
    return d[a.length][b.length];
  }
  function typo(email) {
    var e = String(email || '').trim().toLowerCase(), at = e.lastIndexOf('@');
    if (at < 1 || /\s/.test(e)) return '';
    var name = e.slice(0, at), dom = e.slice(at + 1), to = '';
    if (!dom || BIG.indexOf(dom) >= 0 || REAL.indexOf(dom) >= 0) return '';
    var clean = dom.replace(/,/g, '.').replace(/\.{2,}/g, '.').replace(/^\.+|\.+$/g, '');
    // gmail and icloud have one address only: gmail.ru, icloud.con, gmail.co
    if (/^(gmail|icloud)\.[a-z.]*$/.test(clean)) to = clean.split('.')[0] + '.com';
    else if (MANY.test(clean) && !NOT.test(clean)) to = clean;
    else {
      var fixed = clean.replace(/\.(con|cpm|cim|cmo|ocm|comm|coom|comn|vom|xom|dom|cok|c0m|com[a-z])$/, '.com');
      if (BIG.indexOf(fixed) >= 0 || REAL.indexOf(fixed) >= 0) to = fixed;
      else {
        var best = 9;
        for (var i = 0; i < BIG.length; i++) {
          var n = far(fixed, BIG[i]), max = BIG[i].length >= 9 ? 2 : 1;
          if (n <= max && n < best && ((n === 1 && BIG[i].length >= 9) || fixed[0] === BIG[i][0])) { best = n; to = BIG[i]; }
        }
        // someone's own domain: only the ending is certainly wrong (.con and .comm exist nowhere)
        if (!to && /\.(con|comm|cmo|ocm|vom|xom)$/.test(clean)) to = fixed;
      }
    }
    return to && to !== dom ? name + '@' + to : '';
  }

  function hex(n) { var a = new Uint8Array(n), s = ''; crypto.getRandomValues(a); for (var i = 0; i < n; i++) s += (a[i] + 256).toString(16).slice(1); return s; }
  var sid = ''; // this visit: a mistyped address and the right one after it are one person
  function rpc(b) {
    return fetch(SB + '/rest/v1/rpc/lm_mail_ticket', { method: 'POST', keepalive: true, headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(b) });
  }
  function ask(email) {
    var key = '';
    try { key = hex(16); sid = sid || hex(8); } catch (e) { return Promise.resolve(''); }
    // The code never waits for this longer than a moment.
    return Promise.race([
      rpc({ p_key: key, p_email: String(email).trim().toLowerCase(), p_sid: sid, p_ev: 'ask' }).then(function (r) { return r.ok ? key : ''; }).catch(function () { return ''; }),
      new Promise(function (res) { setTimeout(function () { res(key); }, 1500); }),
    ]);
  }
  function ev(key, what) { if (key) rpc({ p_key: key, p_email: '', p_ev: what }).catch(function () { /* */ }); }

  var WAIT = [3, 4, 5, 6, 8, 10, 15, 15, 20, 20, 30, 30, 45, 60, 60]; // seconds between questions, about 5 minutes in all
  function watch(key, cb) {
    var on = Boolean(key), i = 0, last = '', t = 0;
    function next() { if (on && i < WAIT.length) t = setTimeout(go, WAIT[i++] * 1000); }
    function go() {
      if (document.visibilityState === 'hidden' && i < WAIT.length) { next(); return; }
      fetch('/api/invest?op=mailstate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key: key }) })
        .then(function (r) { return r.ok ? r.json() : {}; }).catch(function () { return {}; }).then(function (j) {
          if (!on) return;
          var st = j.st || '';
          if (st && st !== 'sent' && st !== last) { last = st; cb(st); }
          if (st === 'ok') { on = false; return; }
          next();
        });
    }
    next();
    return function () { on = false; clearTimeout(t); };
  }
  window.lmMail = { typo: typo, ask: ask, ev: ev, watch: watch };
})();
