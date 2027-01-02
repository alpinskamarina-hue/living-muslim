// «Ищут» v2 in Круг → Лента (mockup approved 10.12.2026, /mnt/project-files/seekers-v2/mockup.png; supabase/seek.sql):
// a board «Ищу · Могу помочь» with a reach (my circles / my city / all brothers or sisters), a quick add from the board,
// «Подсказать» (a card to a friend, a circle or WhatsApp), «Мои запросы» with «Нашёл ✓» and thanks, and the counter «нашли через Living Muslim».
import { useSec } from '../usage';
import { useEffect, useState } from 'react';
import { Ic, IcT } from './LIcon';
import { Ava } from './Nick';
import { ShareRow } from './ShareRow';
import { _t, _tj } from '../i18n';
import { plural } from '../dates';
import { cloudMe, myCircles, meRpc, openCircleChat, isDm, type CircleRef } from '../cloud';
import { dmPeople, type DmPerson } from '../dm';
import {
  INTENTS, SEEK_KINDS, faceOf, openPerson, seekFeed, seekMine, seekTip, seekNoteSeen, seekFound, setIntent, seekLink,
  type FeedItem, type IntentKind, type Scope, type Side, type SeekFeed, type SeekNote, type MineItem,
} from '../person';

const ago = (iso: string) => {
  const h = Math.floor((Date.now() - new Date(iso).getTime()) / 3600000);
  if (h < 1) return _t("только что");
  if (h < 24) return _tj("{0} ч", h);
  const d = Math.floor(h / 24);
  return d === 1 ? _t("вчера") : _tj("{0}  {1} назад", d, plural(d, _t("день"), _t("дня"), _t("дней")));
};
const SCOPE_KEY = 'lm.seekScope';
const savedScope = (): Scope => { try { const s = localStorage.getItem(SCOPE_KEY); return s === 'city' || s === 'all' ? s : 'circles'; } catch { return 'circles'; } };
export const seekNewCount = (f: SeekFeed | null) => (f ? f.items.filter((x) => Date.now() - Date.parse(x.updated) < 86400000).length + f.notes.length : 0);

/** Who else of my circles can see this request: sisters' to sisters, brothers' to brothers (work and business also to sisters). */
const canTipTo = (owner: FeedItem, p: DmPerson) => (owner.gender === 'f' ? p.gender === 'f' : p.gender !== 'f' || owner.kind === 'job' || owner.kind === 'biz');

/** The board. `initial` is the first load from the feed (so the badge and the board share one request). */
export function SeekBoard({ onBack, initial, sister, young, onData, only }: { /** «Работа»: only these topics */ only?: IntentKind[];  onBack?: () => void; initial?: SeekFeed | null; sister: boolean; young?: boolean; onData?: (d: SeekFeed) => void }) {
  useSec(only ? false : 'seekers');
  const [scope, setScopeV] = useState<Scope>(initial?.scope ?? savedScope());
  const [data, setData] = useState<SeekFeed | null>(initial ?? null);
  const [f, setF] = useState<IntentKind | ''>('');
  const [add, setAdd] = useState<null | { side: Side; kind?: IntentKind }>(null);
  const [tip, setTip] = useState<FeedItem | null>(null);
  const [mine, setMine] = useState(false);
  const [msg, setMsg] = useState('');
  const load = (sc = scope) => seekFeed(sc).then((d) => { if (d) { setData(d); onData?.(d); } });
  // the first paint uses what the feed already fetched; a fresh load follows, so tips and thanks are never stale
  useEffect(() => { load(scope); }, [scope]); // eslint-disable-line react-hooks/exhaustive-deps
  // back to the app after a while: tips, thanks and new requests come in
  useEffect(() => {
    let last = Date.now();
    const f = () => { if (document.visibilityState === 'visible' && Date.now() - last > 30000) { last = Date.now(); load(); } };
    document.addEventListener('visibilitychange', f); window.addEventListener('focus', f);
    return () => { document.removeEventListener('visibilitychange', f); window.removeEventListener('focus', f); };
  }, [scope]); // eslint-disable-line react-hooks/exhaustive-deps
  const setScope = (s: Scope) => { setScopeV(s); try { localStorage.setItem(SCOPE_KEY, s); } catch { /* */ } };
  const items = (data?.items ?? []).filter((x) => !only || only.includes(x.kind));
  const kinds = SEEK_KINDS.filter((k) => items.some((x) => x.kind === k));
  const shown = items.filter((x) => !f || x.kind === f);
  const matches = shown.filter((x) => x.match);
  const rest = shown.filter((x) => !x.match);
  const myHelp = (data?.mine ?? []).filter((i) => i.side === 'help');
  const circleOf = (code: string | null) => myCircles().find((c) => c.code === code)?.title;
  const noteSeen = async (n: SeekNote) => { await seekNoteSeen(n.id); setData((d) => (d ? { ...d, notes: d.notes.filter((x) => x.id !== n.id) } : d)); };
  const stats = data?.stats ?? {};
  const total = Object.values(stats).reduce((a, b) => a + b, 0);
  const statLine = SEEK_KINDS.filter((k) => stats[k]).map((k) => `${INTENTS[k].ic} ${stats[k]}`).join(' · ');
  if (mine) return <SeekMine onBack={() => { setMine(false); load(); }} onAdd={() => { setMine(false); setAdd({ side: 'seek' }); }} />;
  return (
    <div className={onBack ? 'page seekb-page' : 'seekb-page seekb-in'}>
      {onBack && <div className="pp-top"><button type="button" aria-label={_t("Назад")} onClick={onBack}><Ic e="←" /></button><b>{_t("Ищут")}</b></div>}
      <div className="seekb-me">
        <b>{only ? _t("Ищешь работу, работника или мастера?") : _t("Что ты ищешь или чем поможешь?")}</b>
        <small>{sister ? _t("Сёстры подскажут. Телефон и почту никто не видит.") : _t("Братья подскажут. Телефон и почту никто не видит.")}</small>
        <div className="seekb-me-row">
          <button type="button" onClick={() => setAdd({ side: 'seek' })}><IcT t={_t("＋ Ищу")} /></button>
          <button type="button" onClick={() => setAdd({ side: 'help' })}><IcT t={_t("🤝 Могу помочь")} /></button>
          {(data?.mine.length ?? 0) > 0 && <button type="button" className="seekb-me-mine" onClick={() => setMine(true)}>{_tj("Мои · {0}", data!.mine.length)} <em>›</em></button>}
        </div>
      </div>
      {msg && <p className="pp-msg">{msg}</p>}
      {(data?.notes ?? []).map((n) => (
        <div key={n.id} className={`seekb-note n-${n.kind}`}>
          <button type="button" className="seekb-note-who" onClick={() => openPerson(n.kind === 'tip' ? n.owner.uid : n.from.uid)}>
            <Ava pick={n.kind === 'tip' ? n.owner.avatar : n.from.avatar} color={n.kind === 'tip' ? n.owner.color : n.from.color} photo={n.kind === 'tip' ? n.owner.photo : n.from.photo} name={n.kind === 'tip' ? n.owner.name : n.from.name} size={40} />
            <span>
              {n.kind === 'tip'
                ? <b>{_tj("{0} подсказывает тебя: {1} {2}", n.from.name.split(' ')[0], n.owner.name.split(' ')[0], (n.req ? faceOf({ kind: n.ikind, mode: n.req.mode, side: n.req.side }).tag : INTENTS[n.ikind].label).toLowerCase())}</b>
                : <b>{_tj("{0} нашёл: {1}. Благодарит тебя!", n.from.name.split(' ')[0], n.title || INTENTS[n.ikind].label.toLowerCase())}</b>}
              {n.kind === 'tip' && n.req && <small>{[n.req.title, n.req.note].filter(Boolean).join(' · ')}</small>}
              {n.kind === 'thanks' && <small>{_t("Альхамдулиллях. В твоём профиле теперь значок «Помог найти».")}</small>}
            </span>
          </button>
          <div className="seekb-btns">
            {n.kind === 'tip' && <button type="button" className="seekb-go" onClick={() => { openPerson(n.owner.uid); noteSeen(n); }}>{_t("Помочь")}</button>}
            <button type="button" className="seekb-lite" onClick={() => noteSeen(n)}>{n.kind === 'tip' ? _t("Не могу") : _t("Хорошо")}</button>
          </div>
        </div>
      ))}
      <div className="seekb-scope" role="tablist" aria-label={_t("Кто виден")}>
        <button type="button" role="tab" aria-selected={scope === 'circles'} onClick={() => setScope('circles')}>{_t("Мои круги")}</button>
        <button type="button" role="tab" aria-selected={scope === 'city'} onClick={() => setScope('city')}>{data?.city || _t("Мой город")}</button>
        <button type="button" role="tab" aria-selected={scope === 'all'} onClick={() => setScope('all')}>{sister ? _t("Все сёстры") : _t("Все братья")}</button>
      </div>
      {scope === 'city' && data && !data.city && <p className="seekb-hint"><IcT t={_t("Укажи свой город в Профиль → «Что я ищу», чтобы видеть запросы рядом.")} /></p>}
      {kinds.length > 1 && (
        <div className="wa-filt seekb-kinds">
          <button type="button" aria-pressed={!f} onClick={() => setF('')}>{_t("Все")}</button>
          {kinds.map((k) => <button key={k} type="button" aria-pressed={f === k} onClick={() => setF(k)}>{INTENTS[k].ic} {INTENTS[k].label}</button>)}
        </div>
      )}
      {data === null && <p className="pp-load">{_t("Загружаю…")}</p>}
      {data && !items.length && (
        <p className="pp-empty seekb-empty">
          {scope === 'circles' ? _t("В твоих кругах пока никто ничего не ищет. Посмотри «{0}» или добавь своё: нажми «Ищу».", data.city || _t("Мой город"))
            : scope === 'city' ? _t("В твоём городе пока нет запросов. Будь первым: нажми «Ищу» или «Могу помочь».")
              : _t("Пока нет запросов. Будь первым: нажми «Ищу» или «Могу помочь».")}
        </p>
      )}
      {matches.length > 0 && (
        <div className="seekb-sec">
          <span>{_tj("Подходит тебе · {0}", matches.length)}</span>
          {myHelp.length > 0 && <small>{_tj("ты: «{0}»", myHelp.map((i) => i.title || INTENTS[i.kind].help?.tag || INTENTS[i.kind].label).join(', ').slice(0, 60))}</small>}
        </div>
      )}
      {matches.map((x) => <SeekCard key={`${x.uid}${x.kind}`} x={x} circle={circleOf(x.code)} match onTip={() => setTip(x)} />)}
      {matches.length > 0 && rest.length > 0 && <div className="seekb-sec"><span>{_t("Остальные")}</span></div>}
      {rest.map((x) => <SeekCard key={`${x.uid}${x.kind}`} x={x} circle={circleOf(x.code)} onTip={() => setTip(x)} />)}
      {total > 0 && (
        <div className="seekb-stat">
          <b><IcT t={_tj("🤝 Через Living Muslim нашли · {0}", total)} /></b>
          <small>{statLine}</small>
        </div>
      )}
      {add && <SeekAdd side={add.side} kind={add.kind ?? only?.[0]} young={young ?? data?.young ?? false} city={data?.city ?? ''} sister={sister} onClose={() => setAdd(null)}
        onDone={(t) => { setAdd(null); setMsg(t); setTimeout(() => setMsg(''), 6000); load(); }} />}
      {tip && <TipSheet x={tip} onClose={() => setTip(null)} onDone={(t) => { setTip(null); setMsg(t); setTimeout(() => setMsg(''), 6000); }} />}
    </div>
  );
}

function SeekCard({ x, circle, match, onTip }: { x: FeedItem; circle?: string; match?: boolean; onTip: () => void }) {
  const m = INTENTS[x.kind];
  const face = faceOf(x);
  const first = x.name.split(' ')[0];
  return (
    <div className={`seekb-card${match ? ' seekb-match' : ''}`}>
      <button type="button" className="seekb-top" onClick={() => openPerson(x.uid)}>
        <span className="if-av"><Ava pick={x.avatar} color={x.color} photo={x.photo} name={x.name} size={40} /><em><Ic e={m.ic} /></em></span>
        <span className="seekb-who">
          <b>{first}</b>
          <small>{[circle && _tj("круг «{0}»", circle), x.city, ago(x.updated), (x.resp ?? 0) > 0 && _tj("{0}  {1}", x.resp, plural(x.resp ?? 0, _t("откликнулся"), _t("откликнулись"), _t("откликнулись")))].filter(Boolean).join(' · ')}</small>
        </span>
      </button>
      <p className="seekb-body">
        <i className={`seekb-tag g-${m.cls}${x.side === 'help' ? ' seekb-tag-help' : ''}`}>{x.side === 'help' ? '🤝 ' : ''}{face.tag}</i>
        {[x.title, x.note].filter(Boolean).join(' · ')}
      </p>
      <div className="seekb-btns">
        <button type="button" className="seekb-go" disabled={x.asked} onClick={() => openPerson(x.uid)}>{x.asked ? _t("Ждём ответа") : face.btn}</button>
        {x.side !== 'help' && <button type="button" className="seekb-out" onClick={onTip}><IcT t={_t("↗ Подсказать")} /></button>}
      </div>
    </div>
  );
}

/** Quick add from the board: side, topic, one line, reach, length. Nikah is not here (it has its own section with a wali). */
export function SeekAdd({ side: side0, kind: kind0, young, city, sister, onClose, onDone }: { side: Side; kind?: IntentKind; young: boolean; city: string; sister: boolean; onClose: () => void; onDone: (msg: string) => void }) {
  const [side, setSide] = useState<Side>(side0);
  const [kind, setKind] = useState<IntentKind | ''>(kind0 ?? '');
  const [mode, setMode] = useState('');
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const [scope, setScope] = useState<Scope>(young ? 'circles' : city ? 'city' : 'circles');
  const [days, setDays] = useState(30);
  const [tell, setTell] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const m = kind ? INTENTS[kind] : null;
  const pick = (k: IntentKind) => { setKind(k); setMode(INTENTS[k].modes[0].id); };
  const ok = Boolean(kind) && title.trim().length >= 3;
  const save = async () => {
    if (!kind || busy) return;
    setBusy(true); setErr('');
    const r = await setIntent(kind, { mode: side === 'help' ? '' : mode || INTENTS[kind].modes[0].id, title: title.trim(), note: side === 'help' ? '' : note.trim(), vis: scope === 'all' ? 'all' : 'circles', side, scope, days });
    setBusy(false);
    if (r === 'young') { setErr(_t("Показать городу или всем можно с третьего дня в приложении. Пока выбери «Мои круги».")); return; }
    if (r === 'many') { setErr(_t("Не больше трёх запросов на город или на всех. Закрой один в «Мои запросы».")); return; }
    if (r !== 'ok') { setErr(_t("Не удалось сохранить.")); return; }
    if (tell && myCircles().some((c) => c.kind !== 'friends')) {
      const face = faceOf({ kind, mode, side });
      const body = `${face.tag.toLowerCase()}${title.trim() ? `: ${title.trim()}` : ''}${note.trim() && side !== 'help' ? `. ${note.trim()}` : ''}`.slice(0, 300);
      const ref = { t: 'in', k: kind, to: cloudMe()?.uid };
      await Promise.all(myCircles().filter((c) => c.kind !== 'friends' && !isDm(c.code)).map((c) => meRpc('lm_chat_send', { p_code: c.code, p_body: body, p_ref: ref, p_kind: 'event' }).catch(() => null)));
    }
    onDone(scope === 'circles' ? _t("Опубликовано. Твои круги увидят запрос.") : _t("Опубликовано. Твои круги видят сразу, остальные после короткой проверки (до 10 минут)."));
  };
  return (
    <>
      <div className="dim" onClick={onClose} />
      <div className="sheet seekb-sheet" role="dialog" aria-label={side === 'help' ? _t("Чем могу помочь") : _t("Новый запрос")}>
        <div className="grab" />
        <div className="sheet-head"><h3>{side === 'help' ? _t("Чем могу помочь") : _t("Новый запрос")}</h3><button type="button" className="link-btn" onClick={onClose}>{_t("Закрыть")}</button></div>
        <p className="seekb-h">{_t("Коротко и по делу. Отвечают только через чат приложения.")}</p>
        <div className="seekb-side" role="radiogroup">
          <button type="button" role="radio" aria-checked={side === 'seek'} onClick={() => setSide('seek')}><IcT t={_t("🔎 Ищу")} /></button>
          <button type="button" role="radio" aria-checked={side === 'help'} onClick={() => setSide('help')}><IcT t={_t("🤝 Могу помочь")} /></button>
        </div>
        <p className="seekb-lbl">{_t("Тема")}</p>
        <div className="sk-chips">{SEEK_KINDS.map((k) => <button key={k} type="button" aria-pressed={kind === k} onClick={() => pick(k)}>{INTENTS[k].ic} {INTENTS[k].label}</button>)}</div>
        {m && side === 'seek' && m.modes.length > 1 && <div className="sk-chips seekb-modes">{m.modes.map((x) => <button key={x.id} type="button" aria-pressed={mode === x.id} onClick={() => setMode(x.id)}>{x.label}</button>)}</div>}
        <p className="seekb-lbl">{side === 'help' ? _t("Чем именно") : _t("Что именно")}</p>
        <input value={title} maxLength={80} placeholder={m ? (side === 'help' ? m.help?.ph ?? m.ph : m.ph) : _t("Сначала выбери тему")} onChange={(e) => setTitle(e.target.value)} />
        {side === 'seek' && <input value={note} maxLength={140} placeholder={m?.ph2 ?? _t("Подробности, по желанию")} onChange={(e) => setNote(e.target.value)} />}
        <p className="seekb-lbl">{_t("Кто увидит")}</p>
        <div className="seekb-scope seekb-scope-in" role="radiogroup">
          <button type="button" role="radio" aria-checked={scope === 'circles'} onClick={() => setScope('circles')}>{_t("Мои круги")}</button>
          <button type="button" role="radio" aria-checked={scope === 'city'} disabled={young} onClick={() => setScope('city')}>{city || _t("Мой город")}</button>
          <button type="button" role="radio" aria-checked={scope === 'all'} disabled={young} onClick={() => setScope('all')}>{sister ? _t("Все сёстры") : _t("Все братья")}</button>
        </div>
        {young && <small className="seekb-fine">{_t("Город и всех можно выбрать с третьего дня в приложении.")}</small>}
        {!young && scope === 'city' && !city && <small className="seekb-fine">{_t("Город не указан: впиши его в Профиль → «Что я ищу», иначе увидят только круги.")}</small>}
        <p className="seekb-lbl">{_t("Сколько показывать")}</p>
        <div className="sk-chips">{[7, 30, 60].map((d) => <button key={d} type="button" aria-pressed={days === d} onClick={() => setDays(d)}>{_tj("{0}  {1}", d, plural(d, _t("день"), _t("дня"), _t("дней")))}</button>)}</div>
        <label className="sk-tell"><input type="checkbox" checked={tell} onChange={(e) => setTell(e.target.checked)} /><span>{_t("Сказать моим кругам в чате, чтобы подсказали")}</span></label>
        {err && <p className="pp-msg">{err}</p>}
        <button type="button" className="pri-btn seekb-pub" disabled={!ok || busy} onClick={save}>{busy ? _t("Сохраняю…") : _t("Опубликовать")}</button>
        <small className="seekb-fine"><IcT t={sister ? _t("🔒 Твой запрос видят только сёстры. Никах здесь не публикуется, он идёт через раздел «Никах» с вали.") : _t("🔒 Сёстры видят только сестёр, братья только братьев (кроме работы и бизнеса). Никах здесь не публикуется, он идёт через раздел «Никах» с вали.")} /></small>
      </div>
    </>
  );
}

/** «Подсказать»: a card to a person of my circles, into a circle's chat, or a link for WhatsApp and Telegram. */
function TipSheet({ x, onClose, onDone }: { x: FeedItem; onClose: () => void; onDone: (msg: string) => void }) {
  const [people, setPeople] = useState<DmPerson[] | null>(null);
  const [q, setQ] = useState('');
  const [to, setTo] = useState<{ uid?: string; code?: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => { dmPeople().then((l) => setPeople(l.filter((p) => p.uid !== x.uid && canTipTo(x, p)))); }, [x]);
  const s = q.trim().toLowerCase();
  const list = (people ?? []).filter((p) => !s || `${p.name} ${p.nick ?? ''} ${p.circle ?? ''}`.toLowerCase().includes(s)).slice(0, 40);
  const circles = myCircles().filter((c) => c.kind !== 'friends' && !isDm(c.code) && c.code !== x.code);
  const face = faceOf(x);
  const first = x.name.split(' ')[0];
  const text = _t("Ассаляму алейкум! В Living Muslim {0} {1}{2}. Может, ты знаешь, кто поможет?", first, face.tag.toLowerCase(), x.title ? `: ${x.title}` : '');
  const send = async () => {
    if (!to || busy) return;
    setBusy(true); setErr('');
    if (to.uid) {
      const r = await seekTip(x.uid, x.kind, to.uid);
      setBusy(false);
      if (r === 'ok') { onDone(_t("Отправлено. {0} увидит карточку в «Ищут».", people?.find((p) => p.uid === to.uid)?.name.split(' ')[0] ?? '')); return; }
      setErr(r === 'already' ? _t("Ты уже подсказал этому человеку.") : r === 'slow' ? _t("Сегодня уже 10 подсказок. Попробуй завтра.") : r === 'sister' || r === 'closed' ? _t("Этому человеку запрос показать нельзя.") : _t("Не получилось. Проверь интернет."));
      return;
    }
    if (to.code) {
      const body = `${first} ${face.tag.toLowerCase()}${x.title ? `: ${x.title}` : ''}${x.note ? `. ${x.note}` : ''}`.slice(0, 300);
      const ok = await meRpc('lm_chat_send', { p_code: to.code, p_body: body, p_ref: { t: 'in', k: x.kind, to: x.uid, tip: cloudMe()?.uid }, p_kind: 'event' }).then(() => true).catch(() => false);
      setBusy(false);
      if (ok) { const c = circles.find((c) => c.code === to.code) as CircleRef | undefined; onDone(_t("Карточка отправлена в круг «{0}».", c?.title ?? '')); if (c) setTimeout(() => openCircleChat(c), 400); return; }
      setErr(_t("Не получилось. Проверь интернет."));
    }
  };
  return (
    <>
      <div className="dim" onClick={onClose} />
      <div className="sheet seekb-sheet" role="dialog" aria-label={_t("Подсказать")}>
        <div className="grab" />
        <div className="sheet-head"><h3>{_tj("Кто может помочь {0}?", first)}</h3><button type="button" className="link-btn" onClick={onClose}>{_t("Закрыть")}</button></div>
        <p className="seekb-h">{INTENTS[x.kind].ic} {face.tag}{x.title ? `: ${x.title}` : ''}</p>
        <input value={q} placeholder={_t("🔍 Найти в моих кругах")} onChange={(e) => setQ(e.target.value)} />
        <div className="seekb-pick">
          {people === null && <p className="tiny">{_t("Загружаю…")}</p>}
          {people && !list.length && !circles.length && <p className="tiny">{_t("В твоих кругах пока некому подсказать. Поделись ссылкой ниже.")}</p>}
          {list.map((p) => (
            <button key={p.uid} type="button" className="seekb-row" aria-pressed={to?.uid === p.uid} onClick={() => setTo({ uid: p.uid })}>
              <Ava pick={p.avatar} color={p.color} photo={p.photo} name={p.name} size={34} />
              <span><b>{p.name}</b>{p.circle && <small>{p.circle}</small>}</span><em />
            </button>
          ))}
          {!s && circles.map((c) => (
            <button key={c.code} type="button" className="seekb-row" aria-pressed={to?.code === c.code} onClick={() => setTo({ code: c.code })}>
              <i className="seekb-crc"><Ic e="👥" /></i>
              <span><b>{_tj("Круг «{0}»", c.title)}</b><small>{_t("карточка в чат круга")}</small></span><em />
            </button>
          ))}
        </div>
        {err && <p className="pp-msg">{err}</p>}
        <button type="button" className="pri-btn seekb-pub" disabled={!to || busy} onClick={send}>
          {to?.uid ? _tj("Отправить {0}", people?.find((p) => p.uid === to.uid)?.name.split(' ')[0] ?? '') : to?.code ? _t("Отправить в круг") : _t("Выбери, кому")}
        </button>
        <p className="seekb-lbl">{_t("Или поделиться вне приложения")}</p>
        <ShareRow text={text} url={seekLink(x.uid)} compact />
        <small className="seekb-fine">{_t("Человек увидит карточку с кнопкой «Помочь», а {0} увидит, что ты подсказал. По ссылке открывается профиль без телефона и почты.", first)}</small>
      </div>
    </>
  );
}

/** «Мои запросы»: numbers, who wrote or tipped, «Нашёл ✓» with thanks, extend, remove. */
export function SeekMine({ onBack, onAdd }: { onBack: () => void; onAdd: () => void }) {
  const [list, setList] = useState<MineItem[] | null>(null);
  const [found, setFound] = useState<MineItem | null>(null);
  const [pick, setPick] = useState<string[]>([]);
  const [done, setDone] = useState<{ n: number; stats: Record<string, number> } | null>(null);
  const [busy, setBusy] = useState(false);
  const load = () => seekMine().then(setList);
  useEffect(() => { load(); }, []);
  const today = new Date().toISOString().slice(0, 10);
  const daysLeft = (until: string) => Math.max(0, Math.round((Date.parse(until) - Date.now()) / 86400000));
  const confirm = async () => {
    if (!found || busy) return;
    setBusy(true);
    const r = await seekFound(found.kind, pick);
    setBusy(false);
    if (r?.ok) { setDone({ n: r.thanked ?? 0, stats: r.stats ?? {} }); setFound(null); setPick([]); load(); }
  };
  const total = done ? Object.values(done.stats).reduce((a, b) => a + b, 0) : 0;
  return (
    <div className="seekb-page seekb-in">
      <div className="pp-top"><button type="button" aria-label={_t("Назад")} onClick={onBack}><Ic e="←" /></button><b>{_t("Мои запросы")}</b></div>
      {done && (
        <div className="seekb-card seekb-done">
          <b><IcT t={_t("☪ Альхамдулиллях! Запрос закрыт.")} /></b>
          <small>{done.n ? _tj("Мы сказали спасибо: {0}. У них в профиле значок «Помог найти».", done.n) : _t("Если кто-то помог вне приложения, это тоже баракят.")}</small>
          {total > 0 && <small>{_tj("Через Living Muslim уже нашли · {0}", total)}</small>}
          <div className="seekb-btns"><button type="button" className="seekb-lite" onClick={() => setDone(null)}>{_t("Хорошо")}</button></div>
        </div>
      )}
      {list === null && <p className="pp-load">{_t("Загружаю…")}</p>}
      {list && !list.length && !done && <p className="pp-empty seekb-empty">{_t("У тебя нет запросов.")} <button type="button" className="link-btn" onClick={onAdd}>{_t("Добавить")}</button></p>}
      {(list ?? []).map((i) => {
        const m = INTENTS[i.kind];
        const face = faceOf(i);
        const old = i.until < today;
        const tips = i.people.filter((p) => p.how === 'tip');
        const asks = i.people.filter((p) => p.how === 'ask');
        return (
          <div key={i.kind} className="seekb-card seekb-mycard">
            <div className="seekb-top">
              <i className={`sk-e e-${m.cls}`}><Ic e={m.ic} /></i>
              <span className="seekb-who">
                <b>{i.side === 'help' ? '🤝 ' : ''}{face.tag}{i.title ? `: ${i.title}` : ''}</b>
                <small>{[i.scope === 'all' ? _t("все") : i.scope === 'city' ? _t("мой город") : _t("мои круги"), old ? _t("срок вышел") : _tj("ещё {0}  {1}", daysLeft(i.until), plural(daysLeft(i.until), _t("день"), _t("дня"), _t("дней"))), i.hidden ? _t("скрыт после проверки") : i.scope !== 'circles' && !i.checked ? _t("на проверке") : ''].filter(Boolean).join(' · ')}</small>
              </span>
            </div>
            <div className="seekb-nums">
              <div><b>{i.views}</b><small>{_t("увидели")}</small></div>
              <div><b>{asks.length}</b><small>{_t("откликнулись")}</small></div>
              <div><b>{tips.length}</b><small>{_t("подсказали")}</small></div>
            </div>
            {i.people.length > 0 && <small className="seekb-people">{i.people.slice(0, 6).map((p) => `${p.how === 'ask' ? '💬' : '↗'} ${p.name.split(' ')[0]}${p.via ? _tj(" (подсказал {0})", p.via) : ''}`).join(' · ')}</small>}
            {found?.kind === i.kind ? (
              <div className="seekb-found">
                <b>{_t("Альхамдулиллях! Кто помог?")}</b>
                <small>{i.people.length ? _t("Отметь, и мы скажем им спасибо") : _t("Никто не писал через приложение, просто закроем запрос")}</small>
                {Array.from(new Map(i.people.map((p) => [p.uid, p])).values()).map((p) => (
                  <button key={p.uid} type="button" className="seekb-row" aria-pressed={pick.includes(p.uid)} onClick={() => setPick((l) => (l.includes(p.uid) ? l.filter((u) => u !== p.uid) : [...l, p.uid]))}>
                    <Ava pick={p.avatar} color={p.color} name={p.name} size={32} /><span><b>{p.name}</b>{p.how === 'tip' && <small>{_t("подсказал")}</small>}</span><em />
                  </button>
                ))}
                <div className="seekb-btns">
                  <button type="button" className="seekb-go" disabled={busy} onClick={confirm}>{pick.length ? _t("Сказать спасибо") : _t("Закрыть запрос")}</button>
                  <button type="button" className="seekb-lite" onClick={() => { setFound(null); setPick([]); }}>{_t("Отмена")}</button>
                </div>
              </div>
            ) : (
              <div className="seekb-btns">
                <button type="button" className="seekb-go" onClick={() => { setFound(i); setPick(i.people.map((p) => p.uid).filter((u, k, a) => a.indexOf(u) === k)); }}><IcT t={i.side === 'help' ? _t("Помог ✓") : _t("Нашёл ✓")} /></button>
                <button type="button" className="seekb-lite" onClick={async () => { await setIntent(i.kind, { mode: i.mode, title: i.title, note: i.note, vis: i.vis, side: i.side, scope: i.scope, days: 30 }); load(); }}>{_t("Продлить")}</button>
                <button type="button" className="seekb-lite" onClick={async () => { await setIntent(i.kind, null); load(); }}>{_t("Убрать")}</button>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
