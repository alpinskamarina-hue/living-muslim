// «Халяль-сканер» on its own address (mockup approved 04.12.2026): living-muslim.app/halal (and /en/halal).
// It opens straight on the scanner, without the landing and without the app's tabs. Two checks a day without
// signing in, then a sign-in sheet (Google or email code); a friend's link (/halal/<barcode>) is never counted.
// After signing in: no limit, and the history follows the person to any phone (supabase/halal-hist.sql).
import { useEffect, useRef, useState } from 'react';
import { HalalScan, HalalMoon, ShareSheet, dayWord, type HalalGate } from './HalalScan';
import { EmailSheet } from './EmailSheet';
import { PIcon } from './PIcon';
import { history, syncHistory, type Hist } from '../halal';
import { authMe, signOut } from '../auth';
import { LANG, _t, _tj } from '../i18n';
import { track } from '../usage';

const FREE = 2;
const FKEY = 'lm.halal.free';
const dayKey = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
function freeUsed(): number {
  try { const x = JSON.parse(localStorage.getItem(FKEY) || 'null'); return x?.d === dayKey() ? Number(x.n) || 0 : 0; } catch { return 0; }
}
function spendOne() { try { localStorage.setItem(FKEY, JSON.stringify({ d: dayKey(), n: freeUsed() + 1 })); } catch { /* */ } }

function madhabHere(): 'hanafi' | 'shafi' {
  try { const m = JSON.parse(localStorage.getItem('qadam.v1') || 'null')?.settings?.madhab; return m === 'shafi' ? 'shafi' : 'hanafi'; } catch { return 'hanafi'; }
}
const todayIso = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

interface Open { code?: string; item?: Hist; photo?: File; start?: 'cam' | 'hist' | 'type'; friend?: boolean }

export function HalalPage() {
  const base = LANG === 'en' ? '/en/halal' : '/halal';
  const [open, setOpen] = useState<Open | null>(() => {
    const q = new URLSearchParams(location.search);
    const link = location.pathname.match(/\/halal\/(\d{8,14})\/?$/)?.[1] || q.get('halal')?.match(/^\d{8,14}$/)?.[0];
    if (link) return { code: link, friend: true };
    const go = q.get('go')?.match(/^\d{8,14}$/)?.[0];
    return go ? { code: go } : null;
  });
  const [me, setMe] = useState(authMe());
  const [ask, setAsk] = useState(false);
  const [menu, setMenu] = useState(false);
  const [share, setShare] = useState(false);
  const [, bump] = useState(0);
  const pending = useRef<(() => void) | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const madhab = useRef(madhabHere()).current;

  useEffect(() => {
    track('halal', 'page');
    // ?go= (back from Google) and ?halal= (the fallback address) are read once; the address stays clean.
    if (location.search) history_replace(location.pathname.replace(/^\/app\/?$/, base));
    if (authMe()) void syncHistory().then((ok) => { if (ok) bump((x) => x + 1); });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const gate: HalalGate = (kind, go, code) => {
    if (authMe()) return true;
    if (kind === 'scan' && freeUsed() < FREE) { spendOne(); bump((x) => x + 1); return true; }
    pending.current = go;
    // Google sends the person back to /app/: from there auth.ts returns here and the check goes on.
    try { localStorage.setItem('lm.halalBack', JSON.stringify({ u: `${base}${kind === 'scan' && code ? `?go=${code}` : ''}`, at: Date.now() })); } catch { /* */ }
    track('halal', kind === 'scan' ? 'limit' : 'photo_signin');
    setAsk(true);
    return false;
  };
  const signIn = () => { pending.current = null; try { localStorage.setItem('lm.halalBack', JSON.stringify({ u: base, at: Date.now() })); } catch { /* */ } setAsk(true); };

  const sheet = ask && (
    <div className="hp-ask">
      <EmailSheet why="halal" name={authMe()?.name || ''} onClose={(r) => {
        setAsk(false);
        if (!r?.signedIn) { pending.current = null; return; }
        try { localStorage.removeItem('lm.halalBack'); } catch { /* */ }
        setMe(authMe());
        void syncHistory().then(() => bump((x) => x + 1));
        const go = pending.current; pending.current = null;
        if (go) go();
      }} />
    </div>
  );

  if (open) return (
    <>
      <HalalScan madhab={madhab} today={todayIso()} standalone gate={gate} code={open.code} item={open.item} photo={open.photo} start={open.start} friend={open.friend}
        onClose={() => { setOpen(null); bump((x) => x + 1); }} />
      {sheet}
    </>
  );

  const hist = history();
  const left = Math.max(0, FREE - freeUsed());
  const lang = (l: 'ru' | 'en') => {
    if (l === LANG) return;
    try { localStorage.setItem('lm.halal.lang', l); } catch { /* */ }
    location.href = l === 'en' ? '/en/halal' : '/halal';
  };
  const photo = () => { if (gate('photo', () => file.current?.click())) file.current?.click(); };

  return (
    <div className="hp">
      <input ref={file} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) setOpen({ photo: f }); }} />
      <header className="hp-top">
        <div className="hp-bar">
          <b className="hp-brand"><HalalMoon />{_t("Халяль-сканер")}</b>
          <div className="hp-lang" role="group" aria-label={_t("Язык")}>
            <button type="button" aria-pressed={LANG === 'ru'} onClick={() => lang('ru')}>RU</button>
            <button type="button" aria-pressed={LANG === 'en'} onClick={() => lang('en')}>EN</button>
          </div>
          <button type="button" className={`hp-me${me ? ' on' : ''}`} aria-label={me ? _t("Мой аккаунт") : _t("Войти")} aria-expanded={menu} onClick={() => (me ? setMenu(!menu) : signIn())}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></svg>
          </button>
        </div>
        <p>{_t("Наведи камеру на штрихкод в магазине и узнай, нет ли в составе свинины, спирта, желатина и сомнительных добавок.")}</p>
      </header>
      <main className="hp-body">
        <button type="button" className="hp-go" onClick={() => setOpen({ start: 'cam' })}>
          <PIcon k="scan" />
          <span><b>{_t("Сканировать штрихкод")}</b><small>{me ? _t("без ограничений") : _t("камера телефона")}</small></span>
        </button>
        <div className="hp-two">
          <button type="button" className="ghost-btn" onClick={() => setOpen({ start: 'type' })}>{_t("Ввести цифры")}</button>
          <button type="button" className="ghost-btn" onClick={photo}>{_t("Фото состава")}</button>
        </div>
        <button type="button" className="hp-share" onClick={() => { track('halal', 'share_app'); setShare(true); }}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3v12M7 8l5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6" /></svg>
          <span><b>{_t("Поделиться сканером с друзьями")}</b><small>{_t("WhatsApp, Telegram или ссылкой")}</small></span>
        </button>
        {!me && (
          <p className="hp-cnt">
            {Array.from({ length: FREE }, (_, i) => <i key={i} className={i < left ? 'on' : ''} />)}
            <span>{left > 0 ? _tj("Без входа сегодня: осталось {0} из {1}", left, FREE) : _t("Проверки без входа на сегодня закончились.")}</span>
            <button type="button" className="link-btn" onClick={signIn}>{_t("Войти")}</button>
          </p>
        )}
        {hist.length > 0 && (
          <div className="h-card hs-list hp-hist">
            <small className="fd-lbl">{me ? _tj("История · {0}", hist.length) : _t("Недавно проверял")}</small>
            {hist.slice(0, 5).map((h) => (
              <button key={`${h.code}-${h.t}`} type="button" onClick={() => setOpen(h.p ? { item: h } : h.code ? { code: h.code } : { start: 'hist' })}>
                <i className={`hs-dot ${h.v}`} aria-hidden="true" />
                <span><b>{h.n}</b><small>{h.why} · {dayWord(h.t)}</small></span><em aria-hidden="true">›</em>
              </button>
            ))}
            {hist.length > 5 && <button type="button" className="link-btn hp-all" onClick={() => setOpen({ start: 'hist' })}>{_tj("Все проверки: {0}", hist.length)}</button>}
          </div>
        )}
        <span className="hs-grow" />
        <a className="hp-lm" href="/app/" onClick={() => track('halal', 'open_app')}>
          <span className="hp-lm-ic" aria-hidden="true"><HalalMoon /></span>
          <span><b>{_t("Это часть Living Muslim")}</b><small>{_t("Намаз, привычки, Коран и круги в одном приложении")}</small></span>
          <em>{_t("Открыть")}</em>
        </a>
        <p className="fp-note">{_t("Это подсказка по составу, не фетва. Данные из открытой базы Open Food Facts и от людей.")} <a href="/privacy.html">{_t("Приватность")}</a></p>
      </main>
      {share && <div className="hp-ask"><ShareSheet onClose={() => setShare(false)} /></div>}
      {menu && <div className="hp-menu-dim" onClick={() => setMenu(false)} />}
      {me && menu && (
        <div className="hp-menu" role="menu">
          <small>{_t("Ты вошёл как")}</small>
          <b>{me.email}</b>
          <p>{_t("Проверки без ограничений, история сохраняется на любом телефоне.")}</p>
          <a role="menuitem" href="/app/">{_t("Открыть Living Muslim")}</a>
          <button type="button" role="menuitem" onClick={async () => { setMenu(false); await signOut(); setMe(null); track('halal', 'signout'); }}>{_t("Выйти")}</button>
        </div>
      )}
      {sheet}
    </div>
  );
}

function history_replace(u: string) { try { window.history.replaceState(null, '', u); } catch { /* */ } }
