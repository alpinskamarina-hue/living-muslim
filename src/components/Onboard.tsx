import { dayKey } from '../dates';
import { useEffect, useRef, useState } from 'react';
import { Ic, IcT } from './LIcon';
import type { Anchor, AppState, Habit } from '../types';
import { ANCHOR_LABEL } from '../types';
import type { DayTimes } from '../prayer';
import { cityName, ipSpot, phoneSpot, placeUnset, type Spot } from '../autoPlace';
import { CityPicker } from './CityPicker';
import { hhmm } from '../dates';
import { uid } from '../store';
import { aiName } from '../assistant';
import { AiFace } from '../aiLook';
import { inviteFriend } from '../plan';
import { startPath } from './NewPath';
import { aiTopicChips } from '../aiTopics';
import { askAssistant } from './Assistant';
import { _t } from '../i18n';
import { SisterPrivacyCard } from './Sisters';
import { authMe, signInWithGoogle } from '../auth';
import { askEmail } from '../emailAsk';
import { NickPicker } from './NickTake';
import { nickMissing } from '../nickPick';
import { nickRest, stepAnswer } from '../steps'; // «Позже» at the meeting (meetNew.ts) is not asked again here
import { track } from '../usage';
import { GoogleG } from './EmailSheet';
import { LANG } from '../i18n';

type Update = (fn: (s: AppState) => AppState) => void;

/** First day with the helper: a sister helps sisters, a brother helps brothers. State on this phone only. */
const KEY = 'lm.onb';
const ls = {
  get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } },
};
/** '' = not started, '1'..'3' = steps done, 'done' / 'skip' = finished. */
export const onbState = () => ls.get(KEY) || '';
const setOnb = (v: string) => { ls.set(KEY, v); try { window.dispatchEvent(new Event(KEY)); } catch { /* */ } };
/** The first setup is over; «Первая неделя» begins (also after the meeting screen, src/meetNew.ts). */
export const onbDone = () => { setOnb('done'); ls.set('lm.fw', `after:${dayKey(new Date())}`); };
/** Start again from Profile → «Как пользоваться». */
export const onbReset = () => setOnb('again');

export function useOnb() {
  const [v, setV] = useState(onbState);
  useEffect(() => {
    const f = () => setV(onbState());
    window.addEventListener(KEY, f);
    return () => window.removeEventListener(KEY, f);
  }, []);
  return v;
}

const HABITS: { ic: string; action: string; min: string; anchor: Anchor }[] = [
  { ic: '📖', action: _t("1 страница Корана"), min: _t("1 аят"), anchor: 'fajr' },
  { ic: '📿', action: _t("Азкары"), min: _t("3 зикра"), anchor: 'maghrib' },
  { ic: '🤲', action: _t("Дуа за родителей"), min: _t("Одно дуа"), anchor: 'isha' },
];

/** Card on Today: the brother/sister question, then the helper's greeting with 3 steps. */
export function OnboardCard({ state, update, times, today, onGo }: { state: AppState; update: Update; times: DayTimes; today: string; onGo: (t: 'circle' | 'assistant' | 'privacy') => void }) {
  const st = useOnb();
  const [open, setOpen] = useState(false);
  const over = st === 'done' || st === 'skip';
  if (over && !open) return null;
  const s = state.settings;
  const f = s.me === 'f';
  const name = aiName(s);
  const skip = () => setOnb('skip');
  const n = Number(st) || 0;
  if (!s.me) {
    return (
      <div className="onb">
        <div className="onb-hd"><span className="onb-spark" aria-hidden="true"><Ic e="✨" /></span><span><b>{_t("Добро пожаловать в Living Muslim")}</b><small>{_t("Помощник покажет приложение за 2 минуты")}</small></span></div>
        <p>{_t("Как к тебе обращаться? От этого зависит, кто будет помогать: брату помогает брат, сестре сестра.")}</p>
        <div className="onb-two">
          <button type="button" className="onb-go" onClick={() => update((x) => ({ ...x, settings: { ...x.settings, me: 'm' } }))}><Ic e="🧔" cls="lead" />{_t("Я брат")}</button>
          <button type="button" className="onb-go" onClick={() => update((x) => ({ ...x, settings: { ...x.settings, me: 'f' } }))}><Ic e="🧕" cls="lead" />{_t("Я сестра")}</button>
        </div>
        <button type="button" className="onb-skip" onClick={skip}>{f ? _t("Разберусь сама") : _t("Разберусь сам")}</button>
        <p className="onb-legal">{_t("Продолжая, ты принимаешь")} <a href="/terms" target="_blank" rel="noopener">{_t("Условия использования")}</a> {_t("и")} <a href="/privacy" target="_blank" rel="noopener">{_t("Политику конфиденциальности")}</a>. {_t("Твои привычки и намазы хранятся на этом телефоне.")}</p>
      </div>
    );
  }
  const steps = [_t("🕌 Время намаза для твоего города"), _t("🌱 Первая маленькая привычка"), _t("🤝 Круг: позвать близкого"), ...(authMe() ? [] : [_t("🔐 Сохранить аккаунт")])];
  const herSelf = s.me === 'f';
  return (
    <>
      {herSelf && !over && <SisterPrivacyCard state={state} update={update} onOwn={() => onGo('privacy')} />}
      {!over && <div className="onb">
        <div className="onb-hd"><AiFace s={s} size={44} /><span>
          <b>{herSelf ? _t("Я {0}, твоя помощница", name) : _t("Я {0}, твой помощник", name)}</b>
          <small>{_t("Покажу приложение за 2 минуты")}</small></span></div>
        <p>{n ? _t("Продолжим? Осталось совсем немного:") : f ? (steps.length === 4 ? _t("Сестра, давай вместе настроим главное. Четыре шага, и приложение будет твоим:") : _t("Сестра, давай вместе настроим главное. Три шага, и приложение будет твоим:")) : (steps.length === 4 ? _t("Брат, давай вместе настроим главное. Четыре шага, и приложение будет твоим:") : _t("Брат, давай вместе настроим главное. Три шага, и приложение будет твоим:"))}</p>
        <div className="onb-steps">
          {steps.map((t, i) => <div key={i} className={i < n ? 'ok' : i === n ? 'cur' : ''}><i>{i < n ? <Ic e="tick1" /> : ''}</i><IcT t={t} /></div>)}
        </div>
        <button type="button" className="onb-go wide" onClick={() => setOpen(true)}>{n ? _t("Продолжить") : _t("Давай, {0}", name)}</button>
        <button type="button" className="onb-skip" onClick={skip}>{f ? _t("Разберусь сама") : _t("Разберусь сам")}</button>
      </div>}
      {open && <OnboardChat state={state} update={update} times={times} today={today} start={n} onClose={() => setOpen(false)} onGo={(t) => { setOpen(false); onGo(t); }} />}
    </>
  );
}

type Line = { k: string; ai: boolean; node: React.ReactNode };

/** The guided chat. Scripted, so it works without sign-in and costs nothing. Every change can be undone. */
function OnboardChat({ state, update, times, today, start, onClose, onGo }: { state: AppState; update: Update; times: DayTimes; today: string; start: number; onClose: () => void; onGo: (t: 'circle' | 'assistant') => void }) {
  const s = state.settings;
  const f = s.me === 'f';
  const she = f; // the helper is a sister for sisters
  const name = aiName(s);
  const [step, setStep] = useState(start); // 0 city, 1 habit, 2 circle, 3 final
  const [sub, setSub] = useState<'ask' | 'pick' | 'rough' | 'madhab' | 'set' | 'own' | 'acct'>('ask');
  // «Ты зарегистрирован» (06.12): a guest gets a 4th step «Сохрани аккаунт» before the final words.
  const total = authMe() ? 3 : 4;
  const [noAcct, setNoAcct] = useState(false);
  const [lines, setLines] = useState<Line[]>([]);
  const [busy, setBusy] = useState(false);
  const [added, setAdded] = useState<string[]>([]);
  const [own, setOwn] = useState({ t: '', a: 'fajr' as Anchor });
  const [nick, setNick] = useState<'' | 'ask' | 'ok'>('');
  const [mine, setMine] = useState('');
  const listRef = useRef<HTMLDivElement>(null);
  const prev = useRef({ place: s.place, lat: s.lat, lng: s.lng, madhab: s.madhab, placeBy: s.placeBy });

  useEffect(() => { listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' }); }, [lines, sub, step, nick]);

  // Before inviting anyone (24.12.2026): what «Круг» is and a nick, so friends can find the person there. «Позже» goes on.
  useEffect(() => {
    if (step !== 2 || nick) return;
    let live = true;
    // a slow connection must not hold the guide
    void Promise.race([nickMissing(), new Promise<boolean>((r) => setTimeout(() => r(false), 5000))]).then((x) => { if (!live) return; const ask = x && !nickRest(1); if (ask) track('nick', 'ask_onb'); setNick(ask ? 'ask' : 'ok'); });
    return () => { live = false; };
  }, [step]); // eslint-disable-line react-hooks/exhaustive-deps

  const say = (ai: boolean, node: React.ReactNode) => setLines((l) => [...l, { k: uid(), ai, node }]);
  const me = (t: string) => say(false, t);
  const next = (to: number) => { setOnb(String(to)); setStep(to); setSub('ask'); };

  // ── step 1: city and madhab
  // No Amsterdam for a new person: the city comes from the phone, or roughly from the internet, or from the list.
  const [guess, setGuess] = useState<Spot | null>(null); // the internet's rough guess, if any
  const [looking, setLooking] = useState(() => start === 0 && placeUnset(state));
  useEffect(() => {
    if (!looking) return;
    let alive = true;
    ipSpot().then((g) => {
      if (!alive) return;
      if (g) { setGuess(g); update((x) => (x.settings.placeBy ? x : { ...x, settings: { ...x.settings, place: g.name, lat: g.lat, lng: g.lng, placeBy: 'ip' } })); }
      setLooking(false);
    });
    return () => { alive = false; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const setPlace = (place: string, lat: number, lng: number, by: 'ip' | 'phone' | 'me') => {
    update((x) => ({ ...x, settings: { ...x.settings, place, lat, lng, placeBy: by } }));
    setSub('madhab');
  };
  const rough = s.placeBy === 'ip' ? { name: s.place, lat: s.lat, lng: s.lng } : guess;
  const locate = async () => {
    me(_t("📍 Определить по телефону"));
    setBusy(true);
    const r = await phoneSpot();
    if ('pos' in r) {
      const nm = await cityName(r.pos.lat, r.pos.lng);
      setBusy(false);
      setPlace(nm, r.pos.lat, r.pos.lng, 'phone');
      return;
    }
    // Ask the internet when we have nothing yet.
    const g = rough ?? (await ipSpot());
    setBusy(false);
    const why = r.err === 'denied'
      ? _t("Браузер не дал доступ к месту. Чтобы включить: нажми на значок слева от адреса сайта → Геолокация → Разрешить.")
      : r.err === 'off'
        ? _t("Телефон сейчас не может определить место. Проверь, включена ли геолокация в настройках телефона.")
        : _t("Этот браузер не умеет определять место.");
    if (g) {
      if (!rough) setGuess(g);
      say(true, <>{why}<br /><br />{_t("По интернету похоже, что ты в городе {0}. Это верно?", g.name)}</>);
      setSub('rough');
    } else {
      say(true, <>{why}<br /><br />{_t("Выбери город из списка, это займёт секунду.")}</>);
      setSub('pick');
    }
  };
  const madhab = (m: 'hanafi' | 'shafi', label: string, unsure = false) => {
    me(label);
    update((x) => ({ ...x, settings: { ...x.settings, madhab: m } }));
    if (unsure) say(true, _t("Поставлю как у большинства мазхабов. Поменять можно в Профиле → Время намаза."));
    setSub('set');
  };
  const undoCity = () => {
    const p = prev.current;
    update((x) => ({ ...x, settings: { ...x.settings, place: p.place, lat: p.lat, lng: p.lng, madhab: p.madhab, placeBy: p.placeBy } }));
    setLines((l) => l.slice(0, 0)); setSub('ask');
  };

  // ── step 2: first habit
  const addHabit = (action: string, min: string, anchor: Anchor) => {
    const h: Habit = { id: uid(), action, min: min || action, anchor, sphere: 'faith', status: 'active', createdAt: today };
    update((x) => ({ ...x, habits: [...x.habits, h] }));
    setAdded((a) => [...a, h.id]);
    me(`${action} ${ANCHOR_LABEL[anchor].after.toLowerCase()}`);
    say(true, <>
      {she ? _t("Хороший выбор. Добавила:") : _t("Хороший выбор. Добавил:")}
      <span className="onb-done"><b><Ic e="🌱" cls="lead" />{action}</b>{_t("Каждый день · {0}", ANCHOR_LABEL[anchor].after.toLowerCase())}
        <span className="onb-u"><button type="button" onClick={() => { update((x) => ({ ...x, habits: x.habits.filter((y) => y.id !== h.id) })); setAdded((a) => a.filter((y) => y !== h.id)); }}>{_t("Отменить")}</button></span></span>
      {_t("Отмечай её на «Сегодня» после намаза. Если совсем нет сил, хватит минимума: «{0}».", min || action)}
    </>);
    setSub('set');
  };

  const finish = onbDone;

  const city = s.place;
  /** The city is really known (the phone or the person chose it), not the default or a guess. */
  const known = !placeUnset(state) && s.placeBy !== 'ip';
  return (
    <div className="onb-sheet" role="dialog" aria-modal="true" aria-label={name}>
      <button type="button" className="onb-scrim" aria-label={_t("Закрыть")} onClick={onClose} />
      <div className="onb-box">
        <div className="onb-top"><AiFace s={s} size={40} /><span><b>{name}</b><small>{_t("Ответы ИИ, не фетва")}</small></span>
          {(step < 3 || sub === 'acct') && <em>{_t("Шаг {0} из {1}", step + 1, total)}</em>}
          <button type="button" className="onb-x" onClick={onClose} aria-label={_t("Закрыть")}>×</button></div>
        <div className="onb-list" ref={listRef}>
          {step === 0 && (looking
            ? <Ai s={s}>{_t("Где ты живёшь? Сейчас посмотрю…")}</Ai>
            : known
              ? <Ai s={s}>{_t("Где ты живёшь? Сейчас время намаза считается для города {0}.", city)}</Ai>
              : rough
                ? <Ai s={s}>{she ? _t("Похоже, ты в городе {0}: я определила это примерно, по интернету. Для точного времени намаза лучше определить место по телефону.", rough.name) : _t("Похоже, ты в городе {0}: я определил это примерно, по интернету. Для точного времени намаза лучше определить место по телефону.", rough.name)}</Ai>
                : <Ai s={s}>{_t("Где ты живёшь? От этого зависит время намаза. Определю место по телефону или выбери город сам.")}</Ai>)}
          {step === 1 && <Ai s={s}>{_t("Привычка держится, когда она маленькая и привязана к намазу. Что тебе ближе?")}</Ai>}
          {step === 2 && nick !== 'ok' && <Ai s={s}>{_t("Дальше Круг. Здесь ты переписываешься, звонишь и собираешь своих: семью, друзей, джамаат.")}</Ai>}
          {step === 2 && nick === 'ask' && <><Ai s={s}>{_t("Правило простое, как с @именем в Telegram:")} <b>{_t("у каждого свой ник.")}</b> {she ? _t("Номеров телефона здесь нет, поэтому без ника не получится позвонить и подруги тебя не найдут.") : _t("Номеров телефона здесь нет, поэтому без ника не получится позвонить и друзья тебя не найдут.")}</Ai><Ai s={s}>{she ? _t("Я уже подобрала свободный, а можно написать свой. Настоящее имя не обязательно:") : _t("Я уже подобрал свободный, а можно написать свой:")}</Ai></>}
          {step === 2 && nick === 'ask' && <div className="onb-nick"><NickPicker state={state} src="onb" later={_t("Позже")} onLater={() => { stepAnswer('nick', 'later'); setNick('ok'); }} onTaken={(n) => { setMine(n); setNick('ok'); }} /></div>}
          {step === 2 && nick === 'ok' && mine && <><div className="onb-me">@{mine}</div><Ai s={s}>{_t("МашаАллах, теперь ты @{0}. Поменять ник можно в Профиле.", mine)}</Ai></>}
          {step === 2 && nick === 'ok' && <Ai s={s}>{_t("Вместе держаться легче. В Круге близкие видят только итог дня и делают дуа друг за друга. Позовём кого-нибудь?")}</Ai>}
          {step === 3 && sub === 'acct' && <Ai s={s}>{_t("Приложение уже настроено: город, привычка, круг 🤍")}</Ai>}
          {step === 3 && sub === 'acct' && <Ai s={s}><b>{_t("Последний шаг, 10 секунд:")}</b> {_t("сохрани аккаунт. Тогда ты зарегистрирован, твой путь не потеряется, и войти можно с любого телефона.")}</Ai>}
          {step === 3 && sub !== 'acct' && <Ai s={s}>{_t("Всё готово, барак Аллаху фик 🤍")}<br /><br />{_t("Я всегда рядом: круглая кнопка внизу справа. Спрашивай, как что работает, или просто скажи, и я сделаю: «запиши, что я съел», «напомни в пятницу сделать дуа», «отметь Зухр».")}</Ai>}
          {step === 3 && noAcct && <Ai s={s}>{_t("Аккаунт можно сохранить в любой момент: нажми на свою фотографию наверху.")}</Ai>}
          {step === 3 && sub !== 'acct' && <Ai s={s}>{f ? <>{_t("И главное:")} <b>{_t("всё, что связано с жизнью мусульманки, здесь есть.")}</b></> : <>{_t("И главное:")} <b>{_t("всё, что связано с жизнью мусульманина, здесь есть.")}</b></>} {_t("Намаз, Коран, учёба, умра и поездки, халяльная еда, здоровье, садака, семья, дела. Просто спроси меня, и я покажу, где это и как пользоваться.")}</Ai>}

          {lines.map((l) => (l.ai ? <Ai key={l.k} s={s}>{l.node}</Ai> : <div key={l.k} className="onb-me">{l.node}</div>))}
          {busy && <Ai s={s}><span className="onb-dots"><i /><i /><i /></span></Ai>}

          {step === 0 && sub === 'ask' && !busy && !looking && <Chips>
            <button type="button" className="f" onClick={locate}><IcT t={_t("📍 Определить по телефону")} /></button>
            {(known || rough) && <button type="button" onClick={() => { const c = known ? city : rough!.name; me(_t("{0}, верно", c)); if (known) setSub('madhab'); else setPlace(rough!.name, rough!.lat, rough!.lng, 'me'); }}>{_t("{0}, верно", known ? city : rough!.name)}</button>}
            <button type="button" onClick={() => { me(known || rough ? _t("Другой город") : _t("Выбрать город")); setSub('pick'); }}>{known || rough ? _t("Другой город") : _t("Выбрать город")}</button>
          </Chips>}
          {step === 0 && sub === 'rough' && rough && <Chips>
            <button type="button" className="f" onClick={() => { me(_t("{0}, верно", rough.name)); setPlace(rough.name, rough.lat, rough.lng, 'me'); }}>{_t("{0}, верно", rough.name)}</button>
            <button type="button" onClick={() => { me(_t("Другой город")); setSub('pick'); }}>{_t("Другой город")}</button>
            <button type="button" onClick={locate}><IcT t={_t("📍 Попробовать ещё раз")} /></button>
          </Chips>}
          {step === 0 && sub === 'pick' && <Chips>
            <div className="onb-city"><CityPicker value={null} onPick={(p) => { me(p.name); setPlace(p.name, p.lat, p.lng, 'me'); }} /></div>
          </Chips>}
          {step === 0 && sub === 'madhab' && <>
            <Ai s={s}>{_t("А мазхаб? От него зависит время Асра.")}</Ai>
            <Chips>
              <button type="button" onClick={() => madhab('hanafi', _t("Ханафи"))}>{_t("Ханафи")}</button>
              <button type="button" onClick={() => madhab('shafi', _t("Шафии, маликии, ханбали"))}>{_t("Шафии, маликии, ханбали")}</button>
              <button type="button" onClick={() => madhab('shafi', _t("Не знаю"), true)}>{_t("Не знаю")}</button>
            </Chips>
          </>}
          {step === 0 && sub === 'set' && <>
            <Ai s={s}>{_t("Готово, машаАллах.")}
              <span className="onb-done"><b><IcT t={_t("🕌 Время намаза: {0}", s.place)} /></b>{_t("Сегодня Аср в {0}, Магриб в {1}", hhmm(times.asr), hhmm(times.maghrib))}
                <span className="onb-u"><button type="button" onClick={undoCity}>{_t("Отменить")}</button></span></span>
              {_t("Когда помолишься, нажми на намаз на «Сегодня», так он отмечается. Если время расходится с мечетью, поправь по минуте в Профиле.")}</Ai>
            <Chips><button type="button" className="f" onClick={() => { setLines([]); next(1); }}>{_t("Дальше →")}</button></Chips>
          </>}

          {step === 1 && sub === 'ask' && <Chips>
            {HABITS.map((h) => <button key={h.action} type="button" onClick={() => addHabit(h.action, h.min, h.anchor)}><Ic e={h.ic} cls="lead" />{h.action} {ANCHOR_LABEL[h.anchor].after.toLowerCase()}</button>)}
            <button type="button" onClick={() => setSub('own')}><IcT t={_t("✍️ Своё")} /></button>
            <button type="button" onClick={() => { finish(); startPath(update, today); onClose(); }}><IcT t={f ? _t("🌱 Я недавно приняла ислам") : _t("🌱 Я недавно принял ислам")} /></button>
          </Chips>}
          {step === 1 && sub === 'own' && <div className="onb-own">
            <input autoFocus value={own.t} onChange={(e) => setOwn({ ...own, t: e.target.value })} maxLength={80} placeholder={_t("Например, 10 минут арабского")} />
            <div className="onb-anc">{(['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'] as Anchor[]).map((a) => <button key={a} type="button" className={own.a === a ? 'on' : ''} onClick={() => setOwn({ ...own, a })}>{ANCHOR_LABEL[a].ru}</button>)}</div>
            <button type="button" className="onb-go" disabled={!own.t.trim()} onClick={() => { addHabit(own.t.trim(), '', own.a); setOwn({ t: '', a: 'fajr' }); }}>{_t("Добавить")}</button>
          </div>}
          {step === 1 && sub === 'set' && <Chips>
            <button type="button" className="f" disabled={!added.length} onClick={() => { setLines([]); next(2); }}>{_t("Дальше →")}</button>
            <button type="button" onClick={() => setSub('ask')}>{_t("Добавить ещё одну")}</button>
          </Chips>}

          {step === 2 && nick === 'ok' && sub === 'ask' && <Chips>
            <button type="button" className="f" onClick={async () => { me(_t("Отправить приглашение")); const r = await inviteFriend(); say(true, r === 'cancel' ? _t("Ничего страшного, позвать можно позже на вкладке «Круг».") : r === 'copied' ? _t("Ссылка скопирована, отправь её близкому в любом мессенджере.") : _t("Отправлено. Когда близкий войдёт, позови его в свой круг на вкладке «Круг».")); setSub('set'); }}>{_t("Отправить приглашение")}</button>
            <button type="button" onClick={() => { finish(); onGo('circle'); }}>{_t("Открыть Круг")}</button>
            <button type="button" onClick={() => { me(_t("Позже")); setSub('set'); }}>{_t("Позже")}</button>
          </Chips>}
          {step === 2 && sub === 'set' && <Chips><button type="button" className="f" onClick={() => { setLines([]); next(3); finish(); if (!authMe()) setSub('acct'); }}>{_t("Дальше →")}</button></Chips>}

          {step === 3 && sub === 'acct' && <div className="onb-acct">
            <button type="button" className="g-btn" onClick={() => { finish(); signInWithGoogle('onboard', false, LANG); }}><GoogleG />{_t("Продолжить с Google")}</button>
            <button type="button" className="onb-go wide" onClick={() => { finish(); onClose(); void askEmail('onboard'); }}>{_t("По почте (код в письме)")}</button>
            <button type="button" className="onb-skip" onClick={() => { setNoAcct(true); setSub('ask'); }}>{_t("Пока без аккаунта")}</button>
          </div>}

          {step === 3 && sub !== 'acct' && <Chips>
            {aiTopicChips(s).map((c) => <button key={c.label} type="button" onClick={() => { finish(); onClose(); askAssistant(c.ask); }}><IcT t={c.label} /></button>)}
          </Chips>}
          {step === 3 && sub !== 'acct' && <Chips>
            <button type="button" className="f" onClick={() => { finish(); onGo('assistant'); }}>{_t("Задать свой вопрос")}</button>
            <button type="button" onClick={() => { finish(); onClose(); }}>{_t("Готово")}</button>
          </Chips>}
        </div>
      </div>
    </div>
  );
}

function Ai({ s, children }: { s: AppState['settings']; children: React.ReactNode }) {
  return <div className="onb-row"><AiFace s={s} size={26} /><div className="onb-it">{children}</div></div>;
}
const Chips = ({ children }: { children: React.ReactNode }) => <div className="onb-chips">{children}</div>;
