// «Экран встречи» (27.12.2026, mockup approved by Ильгиз: /mnt/project-files/meeting/mockup.png): Юсуф and Марьям meet a new person
// about 3 seconds after the page opens, once. Include before /ga.js, which waits with its bar until the meeting is over:
//   <script src="/meet-new.js" data-page="landing|app" defer></script>
// Steps: 1 brother or sister → 2 the helper speaks → 3 «Что тебе ближе?» → 4 what is ready, then the account → 5 the nick → 6 «ник твой» (4–6 only in the app;
// 28.12.2026, mockup /mnt/project-files/nick-remind/nik-v-znakomstve-maket.png). Who goes away to sign in meets step 5 on the way back: nick().
// On the landing the answers go to the app through localStorage (lm.meet.new). In the app src/meetNew.ts decides who is new,
// opens it and does the work (city, first habit, sign-in). ?meet=1 shows it again to anybody, for a check.
// The voice: fixed phrases from /api/transcribe?clip=… (api/_meet.js), only after a tap; everything said is on the screen too.
// Counted like sections (no content): sec «meet», acts seen, bro, sis, near_…, google, mail, noacct, login, skip1…skip4, nick_seen, nick_took, nick_later, nick_share.
(function () {
  if (window.__lmMeet) return;
  var script = document.currentScript;
  var APP = ((script && script.dataset.page) || 'landing') === 'app';
  var FORCE = /[?&]meet=1(&|$)/.test(location.search);
  function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { return null; } }
  function isNew() {
    if (FORCE) return true;
    if (ls('lm.meet.seen') || ls('lm.onb')) return false;
    try { var a = JSON.parse(ls('lm.auth') || 'null'); if (a && a.access_token) return false; } catch (e) { /* */ }
    return APP || !(ls('qadam.v1') || ls('istiqama.v1'));
  }

  var S = {
    ru: {
      m: 'Юсуф', f: 'Марьям', h: 'Ас-саляму алейкум!', p: 'Мы твои помощники. Всё покажем и расскажем, не бойся. Ты брат или сестра?', bro: 'Я брат', sis: 'Я сестра',
      skip: 'Посмотрю сначала сам', skipF: 'Посмотрю сначала сама', have: 'Уже есть аккаунт? ', login: 'Войти', legal: ['Продолжая, ты принимаешь ', 'Условия', ' и ', 'Политику конфиденциальности'],
      hi: { m: 'Ва-алейкуму с-салям, брат! Я Юсуф, рад, что ты здесь. Я помогу тебе с намазом, Кораном и добрыми привычками. Давай начнём с одного маленького шага.', f: 'Ва-алейкуму с-салям, сестра! Я Марьям, рада, что ты здесь. Я помогу тебе с намазом, Кораном и добрыми привычками. Давай начнём с одного маленького шага.' },
      go: 'Давай, ', mute: 'Без звука', loud: 'Со звуком', step: 'Шаг {0} из 3', q: 'Что тебе сейчас ближе?',
      near: { pray: 'Молиться вовремя', quran: 'Читать Коран каждый день', habits: 'Полезные привычки', path: 'Я недавно в исламе', circle: ['Общаться с братьями', 'Общаться с сёстрами'] },
      wait: 'Готовлю для тебя…', done: 'Готово! Сохраним, чтобы это не потерялось? Это 10 секунд.', google: 'Продолжить с Google', mail: 'По почте', no: 'Пока без аккаунта', dlg: 'Знакомство',
      acc: { m: 'Аккаунт сохранён, брат! ', f: 'Аккаунт сохранён, сестра! ' }, noacc: { m: 'Хорошо, брат, аккаунт можно сохранить потом. ', f: 'Хорошо, сестра, аккаунт можно сохранить потом. ' },
      nick: { m: 'Последний шаг: выберем тебе ник. По нему друзья найдут тебя в Круге, позовут к себе и смогут позвонить. Номер телефона не нужен.', f: 'Последний шаг: выберем тебе ник. По нему подруги найдут тебя в Круге, позовут к себе и смогут позвонить. Номер телефона не нужен.' },
      field: 'твой ник', label: 'Ник', free: '✓ свободен', busy: 'занят', bad: 'латиница, от 3 знаков', chk: 'проверяю…', hint: 'Латинские буквы и цифры, от 3 знаков. Настоящее имя не обязательно.', take: 'Взять @{0}', take0: 'Взять ник', saving: 'Сохраняю…', later: 'Позже',
      ready: 'Готово', took: { m: 'МашаАллах, ник твой! Отправь его другу, и он сразу найдёт тебя в Круге.', f: 'МашаАллах, ник твой! Отправь его подруге, и она сразу найдёт тебя в Круге.' }, share: { m: 'Отправить другу', f: 'Отправить подруге' }, copied: 'Скопировано, вставь в сообщение', start: 'Начать',
    },
    en: {
      m: 'Yusuf', f: 'Maryam', h: 'Assalamu alaykum!', p: 'We are your helpers. We will show you everything, do not worry. Are you a brother or a sister?', bro: 'I am a brother', sis: 'I am a sister',
      skip: 'I will look around first', skipF: 'I will look around first', have: 'Already have an account? ', login: 'Sign in', legal: ['By continuing you accept the ', 'Terms', ' and the ', 'Privacy policy'],
      hi: { m: 'Wa alaykum assalam, brother! I am Yusuf, glad you are here. I will help you with prayer, Quran and good habits. Let us start with one small step.', f: 'Wa alaykum assalam, sister! I am Maryam, glad you are here. I will help you with prayer, Quran and good habits. Let us start with one small step.' },
      go: 'Let us go, ', mute: 'No sound', loud: 'With sound', step: 'Step {0} of 3', q: 'What is closest to you now?',
      near: { pray: 'Praying on time', quran: 'Reading Quran every day', habits: 'Good habits', path: 'I am new to Islam', circle: ['Talking with brothers', 'Talking with sisters'] },
      wait: 'Preparing it for you…', done: 'Ready! Shall we save it so it is not lost? It takes 10 seconds.', google: 'Continue with Google', mail: 'By email', no: 'No account for now', dlg: 'Meeting',
      acc: { m: 'Your account is saved, brother! ', f: 'Your account is saved, sister! ' }, noacc: { m: 'All right, brother, the account can be saved later. ', f: 'All right, sister, the account can be saved later. ' },
      nick: { m: 'The last step: let us choose your nick. Friends will find you by it in the Circle, invite you and be able to call. No phone number is needed.', f: 'The last step: let us choose your nick. Friends will find you by it in the Circle, invite you and be able to call. No phone number is needed.' },
      field: 'your nick', label: 'Nick', free: '✓ free', busy: 'taken', bad: 'latin, from 3 signs', chk: 'checking…', hint: 'Latin letters and digits, at least 3. Your real name is not needed.', take: 'Take @{0}', take0: 'Take a nick', saving: 'Saving…', later: 'Later',
      ready: 'Done', took: { m: 'MashaAllah, the nick is yours! Send it to a friend and he will find you in the Circle at once.', f: 'MashaAllah, the nick is yours! Send it to a friend and she will find you in the Circle at once.' }, share: { m: 'Send to a friend', f: 'Send to a friend' }, copied: 'Copied, paste it into a message', start: 'Start',
    },
  };
  var L = 'ru', me = '', near = '', at = 0, box = null, back = null, sheet = null, mute = ls('lm.meet.mute') === '1', snd = null, over = false, opts = {};
  var said = '', how = 'no', need = false, ideas = [], mine = ''; // said: the phrase of this step; need: the server says there is no nick yet
  var T = function () { return S[L]; };
  function h(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
  function btn(cls, txt, f) { var b = h('button', cls, txt); b.type = 'button'; b.onclick = f; return b; }
  function face(k, big) { var a = h('span', 'lmm-av' + (big ? ' big' : '')), i = h('img'); i.src = k === 'm' ? '/ai-yusuf.svg' : '/ai-maryam.svg'; i.alt = ''; a.appendChild(i); return a; }

  // ── counting: the same anonymous counter as the sections of the app (src/usage.ts, supabase/usage.sql) ──
  function count(act) {
    if (FORCE) return; // a check, not a new person
    if (opts.track) { opts.track(act); return; }
    try {
      var v = ls('lm.vid') || '';
      if (!/^[a-z0-9]{8,40}$/.test(v)) { v = (Math.random().toString(36).slice(2) + Date.now().toString(36)).replace(/[^a-z0-9]/g, '').slice(0, 24); ls('lm.vid', v); }
      var key = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';
      fetch('https://pbpllsoiesquknuibyyj.supabase.co/rest/v1/rpc/lm_use', { method: 'POST', keepalive: true, headers: { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
        body: JSON.stringify({ p_vid: v, p_items: [{ d: new Date().toISOString().slice(0, 10), s: 'meet', a: act, n: 1 }], p_bid: Math.random().toString(36).slice(2, 12) + Date.now().toString(36) }) }).catch(function () { /* */ });
    } catch (e) { /* */ }
  }

  // ── the voice ──
  function hush() { want = ''; if (snd) { try { snd.pause(); } catch (e) { /* */ } } wave(false); }
  function wave(on) { if (box) box.classList.toggle('talk', on); }
  // The sound is fetched ahead and played from memory: iPhones refuse a file from a server that does not answer in ranges.
  var clips = {}, want = '';
  function clip(k) { return clips[k] || (clips[k] = fetch('/api/transcribe?clip=' + k).then(function (r) { if (!r.ok || !/^audio/.test(r.headers.get('content-type') || '')) throw 0; return r.blob(); }).then(function (b) { return URL.createObjectURL(b); }).catch(function () { delete clips[k]; return ''; })); }
  var QUIET = 'data:audio/wav;base64,UklGRiYAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQIAAAAAAA==';
  function play(src, on) { snd.src = src; var p = snd.play(); if (p && p.catch) p.catch(function () { if (on) wave(false); }); if (on) wave(true); }
  /** Called inside a tap: a moment of silence right away keeps the right to sound, the phrase follows when it has arrived. */
  function say(what) {
    hush(); want = ''; said = what;
    if (mute) return;
    try {
      if (!snd) { snd = new Audio(); snd.onended = snd.onerror = function () { if (snd.src.indexOf('blob:') === 0) wave(false); }; }
      var k = want = what + '-' + me + '-' + L;
      play(QUIET);
      clip(k).then(function (u) { if (u && want === k && box && !mute) play(u, true); });
    } catch (e) { /* the text is on the screen */ }
  }

  function css() {
    if (document.getElementById('lmm-css')) return;
    var st = h('style'); st.id = 'lmm-css';
    st.textContent = '.lmm{position:fixed;inset:0;z-index:2147483003;display:flex;align-items:flex-end;justify-content:center;font:16px/1.5 Manrope,system-ui,-apple-system,sans-serif;color:#16241c}'
      + '.lmm *{box-sizing:border-box}.lmm-bk{position:absolute;inset:0;background:rgba(5,18,11,.62);animation:lmm-f .3s}'
      + '.lmm-sh{position:relative;width:100%;max-width:480px;max-height:92dvh;overflow-y:auto;background:#fffaf0;border-radius:28px 28px 0 0;padding:22px 20px calc(20px + env(safe-area-inset-bottom,0px));animation:lmm-u .35s ease-out;outline:0}'
      + '.lmm.one .lmm-sh{overflow:visible;padding-top:0}'
      + '@keyframes lmm-f{from{opacity:0}}@keyframes lmm-u{from{transform:translateY(40px);opacity:.3}}'
      + '.lmm-av{display:block;flex:none;width:72px;height:72px;border-radius:50%;padding:4px;background:conic-gradient(from 210deg,#8a6420,#f6e2a6,#b8862c,#fff3c8,#9a7224,#f1d896,#8a6420)}.lmm-av.big{width:108px;height:108px}.lmm-av img{display:block;width:100%;height:100%;border-radius:50%}'
      + '.lmm-two{display:flex;justify-content:center;gap:26px;margin-top:-54px}.lmm-two div{text-align:center;font-weight:700;color:#0f5132}.lmm-two .lmm-av{margin-bottom:4px;box-shadow:0 8px 20px rgba(20,38,28,.25)}'
      + '.lmm h2{margin:12px 0 6px;text-align:center;font:800 24px/1.25 Manrope,system-ui,sans-serif;color:#0f5132}.lmm-p{margin:0 0 16px;text-align:center}'
      + '.lmm-r{display:flex;gap:10px}.lmm-r button{flex:1}'
      + '.lmm button{font:inherit;cursor:pointer}.lmm button:focus-visible{outline:3px solid #d9ad55;outline-offset:2px}'
      + '.lmm-go{display:block;width:100%;min-height:56px;padding:10px 16px;border:0;border-radius:18px;background:#0f5132;color:#fff;font-weight:800!important}.lmm-go.gold{background:#d9ad55;color:#1d1705}.lmm-go.line{background:#fff;color:#0f5132;border:1.5px solid #cfd9cf;margin-top:10px}'
      + '.lmm-no{display:block;width:100%;min-height:48px;margin-top:6px;border:0;background:none;color:#5b6a61;font-weight:700!important}'
      + '.lmm-in{display:block;width:100%;min-height:44px;margin:0 0 4px;border:0;background:none;color:#5b6a61}.lmm-in b{color:#0f5132;text-decoration:underline;text-underline-offset:3px}'
      + '.lmm-lg{margin:4px 0 0;text-align:center;font-size:12.5px;color:#6b7a70}.lmm-lg a{color:inherit}'
      + '.lmm-hd{display:flex;align-items:center;gap:14px;margin-bottom:16px}.lmm-hd b{display:block;font-size:19px;color:#0f5132}.lmm-hd small{font-size:14px;color:#5b6a61}.lmm-hd .t{flex:1;min-width:0}'
      + '.lmm-mu{min-height:44px;padding:0 14px;border-radius:22px;border:1.5px solid #d9ad55;background:#fff4dc;color:#6d4f12;font-weight:700!important;font-size:14px!important}'
      + '.lmm-wv{display:flex;align-items:center;gap:3px;height:24px}.lmm-wv i{width:3px;height:6px;border-radius:2px;background:#d9ad55}.lmm.talk .lmm-wv i{animation:lmm-w .7s ease-in-out infinite alternate}@keyframes lmm-w{to{height:22px}}'
      + '.lmm-it{margin:0 0 14px;padding:14px 16px;border:1px solid #e6dcc4;border-radius:6px 18px 18px 18px;background:#fff}'
      + '.lmm-op{display:block;width:100%;min-height:52px;margin-top:9px;padding:10px 16px;border:1.5px solid #dccfae;border-radius:16px;background:#fff;color:#16241c;text-align:left;font-weight:700!important}.lmm-op:active,.lmm-op.on{background:#e6f1ea;border-color:#0f5132}'
      + '.lmm-ok{margin:0 0 14px;padding:12px 16px;border-radius:16px;background:#e6f1ea;list-style:none}.lmm-ok li{padding:3px 0}.lmm-ok li:before{content:"✓ ";font-weight:800;color:#0f5132}.lmm-ok b{color:#0f5132}'
      + '.lmm-nk{display:flex;align-items:center;gap:3px;height:58px;padding:0 16px;border:2px solid #0f5132;border-radius:16px;background:#fff;font-weight:700}.lmm-nk i{font-style:normal;font-size:19px;color:#6b7a70}.lmm-nk input{flex:1;min-width:0;height:100%;padding:0;border:0;outline:0;background:none;color:#16241c;font:700 19px/1.2 Manrope,system-ui,sans-serif}.lmm-nk input::placeholder{color:#7b8a80;opacity:1}.lmm-nk:focus-within{box-shadow:0 0 0 3px rgba(217,173,85,.55)}.lmm-nk em{flex:none;font-style:normal;font-size:14px;color:#5b6a61}.lmm-nk em.ok{color:#0f5132}.lmm-nk em.no{color:#a3341f}'
      + '.lmm-ch{display:flex;flex-wrap:wrap;gap:8px;margin:10px 0 14px}.lmm-ch button{min-height:44px;padding:0 13px;border:1.5px solid #dccfae;border-radius:22px;background:#fff;color:#16241c;font-weight:700!important;font-size:15px!important}.lmm-ch button.on{background:#e6f1ea;border-color:#0f5132;color:#0f5132}'
      + '.lmm-nt{margin:10px 2px 14px;font-size:13.5px;color:#5b6a61}.lmm-er{margin:0 2px 12px;font-size:14.5px;color:#a3341f}.lmm-go:disabled{opacity:.55;cursor:default}.lmm-big{margin:0 0 14px;padding:18px;border-radius:18px;background:#e6f1ea;color:#0f5132;text-align:center;font-size:26px;font-weight:800;overflow-wrap:anywhere}'
      + '@media (max-height:620px){.lmm.lmm-s5 .lmm-sh{padding-top:14px;padding-bottom:calc(8px + env(safe-area-inset-bottom,0px))}.lmm.lmm-s5 .lmm-hd{margin-bottom:10px}.lmm.lmm-s5 .lmm-av{width:52px;height:52px;padding:3px}.lmm.lmm-s5 .lmm-it{margin-bottom:10px;padding:10px 13px;font-size:15px;line-height:1.4}.lmm.lmm-s5 .lmm-nk{height:50px}.lmm.lmm-s5 .lmm-nt,.lmm.lmm-s5 .lmm-ch{margin-top:8px;margin-bottom:10px}.lmm.lmm-s5 .lmm-go{min-height:50px}.lmm.lmm-s5 .lmm-no{margin-top:2px}}'
      + '@media (min-width:700px){.lmm{align-items:center}.lmm-sh{border-radius:28px}}'
      + '@media (prefers-reduced-motion:reduce){.lmm-bk,.lmm-sh,.lmm.talk .lmm-wv i{animation:none}.lmm.talk .lmm-wv i{height:14px}}';
    document.head.appendChild(st);
  }

  function head(sub) {
    var d = h('div', 'lmm-hd'), t = h('div', 't');
    d.appendChild(face(me)); t.appendChild(h('b', '', T()[me]));
    if (sub) t.appendChild(h('small', '', sub));
    var w = h('span', 'lmm-wv'); w.setAttribute('aria-hidden', 'true');
    for (var i = 0; i < 14; i++) { var b = h('i'); b.style.animationDelay = -(i * 137 % 700) + 'ms'; w.appendChild(b); }
    if (!sub) t.appendChild(w);
    d.appendChild(t);
    d.appendChild(btn('lmm-mu', mute ? T().loud : T().mute, function () { mute = !mute; ls('lm.meet.mute', mute ? '1' : null); this.textContent = mute ? T().loud : T().mute; if (mute) hush(); else say(said); }));
    return d;
  }
  function draw(step, extra) {
    at = step;
    sheet.innerHTML = ''; box.classList.toggle('one', step === 1); box.classList.toggle('lmm-s5', step === 5);
    if (step === 1) {
      var two = h('div', 'lmm-two');
      ['m', 'f'].forEach(function (k) { var d = h('div'); d.appendChild(face(k, true)); d.appendChild(document.createTextNode(T()[k])); two.appendChild(d); });
      sheet.appendChild(two); sheet.appendChild(h('h2', '', T().h)); sheet.appendChild(h('p', 'lmm-p', T().p));
      var r = h('div', 'lmm-r');
      [['m', 'bro'], ['f', 'sis']].forEach(function (o) { r.appendChild(btn('lmm-go', T()[o[1]], function () { me = o[0]; count(o[1]); ls('lm.gai.me', me); if (opts.onMe) opts.onMe(me); say('hi'); draw(2); if (!mute) clip('near-' + me + '-' + L); })); });
      sheet.appendChild(r); sheet.appendChild(btn('lmm-no', T().skip, skip));
      var have = btn('lmm-in', T().have, login); have.appendChild(h('b', '', T().login)); sheet.appendChild(have);
      var p = h('p', 'lmm-lg'), g = T().legal;
      p.appendChild(document.createTextNode(g[0]));
      [['/terms', g[1]], ['/privacy', g[3]]].forEach(function (x, i) { if (i) p.appendChild(document.createTextNode(g[2])); var a = h('a', '', x[1]); a.href = x[0]; a.target = '_blank'; a.rel = 'noopener'; p.appendChild(a); });
      sheet.appendChild(p);
    } else if (step === 2) {
      sheet.appendChild(head()); sheet.appendChild(h('p', 'lmm-it', T().hi[me]));
      sheet.appendChild(btn('lmm-go', T().go + T()[me], function () { say('near'); draw(3); if (APP && !mute) clip('done-' + me + '-' + L); }));
      sheet.appendChild(btn('lmm-no', me === 'f' ? T().skipF : T().skip, skip));
    } else if (step === 3) {
      sheet.appendChild(head(T().step.replace('{0}', 1))); sheet.appendChild(h('p', 'lmm-it', T().q));
      Object.keys(T().near).forEach(function (k) {
        var v = T().near[k];
        sheet.appendChild(btn('lmm-op', typeof v === 'string' ? v : v[me === 'f' ? 1 : 0], function () {
          near = k; count('near_' + k); this.classList.add('on');
          if (APP) { say('done'); ready(); return; }
          hush(); ls('lm.meet.new', JSON.stringify({ me: me, near: near, at: Date.now() })); seen(); over = true;
          location.href = (L === 'en' ? '/app/?lang=en' : '/app/') + (FORCE ? (L === 'en' ? '&' : '?') + 'meet=1' : '');
        }));
      });
      sheet.appendChild(btn('lmm-no', me === 'f' ? T().skipF : T().skip, skip));
    } else if (step === 5) { nickStep(); } else if (step === 6) { tookStep(); } else {
      sheet.appendChild(head(T().step.replace('{0}', 2)));
      if (!extra) { sheet.appendChild(h('p', 'lmm-it', T().wait)); }
      else {
        var u = h('ul', 'lmm-ok');
        extra.forEach(function (x) { var li = h('li', '', x[0]); if (x[1]) { li.appendChild(document.createTextNode(': ')); li.appendChild(h('b', '', x[1])); } u.appendChild(li); });
        sheet.appendChild(u); sheet.appendChild(h('p', 'lmm-it', T().done));
        [['google', 'lmm-go gold'], ['mail', 'lmm-go line'], ['no', 'lmm-no']].forEach(function (o) {
          sheet.appendChild(btn(o[1], T()[o[0]], function () {
            count(o[0] === 'no' ? 'noacct' : o[0]); how = o[0];
            if (need && (how === 'no' || opts.demo)) toNick(); else finish();
          }));
        });
      }
    }
    sheet.scrollTop = 0; sheet.focus({ preventScroll: true });
  }
  function finish() { close(); if (opts.onEnd) opts.onEnd(how, near); }
  /** Step 5. The nick is never obligatory: «Позже», Escape, or no answer from the server, and the person goes on. */
  function toNick() { count('nick_seen'); if (opts.nick.seen) opts.nick.seen(); say(how === 'no' ? 'nonick' : 'nick'); draw(5); if (!mute) clip('took-' + me + '-' + L); }
  function later() { count('nick_later'); if (opts.nick.later) opts.nick.later(); finish(); }
  function nickStep() {
    var N = opts.nick, st = '', tm = 0, no = 0, v = how === 'no' ? '' : ideas[0] || '';
    sheet.appendChild(head(T().step.replace('{0}', 3)));
    sheet.appendChild(h('p', 'lmm-it', (how === 'no' ? T().noacc : T().acc)[me] + T().nick[me]));
    var row = h('label', 'lmm-nk'), dog = h('i', '', '@'), inp = h('input'), em = h('em'); dog.setAttribute('aria-hidden', 'true'); em.setAttribute('role', 'status');
    inp.maxLength = 21; inp.setAttribute('autocapitalize', 'none'); inp.setAttribute('autocorrect', 'off'); inp.setAttribute('autocomplete', 'off'); inp.spellcheck = false; inp.placeholder = T().field; inp.setAttribute('aria-label', T().label); inp.value = v;
    row.appendChild(dog); row.appendChild(inp); row.appendChild(em); sheet.appendChild(row);
    var chips = h('div', 'lmm-ch'), err = h('p', 'lmm-er'); err.setAttribute('role', 'alert'); err.hidden = true;
    if (v) { ideas.forEach(function (x) { chips.appendChild(btn('', '@' + x, function () { inp.value = x; look(); })); }); sheet.appendChild(chips); } else sheet.appendChild(h('p', 'lmm-nt', T().hint));
    sheet.appendChild(err);
    var go = btn('lmm-go gold', '', take); sheet.appendChild(go); sheet.appendChild(btn('lmm-no', T().later, later));
    function name() { return inp.value.trim().replace(/^@/, '').toLowerCase(); }
    function show(x) {
      st = x; var n = name();
      em.className = x === 'ok' ? 'ok' : x === 'taken' || x === 'bad' ? 'no' : ''; em.textContent = { ok: T().free, taken: T().busy, bad: T().bad, wait: T().chk }[x] || '';
      go.disabled = !n || x === 'bad' || x === 'taken' || x === 'wait'; go.textContent = n && x !== 'bad' ? T().take.replace('{0}', n) : T().take0;
      [].forEach.call(chips.children, function (b) { var on = b.textContent === '@' + n; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
    }
    function look() {
      var n = name(), my = ++no; clearTimeout(tm); err.hidden = true;
      if (!n) { show(''); return; }
      if (!N.ok(n)) { show('bad'); return; }
      if (ideas.indexOf(n) >= 0) { show('ok'); return; }
      show('wait');
      // No answer: the button works, and the server decides when the nick is taken.
      tm = setTimeout(function () { N.free(n).then(function (x) { if (my === no) show(x); }); }, 400);
    }
    function take() {
      var n = name(), my = box; if (!n || go.disabled) return;
      hush(); err.hidden = true; go.disabled = inp.disabled = true; go.textContent = T().saving;
      // The sheet of consent (first thing on the server) belongs to the app and lies under this one: this one steps aside.
      box.style.visibility = 'hidden';
      N.consent().then(function (yes) { if (box === my) box.style.visibility = ''; return yes ? N.take(n) : N.noConsent; }).then(function (x) {
        if (box !== my) return;
        if (x === 'ok') { mine = n; count('nick_took'); say('took'); draw(6); return; }
        inp.disabled = false; show(st); err.textContent = x; err.hidden = false;
      });
    }
    inp.oninput = look; inp.onkeydown = function (e) { if (e.key === 'Enter') { e.preventDefault(); take(); } };
    look();
  }
  function tookStep() {
    sheet.appendChild(head(T().ready)); sheet.appendChild(h('p', 'lmm-it', T().took[me])); sheet.appendChild(h('div', 'lmm-big', '@' + mine));
    sheet.appendChild(btn('lmm-go gold', T().share[me], function () { var b = this; hush(); count('nick_share'); opts.nick.share(mine).then(function (copied) { if (copied) b.textContent = T().copied; }); }));
    sheet.appendChild(btn('lmm-go line', T().start, finish));
  }
  /** The app does the work, then the last step shows what is ready. */
  function ready() {
    draw(4);
    if (opts.nick) { opts.nick.need().then(function (x) { need = x; }); if (opts.demo) opts.nick.ideas(me).then(function (l) { ideas = l; }); if (!mute) clip('nonick-' + me + '-' + L); }
    Promise.resolve(opts.onNear ? opts.onNear(near, me) : []).then(function (list) { if (box && at === 4) draw(4, list || []); }, function () { if (box) draw(4, []); });
  }
  function seen() { if (!FORCE) ls('lm.meet.seen', '1'); try { sessionStorage.setItem('lm.gai.sawA', '1'); } catch (e) { /* */ } }
  function skip() { count('skip' + at); close(); if (opts.onSkip) opts.onSkip(); }
  /** «Уже есть аккаунт? Войти»: an old link opened in another browser. The app and the landing have their own sign-in. */
  function login() { count('login'); close(); if (opts.onLogin) { opts.onLogin(); return; } var a = document.querySelector('.js-login'); if (a) a.click(); else location.href = '/app/?go=login'; }
  function keys(e) {
    if (!box || box.style.visibility) return;
    if (e.key === 'Escape') { e.stopPropagation(); if (at < 4) skip(); else if (at === 5) later(); else { if (at === 4) how = 'no'; finish(); } return; }
    if (e.key !== 'Tab') return;
    var f = sheet.querySelectorAll('button:not(:disabled),input,a[href]'), a = f[0], z = f[f.length - 1];
    if (!f.length) return;
    if (e.shiftKey && (document.activeElement === a || document.activeElement === sheet)) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
  }
  function end() { over = true; try { window.dispatchEvent(new Event('lm:meet-end')); } catch (e) { /* */ } }
  function close() { hush(); if (box) { box.remove(); box = null; } document.removeEventListener('keydown', keys, true); document.body.style.overflow = ''; if (back && back.focus) try { back.focus({ preventScroll: true }); } catch (e) { /* */ } end(); }

  function open(o) {
    if (box || over) return false;
    frame(o);
    seen();
    var from = null; try { from = JSON.parse(ls('lm.meet.new') || 'null'); } catch (e) { /* */ }
    if (APP && from && from.me && from.near) { me = from.me; near = from.near; ls('lm.meet.new', null); if (opts.onMe) opts.onMe(me); ready(); } else { count('seen'); draw(1); if (!mute) { clip('hi-m-' + L); clip('hi-f-' + L); } }
    return true;
  }
  /** Step 5 alone: the account was made on another page (Google) or in the sheet of the app (email). */
  function nick(o, who, what) {
    if (box) return false;
    frame(o); me = who; near = what.near; how = what.how; ideas = what.ideas; toNick();
    return true;
  }
  function frame(o) {
    opts = o || {};
    L = opts.lang || ((document.documentElement.lang || 'ru').slice(0, 2) === 'en' ? 'en' : 'ru');
    css(); back = document.activeElement;
    box = h('div', 'lmm'); box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', T().dlg);
    box.appendChild(h('div', 'lmm-bk')); sheet = h('div', 'lmm-sh'); sheet.tabIndex = -1; box.appendChild(sheet);
    document.body.appendChild(box); document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', keys, true);
  }

  var pend = isNew() || (APP && !!ls('lm.meet.new'));
  window.__lmMeet = {
    /** /ga.js keeps its bar back while this is true. */
    wait: function () { return pend && !over; },
    force: FORCE,
    open: open,
    nick: nick,
    /** The app says: not a new person after all. */
    none: function () { if (!box) end(); },
  };
  if (!pend) return;
  if (APP) { setTimeout(function late() { if (document.querySelector('.km')) { setTimeout(late, 2000); return; } if (!box) end(); }, 20000); return; } // the app never opened it: do not hold the bar for ever
  setTimeout(function go() {
    if (document.getElementById('lm-inst')) { setTimeout(go, 1500); return; } // the steps of installing first (public/install.js)
    if (/[?&]install=1(&|$)/.test(location.search)) { end(); return; } // on the way out of Instagram to install
    // somebody already typing, in the chat of the assistant or at the sign-up form is not interrupted
    var a = document.activeElement;
    if (document.querySelector('.lmg-sheet') || (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName))) { end(); return; }
    open();
  }, 3000);
})();
