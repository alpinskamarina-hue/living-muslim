// Юсуф / Марьям explain the nick and help to take one (src/nickPick.ts; mockup /mnt/project-files/nick-remind).
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { AppState } from '../types';
import { _t, ownState } from '../i18n';
import { AiFace } from '../aiLook';
import { aiName } from '../assistant';
import { cleanNick, cloudMe, isDm, myCircles, nickFree, pendingInvite, saveProfile } from '../cloud';
import { avatarUrl } from '../avatar';
import { Ava, cachedProfile, refreshProfile } from './Nick';
import { ShareRow } from './ShareRow';
import { track } from '../usage';
import { freeNicks, localNick, myNameNow, nickGo, nickMissing, nickOk, openedNotice, openNick, takeNick, useNickMissing, type NickOpen, type NickSrc } from '../nickPick';
import { daysMet, daysNews, syncDays } from '../rewards';
import { nickRest, saidNo, stepAnswer, stepShown } from '../steps';

type St = '' | 'wait' | 'ok' | 'taken' | 'bad';

/** The field with free nicks under it. `later` is the soft way out: the nick is never required. */
export function NickPicker({ state, src, onTaken, onLater, later, act, before }: { state: AppState; src: NickSrc; onTaken: (nick: string) => void; onLater: () => void; later: string; /** the button when the nick is taken for something, e.g. «Взять @x и позвонить» */ act?: (nick: string) => string; /** in the tap itself; false stops it */ before?: () => boolean | void }) {
  const she = state.settings.me === 'f';
  const [v, setV] = useState('');
  const typed = useRef(false);
  const [ideas, setIdeas] = useState<string[] | null>(null);
  const [st, setSt] = useState<St>('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  useEffect(() => {
    let live = true;
    void freeNicks(state).then((l) => { if (!live) return; setIdeas(l); if (!typed.current && l[0]) setV(l[0]); });
    return () => { live = false; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const n = cleanNick(v);
  useEffect(() => {
    if (!n) { setSt(''); return; }
    if (!nickOk(n)) { setSt('bad'); return; }
    if (ideas?.includes(n)) { setSt('ok'); return; }
    setSt('wait');
    let live = true;
    const t = setTimeout(() => { void nickFree(n).then((r) => { if (live) setSt(r === 'ok' || r === 'taken' || r === 'bad' ? r : ''); }); }, 400);
    return () => { live = false; clearTimeout(t); };
  }, [n, ideas]);
  const set = (x: string) => { typed.current = true; setV(x.replace(/^@/, '').toLowerCase()); setMsg(''); };
  const take = async () => {
    if (before?.() === false) return;
    setBusy(true); setMsg('');
    const r = await takeNick(n, state, src);
    setBusy(false);
    if (r === 'ok') onTaken(n); else setMsg(r);
  };
  return (
    <div className="nkt-pick">
      <label className="nkt-in"><b aria-hidden="true">@</b>
        <input value={v} maxLength={21} autoCapitalize="none" autoCorrect="off" spellCheck={false} aria-label={_t("Ник")} placeholder={ideas === null ? _t("подбираю…") : _t("твой ник")} onChange={(e) => set(e.target.value)} />
        <em className={st} role="status">{st === 'ok' ? `✓ ${_t("свободен")}` : st === 'taken' ? _t("занят") : st === 'bad' ? _t("латиница, от 3 знаков") : st === 'wait' ? _t("проверяю…") : ''}</em>
      </label>
      {ideas && ideas.length > 0 && <div className="nkt-ideas">{ideas.map((x) => <button key={x} type="button" aria-pressed={x === n} onClick={() => set(x)}>@{x}</button>)}</div>}
      <p className="nkt-all">{she ? _t("По нику тебя сразу смогут найти все. Оставить только сестёр можно потом в Профиле.") : _t("По нику тебя сразу смогут найти. Скрыть себя можно потом в Профиле.")}</p>
      {msg && <p className="nkt-msg" role="alert">{msg}</p>}
      <button type="button" className="pri-btn big-btn" disabled={busy || !nickOk(n) || st === 'taken' || st === 'bad' || st === 'wait'} onClick={take}>{busy ? _t("Сохраняю…") : nickOk(n) ? (act ? act(n) : _t("Взять @{0}", n)) : _t("Взять ник")}</button>
      <button type="button" className="link-btn nkt-later" onClick={onLater}>{later}</button>
    </div>
  );
}

const Why = ({ d, t, s }: { d: ReactNode; t: string; s: string }) => (
  <div className="nkt-why"><i aria-hidden="true"><svg viewBox="0 0 24 24">{d}</svg></i><span><b>{t}</b><small>{s}</small></span></div>
);

/** The rule everybody knows from Telegram. */
export const LikeTg = ({ t }: { t: string }) => <p className="nkt-tg"><b aria-hidden="true">@</b><span>{t}</span></p>;

export function Sheet({ label, onClose, top = false, children }: { label: string; onClose: () => void; top?: boolean; children: ReactNode }) {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [onClose]);
  return createPortal(
    <>
      <div className={`dim nkt-dim${top ? ' top' : ''}`} onClick={onClose} />
      <div className={`sheet nkt-sheet${top ? ' top' : ''}`} role="dialog" aria-modal="true" aria-label={label}>
        <span className="em-grab" aria-hidden="true" />
        {children}
      </div>
    </>, document.body);
}

/** Mounted once in App. Opens by openNick() and by itself on the first visit to «Круг» without a nick. */
export function NickHost({ state, inCircle, ready, onCircle }: { state: AppState; inCircle: boolean; ready: boolean; onCircle: () => void }) {
  const [open, setOpen] = useState<NickOpen | null>(null);
  const s = state.settings;
  const she = s.me === 'f';
  // The first day for the nick (components/Rewards.tsx) tells what to do next, so «Ник твой» would be a second sheet in a row.
  const taken = async (src: NickSrc) => { await syncDays(); const day = !daysMet() && daysNews().some((g) => g.k === 'nick'); setOpen(day ? null : { src, view: 'done' }); };
  useEffect(() => {
    const f = (e: Event) => { const d = (e as CustomEvent<NickOpen>).detail; if (d.view === 'done') void taken(d.src); else setOpen(d); };
    window.addEventListener('lm:nickask', f);
    return () => window.removeEventListener('lm:nickask', f);
  }, []);
  // The first visit to «Круг»: once. Not in a chat, not over another sheet, not when joining by an invite.
  useEffect(() => {
    if (!inCircle || !ready || s.aiFab === false) return;
    const done = () => { try { return Boolean(localStorage.getItem('lm.nk.circle')); } catch { return true; } };
    if (done() || saidNo('nick') || nickRest(1)) return;
    let live = true;
    const t = setTimeout(async () => {
      if (!(await nickMissing()) || !live || done() || pendingInvite()) return;
      if (document.querySelector('.cc-compose, [aria-modal="true"], .up-new')) return;
      try { localStorage.setItem('lm.nk.circle', '1'); } catch { /* */ }
      void stepShown('nick', null);
      track('nick', 'ask_circle');
      setOpen({ src: 'circle', view: 'ask' });
    }, 1500);
    return () => { live = false; clearTimeout(t); };
  }, [inCircle, ready]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!open) return null;
  const close = () => setOpen(null);
  const later = () => { stepAnswer('nick', 'later'); close(); };
  // A tap on «Позвонить» or «Войти» (26.12.2026): the rule, a free nick, and then the call goes on by itself.
  if (open.then && open.src === 'job') {
    const { then } = open;
    return (
      <Sheet top label={_t("Чтобы получать сообщения, нужен ник")} onClose={close}>
        <div className="nkt-who"><AiFace s={s} size={40} /><span><b>{aiName(s)}</b><small>{she ? _t("твоя помощница") : _t("твой помощник")}</small></span></div>
        <h3>{_t("Чтобы получать сообщения, нужен ник")}</h3>
        <p className="nkt-p2">{_t("Вакансии будут приходить в «Круг → Чаты», от «Работы». Ник открывает тебе этот раздел. Номер телефона не нужен, и никто не увидит, что ты ищешь работу.")}</p>
        <LikeTg t={she ? _t("Как @имя в Telegram. Ник может быть любым, например umm_yusuf.") : _t("Как @имя в Telegram: по нему тебя находят, пишут тебе и звонят.")} />
        <NickPicker state={state} src="job" later={_t("Не сейчас")} onLater={close} act={(x) => _t("Взять @{0} и получать вакансии", x)} onTaken={() => { close(); then(); }} />
      </Sheet>
    );
  }
  if (open.then && (open.src === 'call' || open.src === 'room')) {
    const { then, prime, name = '' } = open, call = open.src === 'call';
    return (
      <Sheet top label={call ? _t("Для звонка нужен ник") : _t("Для разговора нужен ник")} onClose={close}>
        <div className="nkt-who"><AiFace s={s} size={40} /><span><b>{aiName(s)}</b><small>{she ? _t("твоя помощница") : _t("твой помощник")}</small></span></div>
        <h3>{call ? _t("Для звонка нужен ник") : _t("Для разговора нужен ник")}</h3>
        <p className="nkt-p2">{call ? _t("Здесь звонят по нику, а не по номеру телефона. {0} увидит, что это ты, а номер телефона не нужен.", name.split(' ')[0] || _t("Собеседник")) : _t("В разговоре тебя узнают по нику. Настоящее имя и номер телефона не нужны.")}</p>
        <LikeTg t={she ? _t("Как @имя в Telegram. Ник может быть любым, например umm_yusuf.") : _t("Как @имя в Telegram: по нему тебя находят, пишут тебе и звонят.")} />
        <NickPicker state={state} src={open.src} later={call ? _t("Не сейчас") : _t("Не сейчас, почитаю чат")} onLater={close} before={prime} act={(x) => (call ? _t("Взять @{0} и позвонить", x) : _t("Взять @{0} и войти", x))} onTaken={() => { close(); then(); }} />
      </Sheet>
    );
  }
  if (open.view === 'done') return <Done state={state} inCircle={inCircle} onClose={close} onCircle={onCircle} />;
  return (
    <Sheet label={_t("Ник для Круга")} onClose={later}>
      <div className="nkt-who"><AiFace s={s} size={40} /><span><b>{aiName(s)}</b><small>{she ? _t("твоя помощница") : _t("твой помощник")}</small></span></div>
      <h3>{she ? _t("Сестра, придумаем тебе ник для Круга?") : s.me === 'm' ? _t("Брат, в Круге тебя узнают по нику") : _t("В Круге тебя узнают по нику")}</h3>
      <p className="nkt-p">{_t("Круг это маленькая соцсеть для своих: чаты, лента, общие цели и дуа друг за друга.")}</p>
      <Why d={<><circle cx="10.5" cy="10.5" r="6" /><path d="M15 15l5.5 5.5" /></>} t={she ? _t("Подруги найдут тебя") : _t("Друзья найдут тебя")} s={_t("набрав первые буквы ника")} />
      <Why d={<><circle cx="9" cy="8" r="3.500" /><path d="M3 20c.4-4 2.700-6 6-6s5.600 2 6 6M18.500 8v6M15.500 11h6" /></>} t={_t("Позовут в круг и позвонят")} s={_t("по нику, как в Telegram, без номера телефона")} />
      <Why d={<><circle cx="12" cy="12" r="4" /><path d="M16 8v5.500a2.500 2.500 0 0 0 5 0V12a9 9 0 1 0-3.500 7.100" /></>} t={she ? _t("Настоящее имя не нужно") : _t("Тебя не спутают")} s={she ? _t("ник может быть любым, например umm_yusuf") : _t("имён похожих много, а ник один")} />
      <NickPicker state={state} src={open.src} later={open.src === 'circle' ? _t("Не сейчас, просто посмотрю") : _t("Не сейчас")} onLater={later} onTaken={() => { void taken(open.src); }} />
    </Sheet>
  );
}

/** «Ник взят»: what to do with it at once. */
function Done({ state, inCircle, onClose, onCircle }: { state: AppState; inCircle: boolean; onClose: () => void; onCircle: () => void }) {
  const nick = localNick();
  const she = state.settings.me === 'f';
  const p = cachedProfile();
  const [share, setShare] = useState(false);
  const url = 'https://living-muslim.app';
  const text = _t("Я в Living Muslim, мой ник @{0}. Найди меня в Круге и позови к себе:", nick);
  const send = async () => {
    track('nick', 'share');
    if (!navigator.share) { setShare(true); return; }
    try { await navigator.share({ title: 'Living Muslim', text, url }); } catch (e) { if ((e as Error)?.name !== 'AbortError') setShare(true); }
  };
  const has = myCircles().some((c) => !isDm(c.code));
  const act = () => { onClose(); onCircle(); nickGo(has ? 'find' : 'new'); };
  return (
    <Sheet label={_t("Ник твой")} onClose={onClose}>
      <div className="nkt-done">
        <Ava pick={p?.avatar} color={p?.color} photo={avatarUrl(p?.avatar, p?.color ?? '', p?.photo) ? p?.photo : ''} name={myNameNow(state) || nick} size={84} />
        <b>@{nick}</b>
        <p>{she ? _t("МашаАллах, ник твой. Скажи его подругам: они наберут @{0} в Круге и позовут тебя.", nick) : _t("МашаАллах, ник твой. Скажи его друзьям: они наберут @{0} в Круге и позовут тебя.", nick)}</p>
      </div>
      {share ? <ShareRow text={text} url={url} /> : <button type="button" className="pri-btn big-btn" onClick={send}>{she ? _t("Отправить ник подруге") : _t("Отправить ник другу")}</button>}
      <button type="button" className="ghost-btn" onClick={act}>{!has ? _t("Создать свой круг") : she ? _t("Найти подругу по нику") : _t("Найти друга по нику")}</button>
      <button type="button" className="link-btn nkt-later" onClick={() => { onClose(); if (!inCircle) onCircle(); }}>{inCircle ? _t("Готово") : _t("В Круг")}</button>
      <p className="nkt-note">{she && p?.sisters_only ? _t("Находят и зовут тебя только сёстры. Поменять это и сам ник можно в Профиле.") : _t("Тебя уже находят по нику. Поменять ник и скрыть себя из поиска можно в Профиле.")}</p>
    </Sheet>
  );
}

/** Once, to a sister whose «только сёстры» was switched off for her (supabase/sisters-visible.sql). It comes back in one tap. */
export function OpenedNotice({ state, ready }: { state: AppState; ready: boolean }) {
  const [on, setOn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  useEffect(() => {
    if (!ready || !cloudMe()) return;
    let live = true;
    const t = setTimeout(() => { void openedNotice('').then((x) => { if (live && x && !document.querySelector('.cc-compose, [aria-modal="true"], .up-new')) setOn(true); }); }, 2500);
    return () => { live = false; clearTimeout(t); };
  }, [ready]);
  if (!on) return null;
  const answer = async (a: 'ok' | 'close') => {
    setBusy(true); setMsg('');
    const r = await openedNotice(a);
    setBusy(false);
    if (r === null) { setMsg(_t("Не получилось сохранить. Проверь интернет и попробуй ещё раз.")); return; }
    void refreshProfile();
    setOn(false);
  };
  return (
    <Sheet label={_t("Тебя теперь находят по нику")} onClose={() => setOn(false)}>
      <div className="nkt-who"><AiFace s={state.settings} size={40} /><span><b>{aiName(state.settings)}</b><small>{state.settings.me === 'm' ? _t("твой помощник") : _t("твоя помощница")}</small></span></div>
      <h3>{_t("Теперь по нику тебя могут найти все")}</h3>
      <p className="nkt-all">{_t("Раньше тебя находили и звали в круги только сёстры. Мы открыли поиск для всех, и братья теперь тоже могут найти тебя и позвать в круг. Настройку фото мы не меняли.")}</p>
      {msg && <p className="nkt-msg" role="alert">{msg}</p>}
      <button type="button" className="pri-btn big-btn" disabled={busy} onClick={() => answer('ok')}>{_t("Хорошо")}</button>
      <button type="button" className="ghost-btn" disabled={busy} onClick={() => answer('close')}>{_t("Оставить только сестёр")}</button>
      <p className="nkt-note">{_t("Поменять это можно в любой момент: Профиль → «Приватность».")}</p>
    </Sheet>
  );
}

/** In «Профиль», only while there is a nick and «Находить меня по нику» is off: it is easy to switch off without noticing. */
export function HiddenNick({ nick, onOn }: { nick: string; onOn: () => void }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const turnOn = async () => {
    setBusy(true); setMsg('');
    const r = await saveProfile({ findable: true }, cloudMe()?.name ?? '');
    if (r === 'ok') { track('nick', 'show_again'); await refreshProfile(); onOn(); } else setMsg(_t("Не получилось сохранить. Проверь интернет и попробуй ещё раз."));
    setBusy(false);
  };
  return (
    <div className="nkt-hidden">
      <span><b>{_t("По нику тебя сейчас не найти")}</b><small>{_t("Поиск по @{0} выключен в твоих настройках.", nick)}</small></span>
      <button type="button" disabled={busy} onClick={turnOn}>{busy ? _t("Сохраняю…") : _t("Включить")}</button>
      {msg && <p className="nkt-msg" role="alert">{msg}</p>}
    </div>
  );
}

const LINE = 'lm.nk.line';
/** One line before a first post, circle or message. Shown three times at most and never blocks the action. */
export function NickLine({ where }: { where: 'post' | 'circle' | 'dm' }) {
  const miss = useNickMissing();
  const [on, setOn] = useState(() => { try { return Number(localStorage.getItem(LINE) || 0) < 3 && !saidNo('nick'); } catch { return false; } });
  const [state] = useState<AppState | null>(() => { try { const s = JSON.parse(localStorage.getItem('qadam.v1') || 'null') as AppState | null; return s && ownState(s); } catch { return null; } });
  const [idea, setIdea] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [took, setTook] = useState('');
  const show = on && miss && Boolean(state?.settings);
  useEffect(() => {
    if (!show || !state) return;
    try { localStorage.setItem(LINE, String(Number(localStorage.getItem(LINE) || 0) + 1)); } catch { /* */ }
    track('nick', 'ask_line');
    void freeNicks(state, 1).then((l) => setIdea(l[0] ?? ''));
  }, [show]); // eslint-disable-line react-hooks/exhaustive-deps
  if (took) return <p className="nkt-line ok" role="status">✓ {_t("Твой ник: @{0}", took)}</p>;
  if (!show || !state) return null;
  const s = state.settings;
  const she = s.me === 'f';
  const text = where === 'post' ? (she ? _t("Возьмём тебе ник? Сёстры, которым понравится пост, смогут найти тебя и позвать к себе.") : _t("Возьмём тебе ник? Братья, которым понравится пост, смогут найти тебя и позвать к себе."))
    : where === 'circle' ? (she ? _t("Возьмём тебе ник? По нему подруги найдут тебя, а ты сможешь звать их в круг.") : _t("Возьмём тебе ник? По нему друзья найдут тебя, а ты сможешь звать их в круг."))
      : (she ? _t("Возьмём тебе ник? По нему сёстры поймут, что это ты, и найдут тебя сами.") : _t("Возьмём тебе ник? По нему братья поймут, что это ты, и найдут тебя сами."));
  const take = async () => { setBusy(true); setMsg(''); const r = await takeNick(idea, state, 'line'); setBusy(false); if (r === 'ok') setTook(idea); else setMsg(r); };
  return (
    <div className="nkt-line">
      <AiFace s={s} size={30} />
      <div><p>{text}</p>{msg && <p className="nkt-msg" role="alert">{msg}</p>}
        <span>{idea && <button type="button" className="on" disabled={busy} onClick={take}>{busy ? _t("Сохраняю…") : _t("Взять @{0}", idea)}</button>}
          <button type="button" onClick={() => openNick('line')}>{idea ? _t("Свой") : _t("Придумать ник")}</button></span></div>
      <button type="button" className="nkt-x" aria-label={_t("Закрыть")} onClick={() => setOn(false)}>✕</button>
    </div>
  );
}
