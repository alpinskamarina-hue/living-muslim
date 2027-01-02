// The assistant on the public pages (main landing and /investors). Include with
// <script src="/guest-ai.js" data-page="landing|investors" defer></script>
// First it asks: brother or sister → Юсуф or Марьям answers. Questions go to /api/ask in guest mode.
// The conversation stays in this tab (sessionStorage); the server keeps no talk, only counts topics (api/_asst.js).
(function () {
  if (window.__lmGuestAi || window.__lmOwnAi) return;
  window.__lmGuestAi = true;
  var script = document.currentScript;
  var PAGE = (script && script.dataset.page) || 'landing';
  var INV = PAGE === 'investors';
  // A service's own page (/prayer, /qibla, /halal…): the assistant helps with that service first (05.12).
  var SVC = PAGE === 'service' ? String((script && script.dataset.name) || '') : '';
  var SVCK = PAGE === 'service' ? String((script && script.dataset.svc) || '') : '';
  // Signed in to Living Muslim (05.12): on the main landing the round button opens their own assistant in the app,
  // the same Марьям or Юсуф with their chat and data, instead of the general one. /investors keeps the project consultant.
  var OWN = PAGE === 'landing' && (function () { try { var a = JSON.parse(localStorage.getItem('lm.auth') || 'null'); return !!(a && a.access_token && a.user && a.user.email); } catch (e) { return false; } })();
  var LIMIT = 15;
  var WA = 'https://wa.me/359885282094';

  function lang() { return /^\/en(\/|$)/.test(location.pathname) || (document.documentElement.lang || 'ru').slice(0, 2) === 'en' ? 'en' : 'ru'; }
  function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { return null; } }
  function ss(k, v) { try { if (v === undefined) return sessionStorage.getItem(k); sessionStorage.setItem(k, v); } catch (e) { return null; } }

  var S = {
    ru: {
      fab: 'Спросить помощника', tipT: INV ? 'Есть вопрос о проекте?' : 'Есть вопрос о приложении?',
      tip: INV ? 'Спроси меня: как устроено участие, что уже сделано, куда пойдут средства.' : 'Спроси меня: что внутри, бесплатно ли, как установить на телефон.',
      helper: 'Помощник Living Muslim', sub: 'Ответы ИИ, не фетва',
      subM: INV ? 'Помощник по проекту · ответы ИИ' : 'Помощник Living Muslim · ответы ИИ',
      subF: INV ? 'Помощница по проекту · ответы ИИ' : 'Помощница Living Muslim · ответы ИИ',
      hello: INV ? 'Ас-саляму алейкум! Я расскажу о проекте Living Muslim, о команде и о том, как стать партнёром.\n\nЧтобы я правильно к тебе обращался, скажи: ты брат или сестра?'
        : 'Ас-саляму алейкум! Я расскажу всё о приложении Living Muslim и помогу начать.\n\nЧтобы я правильно к тебе обращался, скажи: ты брат или сестра?',
      bro: 'Я брат', sis: 'Я сестра', who: 'Для братьев отвечает Юсуф, для сестёр Марьям',
      hiM: INV ? 'Рад знакомству, брат! Я Юсуф. Расскажу о приложении, команде и о том, как стать партнёром. Спрашивай.' : 'Рад знакомству, брат! Я Юсуф. Спрашивай о чём угодно в приложении.',
      hiF: INV ? 'Рада знакомству, сестра! 🌿 Я Марьям. Расскажу о приложении, команде и о том, как стать партнёром. Спрашивай.' : 'Рада знакомству, сестра! 🌿 Я Марьям. Спрашивай о чём угодно в приложении.',
      chips: INV ? ['Как устроена мудараба?', 'Минимальная сумма?', 'Что уже сделано?', 'Куда пойдут средства?', 'Связаться с командой']
        : ['Что умеет приложение?', 'Это бесплатно?', 'Как установить на телефон?', 'Чем оно поможет мне?'],
      chipF: 'Что есть для сестёр?',
      ph: 'Напиши вопрос…', ph0: 'Или сразу напиши вопрос…', send: 'Отправить', close: 'Закрыть', clear: 'Начать заново',
      start: 'Начать бесплатно', install: 'Как установить', lead: 'Оставить заявку', wa: 'Написать в WhatsApp',
      limit: 'На сегодня вопросы закончились. Напиши команде в WhatsApp или приходи завтра.',
      err: 'Не получилось ответить. Попробуй ещё раз через минуту.', net: 'Нет связи. Проверь интернет.',
      refused: 'На это я не могу ответить. Спроси, пожалуйста, по-другому.',
      aHello: INV ? 'Ас-саляму алейкум! 👋 Я отвечу на любой вопрос о проекте: как устроено участие, что уже сделано, куда пойдут средства.' : 'Ас-саляму алейкум! 👋 Я отвечу на любой вопрос о приложении: что внутри, бесплатно ли, как поставить на телефон.',
      aWho: 'Ты брат или сестра?',
      aBackM: 'С возвращением, брат! Есть вопрос? Спрашивай, я рядом.', aBackF: 'С возвращением, сестра! 🌿 Есть вопрос? Спрашивай, я рядом.',
      cText: INV ? 'Как устроена мудараба и что получает партнёр? Объясню за минуту, без сложных слов.' : 'Не знаешь, что выбрать? Сейчас, на старте, всё открыто бесплатно. Расскажу, что входит.',
      cBtn: INV ? [['Объясни', 'Как устроена мудараба?'], ['Минимальная сумма?', 'Минимальная сумма?']] : [['Расскажи', 'Это бесплатно? Что входит?'], ['Что умеет приложение?', 'Что умеет приложение?']],
      now: 'сейчас', open1: 'Открыть',
      sHello: 'Ас-саляму алейкум! 👋 Я помогу разобраться с «' + SVC + '» и отвечу на любой вопрос о Living Muslim.',
      sHi: 'Спрашивай про «' + SVC + '» или про всё приложение.',
      sChips: ['Как этим пользоваться?', 'Что ещё есть в Living Muslim?', 'Это бесплатно?'],
    },
    en: {
      fab: 'Ask the assistant', tipT: INV ? 'A question about the project?' : 'A question about the app?',
      tip: INV ? 'Ask me how partnership works, what is built already and where the funds go.' : 'Ask me what is inside, whether it is free, how to install it on your phone.',
      helper: 'Living Muslim assistant', sub: 'AI answers, not a fatwa',
      subM: INV ? 'Project assistant · AI answers' : 'Living Muslim assistant · AI answers',
      subF: INV ? 'Project assistant · AI answers' : 'Living Muslim assistant · AI answers',
      hello: INV ? 'Assalamu alaikum! I can tell you about the Living Muslim project, the team and how to become a partner.\n\nSo I address you properly: are you a brother or a sister?'
        : 'Assalamu alaikum! I can tell you everything about the Living Muslim app and help you start.\n\nSo I address you properly: are you a brother or a sister?',
      bro: 'Brother', sis: 'Sister', who: 'Yusuf answers brothers, Maryam answers sisters',
      hiM: INV ? 'Nice to meet you, brother! I am Yusuf. Ask me about the app, the team and becoming a partner.' : 'Nice to meet you, brother! I am Yusuf. Ask me anything about the app.',
      hiF: INV ? 'Nice to meet you, sister! 🌿 I am Maryam. Ask me about the app, the team and becoming a partner.' : 'Nice to meet you, sister! 🌿 I am Maryam. Ask me anything about the app.',
      chips: INV ? ['How does the mudaraba work?', 'Minimum amount?', 'What is built already?', 'Where do the funds go?', 'Contact the team']
        : ['What can the app do?', 'Is it free?', 'How do I install it?', 'How will it help me?'],
      chipF: 'What is there for sisters?',
      ph: 'Type a question…', ph0: 'Or just type a question…', send: 'Send', close: 'Close', clear: 'Start over',
      start: 'Start for free', install: 'How to install', lead: 'Send a request', wa: 'Write on WhatsApp',
      limit: 'That is all the questions for today. Write to the team on WhatsApp or come back tomorrow.',
      err: 'Could not answer. Please try again in a minute.', net: 'No connection. Check your internet.',
      refused: 'I cannot answer that. Please ask in another way.',
      aHello: INV ? 'Assalamu alaikum! 👋 I can answer any question about the project: how partnership works, what is built already, where the funds go.' : 'Assalamu alaikum! 👋 I can answer any question about the app: what is inside, whether it is free, how to put it on your phone.',
      aWho: 'Are you a brother or a sister?',
      aBackM: 'Welcome back, brother! Any question? Just ask.', aBackF: 'Welcome back, sister! 🌿 Any question? Just ask.',
      cText: INV ? 'How does the mudarabah work and what does a partner get? I can explain in a minute, in plain words.' : 'Not sure what to choose? Right now, at the start, everything is free. I can tell you what is included.',
      cBtn: INV ? [['Explain', 'How does the mudaraba work?'], ['Minimum amount?', 'Minimum amount?']] : [['Tell me', 'Is it free? What is included?'], ['What can the app do?', 'What can the app do?']],
      now: 'now', open1: 'Open',
      sHello: 'Assalamu alaikum! 👋 I can help you with «' + SVC + '» and answer any question about Living Muslim.',
      sHi: 'Ask about «' + SVC + '» or about the whole app.',
      sChips: ['How do I use this?', 'What else is in Living Muslim?', 'Is it free?'],
    },
  };
  function t(k) {
    if (SVC) { if (k === 'aHello' || k === 'tip') return S[lang()].sHello; if (k === 'chips') return S[lang()].sChips; }
    var v = S[lang()][k];
    if (SVC && (k === 'hiM' || k === 'hiF')) v = v.replace(/Спрашивай о чём угодно в приложении\.|Ask me anything about the app\./, S[lang()].sHi);
    return v;
  }

  var css = '.lmg-fab{position:fixed;right:16px;bottom:calc(18px + env(safe-area-inset-bottom,0px));z-index:2147483000;width:60px;height:60px;border-radius:50%;border:0;padding:3px;cursor:pointer;background:conic-gradient(from 210deg,#8a6420,#f6e2a6,#b8862c,#fff3c8,#9a7224,#f1d896,#8a6420);box-shadow:0 6px 18px rgba(0,0,0,.3);transition:transform .2s}'
    + '.lmg-fab:hover{transform:scale(1.05)}.lmg-fab img,.lmg-av img{width:100%;height:100%;border-radius:50%;display:block}'
    + '.lmg-fab:after{content:"";position:absolute;inset:-6px;border-radius:50%;border:2px solid rgba(217,173,85,.6);animation:lmg-p 2.4s ease-out infinite}@keyframes lmg-p{from{transform:scale(.9);opacity:1}to{transform:scale(1.25);opacity:0}}'
    + '.lmg-dot{position:absolute;top:-3px;right:-3px;min-width:20px;height:20px;border-radius:10px;background:#e0413a;color:#fff;font:800 12px/20px Manrope,system-ui,sans-serif;text-align:center;border:2px solid #fff;box-sizing:content-box}'
    + '.lmg-nudge{position:fixed;right:16px;bottom:calc(92px + env(safe-area-inset-bottom,0px));z-index:2147483000;width:min(300px,calc(100vw - 32px));box-sizing:border-box;background:#fffaf0;color:#1d2a22;border:1.5px solid #d9ad55;border-radius:18px 18px 4px 18px;padding:11px 14px 12px;font:14px/1.42 Manrope,system-ui,sans-serif;box-shadow:0 10px 26px rgba(0,0,0,.3);animation:lmg-in .35s ease}'
    + '.lmg-nudge .who{display:flex;align-items:center;gap:8px;margin:0 22px 6px 0}.lmg-nudge .who .lmg-av{width:28px;height:28px;padding:2px}.lmg-nudge .who b{color:#0f5132;font-size:14px}.lmg-nudge .who small{margin-left:auto;color:#8a958e;font-size:11.5px}'
    + '.lmg-nudge>button.x{position:absolute;top:4px;right:6px;border:0;background:none;color:#8a958e;font-size:15px;cursor:pointer;padding:4px}'
    + '.lmg-nudge .bt{display:flex;gap:6px;margin-top:9px}.lmg-nudge .bt button{flex:1;padding:9px 6px;border-radius:12px;font:800 13.5px Manrope,system-ui,sans-serif;border:1.5px solid #d9ad55;background:#fff4dc;color:#7a5a17;cursor:pointer}.lmg-nudge .bt button+button{background:#fff;border-color:#cfdccf;color:#1f6b45;font-weight:700}'
    + '.lmg-nudge .lmg-typing{display:inline-block;background:#f1ead8;border-radius:12px;padding:6px 8px}'
    + '@keyframes lmg-in{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}'
    + '.lmg-shade{position:fixed;inset:0;z-index:2147483001;background:rgba(5,25,15,.5)}'
    + '.lmg-sheet{position:fixed;z-index:2147483002;left:0;right:0;bottom:0;height:min(86vh,680px);height:min(86dvh,680px);background:#fbf8f0;color:#1d2a22;border-radius:22px 22px 0 0;display:flex;flex-direction:column;font:15px/1.45 Manrope,system-ui,sans-serif;box-shadow:0 -10px 30px rgba(0,0,0,.25);animation:lmg-up .25s ease}'
    + '@keyframes lmg-up{from{transform:translateY(30px);opacity:.4}to{transform:none;opacity:1}}'
    + '@media (min-width:700px){.lmg-sheet{left:auto;right:20px;bottom:20px;width:400px;height:min(640px,calc(100vh - 40px));border-radius:22px}.lmg-shade{background:rgba(5,25,15,.25)}}'
    + '.lmg-hd{display:flex;align-items:center;gap:10px;padding:12px 14px;border-bottom:1px solid #e6e0cf}.lmg-hd b{display:block;font-size:16px}.lmg-hd small{display:block;color:#6b7a70;font-size:12px;line-height:1.3}'
    + '.lmg-av{flex:none;width:42px;height:42px;border-radius:50%;padding:3px;box-sizing:border-box;background:conic-gradient(from 210deg,#8a6420,#f6e2a6,#b8862c,#fff3c8,#9a7224,#f1d896,#8a6420)}.lmg-row .lmg-av{width:28px;height:28px;padding:2px}'
    + '.lmg-x,.lmg-re{margin-left:auto;flex:none;width:34px;height:34px;border-radius:50%;border:0;background:#eee8d8;color:#556;font-size:15px;cursor:pointer}.lmg-re{margin-left:auto;font-size:14px}.lmg-re+.lmg-x{margin-left:6px}'
    + '.lmg-list{flex:1;overflow-y:auto;padding:14px 12px 8px;display:flex;flex-direction:column;gap:10px;overscroll-behavior:contain}'
    + '.lmg-row{display:flex;gap:8px;align-items:flex-end}.lmg-it{background:#fff;border:1px solid #ebe4d2;border-radius:16px 16px 16px 5px;padding:9px 12px;max-width:82%;white-space:pre-wrap;word-wrap:break-word}'
    + '.lmg-it b{font-weight:800;color:#0f5132;background:linear-gradient(transparent 55%,rgba(217,173,85,.45) 55%);padding:0 2px;border-radius:2px;-webkit-box-decoration-break:clone;box-decoration-break:clone}'
    + '.lmg-me{align-self:flex-end;background:#1f6b45;color:#fff;border-radius:16px 16px 5px 16px;padding:9px 12px;max-width:80%;white-space:pre-wrap;word-wrap:break-word}'
    + '.lmg-two{display:flex;gap:8px;margin-left:36px}.lmg-two button{flex:1;padding:12px 0;border-radius:14px;font:800 15px Manrope,system-ui,sans-serif;border:1.5px solid #d9ad55;background:#fff4dc;color:#7a5a17;cursor:pointer}'
    + '.lmg-tiny{font-size:12px;color:#7b867f;text-align:center}'
    + '.lmg-chips{display:flex;flex-wrap:wrap;gap:6px;margin-left:36px}.lmg-chips button{background:#fff;border:1px solid #cfdccf;color:#1f6b45;border-radius:16px;padding:6px 11px;font:700 13px Manrope,system-ui,sans-serif;cursor:pointer;text-align:left}'
    + '.lmg-cta{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px}.lmg-cta button,.lmg-cta a{background:#d9ad55;color:#2a1f05;border:0;border-radius:14px;padding:8px 13px;font:800 13.5px Manrope,system-ui,sans-serif;cursor:pointer;text-decoration:none}'
    + '.lmg-typing span{display:inline-block;width:7px;height:7px;margin:0 2px;border-radius:50%;background:#9fb3a6;animation:lmg-b 1s infinite}.lmg-typing span:nth-child(2){animation-delay:.15s}.lmg-typing span:nth-child(3){animation-delay:.3s}@keyframes lmg-b{50%{opacity:.3;transform:translateY(-3px)}}'
    + '.lmg-err{align-self:center;background:#fdecea;color:#8a2a20;border-radius:12px;padding:8px 12px;font-size:13.5px;text-align:center}'
    + '.lmg-in{display:flex;gap:8px;align-items:flex-end;padding:10px 12px calc(12px + env(safe-area-inset-bottom,0px));border-top:1px solid #e6e0cf}'
    + '.lmg-in textarea{flex:1;resize:none;border:1.5px solid #ddd3b8;border-radius:22px;padding:11px 14px;font:16px/1.35 Manrope,system-ui,sans-serif;background:#fff;color:#1d2a22;max-height:120px;outline:none}.lmg-in textarea:focus{border-color:#1f6b45}'
    + '.lmg-in button{flex:none;width:46px;height:46px;border-radius:50%;border:0;background:#1f6b45;color:#fff;font-size:18px;cursor:pointer}.lmg-in button:disabled{opacity:.5}'
    + '.lmg-note{font-size:11.5px;color:#8a958e;text-align:center;padding:0 12px 6px}';

  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  var me = ls('lm.gai.me') || ''; // 'm' | 'f' | ''
  var msgs = []; try { msgs = JSON.parse(ss('lm.gai.chat') || '[]'); } catch (e) { msgs = []; }
  var busy = false, open = false, err = '';
  var el = {};

  function av() { return me === 'm' ? '/ai-yusuf.svg' : me === 'f' ? '/ai-maryam.svg' : '/ai-helper.svg'; }
  function name() { return me === 'm' ? (lang() === 'en' ? 'Yusuf' : 'Юсуф') : me === 'f' ? (lang() === 'en' ? 'Maryam' : 'Марьям') : t('helper'); }
  function save() { ss('lm.gai.chat', JSON.stringify(msgs.slice(-30))); }
  function h(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
  function avatar() { var a = h('span', 'lmg-av'); var i = h('img'); i.src = av(); i.alt = ''; a.appendChild(i); return a; }

  // ── the round button and the one-time bubble ──
  var fab = h('button', 'lmg-fab'); fab.type = 'button'; fab.setAttribute('aria-label', t('fab'));
  var fi = h('img'); fi.src = av(); fi.alt = ''; fab.appendChild(fi);
  fab.onclick = function () { if (OWN) { location.href = '/app/?go=ai'; return; } nudgeOff(); dotOff(); show(); };
  document.body.appendChild(fab);
  // ── the assistant speaks first (A) and at the right moment (C) ──
  // A: a few seconds after the page opens, once per visit, until the person has used the chat or closed a bubble with ✕.
  // C: when the person reaches the prices (landing) or the round (/investors, or after 40 s), once per visit.
  var nudge = null, dot = null, pending = '';
  function dotOn() { if (!dot) { dot = h('span', 'lmg-dot', '1'); fab.appendChild(dot); } }
  function dotOff() { if (dot) { dot.remove(); dot = null; } }
  function nudgeOff(quiet) {
    if (nudge) { nudge.remove(); nudge = null; }
    if (quiet) { ls('lm.gai.no', '1'); ss('lm.gai.quiet', '1'); dotOff(); }
  }
  function ask(q) { nudgeOff(); dotOff(); if (!me) { pending = q; show(); return; } show(); send(q); }
  function say(text, buttons) {
    if (OWN || window.__lmOwnAi || open || nudge || ss('lm.gai.quiet')) return false;
    nudge = h('div', 'lmg-nudge'); nudge.setAttribute('role', 'dialog');
    var w = h('div', 'who'); w.appendChild(avatar()); w.appendChild(h('b', '', name())); w.appendChild(h('small', '', t('now'))); nudge.appendChild(w);
    var x = h('button', 'x', '✕'); x.type = 'button'; x.setAttribute('aria-label', t('close'));
    x.onclick = function (e) { e.stopPropagation(); nudgeOff(true); };
    nudge.appendChild(x);
    var ty = h('span', 'lmg-typing'); ty.innerHTML = '<span></span><span></span><span></span>'; nudge.appendChild(ty);
    document.body.appendChild(nudge); dotOn();
    var box = nudge;
    setTimeout(function () {
      if (nudge !== box) return;
      ty.remove();
      text.split('\n').forEach(function (line, i) { if (i) box.appendChild(h('br')); var b = /^\*\*.*\*\*$/.test(line); box.appendChild(b ? h('b', '', line.slice(2, -2)) : document.createTextNode(line)); });
      var bt = h('div', 'bt');
      buttons.forEach(function (o) { var b = h('button', '', o[0]); b.type = 'button'; b.onclick = function (e) { e.stopPropagation(); o[1](); }; bt.appendChild(b); });
      box.appendChild(bt);
    }, 1300);
    return true;
  }
  // Somebody writing their email or the code from the letter is not covered by the bubble.
  function atForm() {
    var a = document.activeElement;
    return Boolean(a && a.closest && a.closest('.js-signup')) || Boolean(document.querySelector('.li-sheet:not([hidden])'))
      || [].some.call(document.querySelectorAll('.js-signup [name=email]'), function (e) { return e.value; }); // begun: also while the letter is being sent
  }
  // The place of the bubble (its real box, or where it is going to stand) lies on the sign-up form: on a phone they meet on the first screen.
  function onForm() {
    var b = nudge ? nudge.getBoundingClientRect() : { left: innerWidth - 16 - Math.min(300, innerWidth - 32), right: innerWidth - 16, top: innerHeight - 310, bottom: innerHeight - 92 };
    return [].some.call(document.querySelectorAll('.js-signup'), function (f) {
      var r = f.getBoundingClientRect();
      return r.width > 0 && r.left < b.right && b.left < r.right && r.top < b.bottom && b.top < r.bottom;
    });
  }
  // The form is touched, or it is scrolled under the bubble: the bubble goes, «1» on the button stays.
  function giveWay(e) { if (nudge && (e.type === 'scroll' ? onForm() : e.target.closest && e.target.closest('.js-signup'))) nudgeOff(); }
  document.addEventListener('focusin', giveWay);
  document.addEventListener('pointerdown', giveWay);
  window.addEventListener('scroll', giveWay, { passive: true });
  function sayA() {
    if (window.__lmMeet && window.__lmMeet.wait()) return; // the meeting screen speaks first
    if (ss('lm.gai.sawA') || ls('lm.gai.no') || ls('lm.gai.used') || ss('lm.gai.quiet')) return;
    if (atForm()) { setTimeout(sayA, 20000); return; }
    if (!open && onForm()) { if (!OWN && !window.__lmOwnAi) dotOn(); setTimeout(sayA, 2000); return; }
    var ok = me
      ? say(me === 'f' ? t('aBackF') : t('aBackM'), [[t('chips')[0], function () { ask(t('chips')[0]); }], [t('chips')[1], function () { ask(t('chips')[1]); }]])
      : say(t('aHello') + '\n**' + t('aWho') + '**', [[t('bro'), function () { nudgeOff(); dotOff(); show(); pick('m'); }], [t('sis'), function () { nudgeOff(); dotOff(); show(); pick('f'); }]]);
    if (ok) ss('lm.gai.sawA', '1');
  }
  function sayC() {
    if (ss('lm.gai.sawC')) return;
    if (nudge || atForm()) { setTimeout(sayC, 20000); return; } // A is still on the screen: wait
    if (onForm()) { setTimeout(sayC, 2000); return; }
    var ok = say(t('cText'), t('cBtn').map(function (o) { return [o[0], function () { ask(o[1]); }]; }));
    if (ok) ss('lm.gai.sawC', '1');
  }
  setTimeout(sayA, INV ? 9000 : 6000);
  window.addEventListener('lm:meet-end', function () { me = ls('lm.gai.me') || me; fi.src = av(); }); // «Я брат» / «Я сестра» was said there
  var cAt = INV ? document.querySelector('section.round') : document.getElementById('store');
  if (cAt && 'IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (es) { if (es.some(function (e) { return e.isIntersecting; })) { io.disconnect(); setTimeout(sayC, 1500); } }, { threshold: 0.35 });
    io.observe(cAt);
  }
  if (INV) setTimeout(sayC, 40000);

  // ── the chat ──
  function show() {
    if (open) return; open = true;
    el.shade = h('div', 'lmg-shade'); el.shade.onclick = hide;
    el.sheet = h('div', 'lmg-sheet'); el.sheet.setAttribute('role', 'dialog'); el.sheet.setAttribute('aria-modal', 'true');
    el.hd = h('div', 'lmg-hd'); el.list = h('div', 'lmg-list');
    var form = h('form', 'lmg-in');
    el.ta = h('textarea'); el.ta.rows = 1; el.ta.maxLength = 1000;
    el.ta.oninput = function () { el.ta.style.height = 'auto'; el.ta.style.height = Math.min(el.ta.scrollHeight, 120) + 'px'; };
    el.ta.onkeydown = function (e) { if (e.key === 'Enter' && !e.shiftKey && !matchMedia('(pointer: coarse)').matches) { e.preventDefault(); send(el.ta.value); } };
    el.go = h('button', '', '➤'); el.go.type = 'submit';
    form.appendChild(el.ta); form.appendChild(el.go);
    form.onsubmit = function (e) { e.preventDefault(); send(el.ta.value); };
    el.sheet.appendChild(el.hd); el.sheet.appendChild(el.list); el.sheet.appendChild(form);
    document.body.appendChild(el.shade); document.body.appendChild(el.sheet);
    document.addEventListener('keydown', esc);
    render();
    if (!matchMedia('(pointer: coarse)').matches) el.ta.focus();
  }
  function hide() { if (!open) return; open = false; el.shade.remove(); el.sheet.remove(); document.removeEventListener('keydown', esc); }
  function esc(e) { if (e.key === 'Escape') hide(); }

  function pick(v) {
    me = v; ls('lm.gai.me', v); fi.src = av();
    msgs.push({ role: 'assistant', content: v === 'f' ? t('hiF') : t('hiM'), hi: true });
    save(); render();
    if (pending) { var q = pending; pending = ''; send(q); }
  }

  // «**bold**» and a trailing [[cta:x]] marker → a button.
  function body(text) {
    var m = text.match(/\[\[cta:([a-z]+)\]\]\s*$/);
    var plain = text.replace(/\[\[cta:[a-z]+\]\]/g, '').replace(/^#+\s*/gm, '').replace(/^(\s*)[*-]\s+/gm, '$1• ').replace(/\n{3,}/g, '\n\n').trimEnd();
    var box = h('div', 'lmg-it');
    plain.split(/(\*\*[^*]+\*\*)/).forEach(function (p) {
      if (/^\*\*[^*]+\*\*$/.test(p)) box.appendChild(h('b', '', p.slice(2, -2))); else box.appendChild(document.createTextNode(p));
    });
    if (m) { var b = cta(m[1]); if (b) { var c = h('div', 'lmg-cta'); c.appendChild(b); box.appendChild(c); } }
    return box;
  }
  function cta(k) {
    if (k === 'whatsapp') { var a = h('a', '', t('wa')); a.href = WA; a.target = '_blank'; a.rel = 'noopener'; return a; }
    var label = { start: t('start'), install: t('install'), lead: t('lead') }[k];
    if (!label) return null;
    var b = h('button', '', label); b.type = 'button';
    b.onclick = function () {
      hide();
      if (k === 'install' && window.__lmInst) { window.__lmInst.start(); return; }
      var target = k === 'start' ? document.querySelector('.js-signup') : k === 'install' ? document.getElementById('install') : (document.getElementById('lead') || document.getElementById('contact'));
      if (!target) { if (k === 'start') location.href = '/app/'; return; }
      target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      var inp = (k === 'start' || k === 'lead') && target.querySelector('input');
      if (inp) setTimeout(function () { try { inp.focus({ preventScroll: true }); } catch (e) { inp.focus(); } }, 600);
    };
    return b;
  }

  function render() {
    if (!open) return;
    el.hd.innerHTML = '';
    el.hd.appendChild(avatar());
    var ttl = h('div'); ttl.appendChild(h('b', '', name())); ttl.appendChild(h('small', '', me === 'm' ? t('subM') : me === 'f' ? t('subF') : t('sub'))); el.hd.appendChild(ttl);
    if (msgs.length) { var re = h('button', 'lmg-re', '↺'); re.type = 'button'; re.title = t('clear'); re.setAttribute('aria-label', t('clear')); re.onclick = function () { msgs = []; me = ''; ls('lm.gai.me', null); fi.src = av(); err = ''; save(); render(); }; el.hd.appendChild(re); }
    var x = h('button', 'lmg-x', '✕'); x.type = 'button'; x.setAttribute('aria-label', t('close')); x.onclick = hide; el.hd.appendChild(x);

    var L = el.list; L.innerHTML = '';
    var row = function (node) { var r = h('div', 'lmg-row'); r.appendChild(avatar()); r.appendChild(node); L.appendChild(r); };
    if (!me && !msgs.length) {
      row(h('div', 'lmg-it', t('hello')));
      var two = h('div', 'lmg-two');
      [['m', t('bro')], ['f', t('sis')]].forEach(function (o) { var b = h('button', '', o[1]); b.type = 'button'; b.onclick = function () { pick(o[0]); }; two.appendChild(b); });
      L.appendChild(two); L.appendChild(h('div', 'lmg-tiny', t('who')));
    } else if (!msgs.length) {
      row(h('div', 'lmg-it', me === 'f' ? t('hiF') : t('hiM')));
    }
    msgs.forEach(function (m) { if (m.role === 'user') L.appendChild(h('div', 'lmg-me', m.content)); else row(body(m.content)); });
    // Topic chips while the talk is fresh.
    if (me && msgs.filter(function (m) { return m.role === 'user'; }).length < 2 && !busy) {
      var asked = msgs.map(function (m) { return m.content; });
      var list = t('chips').slice(); if (me === 'f' && !INV) list.splice(2, 0, t('chipF'));
      var chips = h('div', 'lmg-chips');
      list.filter(function (q) { return asked.indexOf(q) < 0; }).forEach(function (q) { var b = h('button', '', q); b.type = 'button'; b.onclick = function () { send(q); }; chips.appendChild(b); });
      L.appendChild(chips);
    }
    if (busy) { var ty = h('div', 'lmg-it lmg-typing'); ty.innerHTML = '<span></span><span></span><span></span>'; row(ty); }
    if (err) L.appendChild(h('div', 'lmg-err', err));
    el.ta.placeholder = me ? t('ph') : t('ph0');
    el.go.setAttribute('aria-label', t('send'));
    el.go.disabled = busy;
    L.scrollTop = L.scrollHeight;
  }

  function used() {
    var d = new Date().toISOString().slice(0, 10), r = {};
    try { r = JSON.parse(ls('lm.gai.n') || '{}'); } catch (e) { r = {}; }
    return r.d === d ? r.n || 0 : 0;
  }
  function count() { ls('lm.gai.n', JSON.stringify({ d: new Date().toISOString().slice(0, 10), n: used() + 1 })); }

  function send(q) {
    q = String(q || '').trim();
    if (!q || busy) return;
    if (used() >= LIMIT) { err = t('limit'); render(); return; }
    err = ''; el.ta.value = ''; el.ta.style.height = 'auto';
    msgs.push({ role: 'user', content: q.slice(0, 1000) }); save();
    busy = true; render(); count();
    var hist = msgs.filter(function (m) { return !m.hi; }).slice(-12).map(function (m) { return { role: m.role, content: m.content }; });
    fetch('/api/ask', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ guest: true, vid: ls('lm.vid') || undefined, page: INV ? 'investors' : SVC ? 'service' : 'landing', svc: SVC || undefined, svc_key: SVCK || undefined, lang: lang(), me: me, messages: hist }),
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        busy = false;
        if (r.status === 429) err = t('limit');
        else if (!r.ok) err = t('err');
        else if (j.refused || !j.text) err = t('refused');
        else { msgs.push({ role: 'assistant', content: j.text }); save(); }
        render();
      });
    }).catch(function () { busy = false; err = t('net'); render(); });
  }
})();
