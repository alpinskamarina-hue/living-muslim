// «Компании рядом» in «Работа» (mockup approved 01.01.2027): companies of the person's trade on Google Maps, one company with what
// to check and say, and a letter that asks whether people are needed. These are not vacancies, and every screen says so.
// Since 02.01.2027 the company's own site is read when one opens it (src/jobsSite.ts): its vacancies and its address, if it names them.
// By Google's terms nothing about a company is kept or sent anywhere: see src/jobsFirms.js and src/jobsNear.ts.
import { useEffect, useMemo, useState } from 'react';
import { LANG, _t, _tj } from '../i18n';
import { CAT, HOMES } from '../jobsRules';
import { CARD_DAY, FIRMS_DAY, KINDS, SAY, kindsOf, sayOf, talkOf } from '../jobsFirms';
import { canWrite, firmCard, firmsOf, mailOk, mapsUrl, wroteToday, type Near } from '../jobsNear';
import { help, mailLinks, type Answers, type Fail, type JobsMine } from '../jobs';
import { readingOf, seenSites, siteOf, sortJobs, type SiteJob, type SiteSays } from '../jobsSite';
import { openState, type FirmCard } from '../gmaps';
import { isIOS } from '../push';
import { copyText } from '../sentMark';
import { track } from '../usage';
import { GMap } from './GMap';
import { L, langName } from './JobCard';
import { Chips, Copy, LaterPaid, Me, Oops, ago } from './JobBits';

type Up = (p: Partial<JobsMine>) => void;
const country = (cc: string) => { const h = HOMES.find((x) => x[0] === cc); return h ? (LANG === 'en' ? h[2] : h[1]) : ''; };
/** «Роттердам · 25 км», «Роттердам · вся страна» or the country. */
export const whereText = (a: Answers) => (a.city ? `${a.city.name} · ${(a.km ?? 25) ? _tj("{0} км", a.km ?? 25) : _t("вся страна")}` : country(a.cc) || _t("Рядом"));
const kmText = (km: number) => (km < 1 ? _t("меньше 1 км") : _tj("{0} км", Math.round(km)));
/** Google asks for its name beside its data, untranslated. */
const Gm = () => <span translate="no">Google Maps</span>;
const Hours = ({ c }: { c: FirmCard }) => { const o = openState(c.hours); return o ? <>{o.open ? (o.at ? _tj("Открыто до {0}", o.at) : _t("Открыто круглосуточно")) : o.at ? _tj("Закрыто, откроется в {0}", o.at) : _t("Сейчас закрыто")}</> : null; };

export function FirmsTab({ a, m, kind, setKind, open, form }: { a: Answers; m: JobsMine; kind: string; setKind: (k: string) => void; open: (f: Near) => void; form: () => void }) {
  const kinds = useMemo(() => kindsOf(a.cats), [a.cats]), k = kinds.includes(kind) ? kind : kinds[0];
  const [l, setL] = useState<Near[] | 'limit' | 'net' | null>(null);
  const [n, setN] = useState(10);
  const [again, setAgain] = useState(0);
  const city = a.city, km = a.km ?? 25;
  useEffect(() => {
    if (!city) return undefined;
    let off = false; setL(null); setN(10);
    void firmsOf(k, a.cc, city, km).then((x) => { if (!off) setL(x); });
    return () => { off = true; };
  }, [k, a.cc, city?.lat, city?.lng, km, again]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!city) return <div className="jb-note"><p>{_t("Чтобы найти компании рядом, выбери город в анкете.")}</p><button type="button" className="jb-green" onClick={form}>{_t("Выбрать город")}</button></div>;
  const rows = Array.isArray(l) ? l.slice(0, n) : [], wrote = wroteToday(m), seen = seenSites();
  return (
    <>
      {l !== 'net' && l !== 'limit' && <GMap key={`${city.lat},${city.lng}`} me={city} center={city} height={225} fit={10} className="jb-map" pts={rows.map((f, i) => ({ id: f.gid, lat: f.lat, lng: f.lng, label: String(i + 1), kind: 'top' as const }))} onSel={(id) => { const f = rows.find((x) => x.gid === id); if (f) open(f); }} />}
      <Chips label={_t("Какие компании")} l={kinds.map((x) => [x, L(KINDS[x].n)])} on={(x) => x === k} tap={setKind} />
      {l === null && <p className="jb-wait" role="status">{_t("Ищу компании…")}</p>}
      {(l === 'net' || l === 'limit') && <div className="jb-note" role="alert"><p>{l === 'limit' ? _t("На сегодня поисков на карте хватит. Завтра можно снова, а сейчас открой тот же поиск на сайте Google.") : _t("Карта сейчас не открылась. Попробуй ещё раз или открой тот же поиск на сайте Google.")}</p>
        {l === 'net' && <button type="button" className="jb-green" onClick={() => setAgain(again + 1)}>{_t("Попробовать ещё раз")}</button>}<a className="tb-wh" href={mapsUrl(k, a.cc, city)} target="_blank" rel="noopener"><Gm /> ↗</a></div>}
      {Array.isArray(l) && !l.length && <p className="jb-note">{_t("Таких компаний рядом не нашли. Выбери другой вид или увеличь расстояние в анкете.")}</p>}
      {rows.length > 0 && <div className="jb-firms">{rows.map((f, i) => (
        <button key={f.gid} type="button" onClick={() => open(f)}><i>{i + 1}</i><span><b>{f.name}</b><small>{[f.kind, m.firms?.[f.gid] && _t("письмо уже было")].filter(Boolean).join(' · ')}</small>{seen[f.gid] && <small className={seen[f.gid].v.length ? 'jb-seek' : undefined}>{seen[f.gid].v.length ? _tj("Ищут: {0}", seen[f.gid].v.join(', ')) : _t("На сайте вакансий нет")}</small>}</span><em>{kmText(f.km)}</em></button>
      ))}</div>}
      {Array.isArray(l) && l.length > n && <button type="button" className="tb-wh" onClick={() => setN(n + 10)}>{_tj("Показать ещё · {0}", l.length - n)}</button>}
      <div className="jb-ver ask"><b>{_t("Это не вакансии")}</b><p>{_t("Компания подходит по профессии. Открой её: мы посмотрим её сайт и скажем, нужны ли люди.")}</p></div>
      <p className="tb-tiny">{_t("Данные о компаниях:")} <Gm />. {_tj("Расстояние от центра: {0}.", city.name)} {wrote > 0 && _tj("Сегодня написано писем: {0} из {1}.", wrote, FIRMS_DAY)}</p>
    </>
  );
}

/** What the letter takes over from the site: the address, the vacancy, the language of the page. */
export interface FromSite { mail: string; job?: SiteJob; l: string }

export function FirmView({ f, m, write }: { f: Near; m: JobsMine; write: (x?: FromSite) => void }) {
  const [c, setC] = useState<FirmCard | 'limit' | 'net' | null>(null);
  const [s, setS] = useState<SiteSays | Fail | null>(null);
  const [again, setAgain] = useState(0);
  useEffect(() => { let off = false; void firmCard(f.gid).then((x) => { if (!off) setC(x); }); return () => { off = true; }; }, [f.gid]);
  const ok = c && typeof c === 'object' ? c : null, cc = m.a?.cc ?? '', say = sayOf(cc), at = m.firms?.[f.gid], mine = SAY[LANG === 'en' ? 'en' : 'ru'][0], url = ok?.site ?? '';
  useEffect(() => { if (!url) return undefined; let off = false; setS(null); track('jobs', 'firm-read'); void siteOf(f.gid, url).then((x) => { if (!off) setS(x); }); return () => { off = true; }; }, [f.gid, url, again]);
  const page = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(f.name)}&query_place_id=${encodeURIComponent(f.gid)}`;
  const says = s && typeof s === 'object' ? s : null, cats = m.a?.cats ?? [], jobs = sortJobs(says?.v ?? [], cats), fit = jobs.find((j) => cats.includes(j.c)), read = says?.st === 'ok', wait = Boolean(url) && s === null;
  const take = (job?: SiteJob) => write(says ? { mail: says.m, l: says.l, job } : undefined);
  const gold = (k: string) => <button type="button" className={k} onClick={() => take(fit)}>{_t("Написать с помощником")}</button>;
  const phone = ok?.phone ? <a className={read || !url || wait ? 'tb-wh' : 'tb-gold'} href={`tel:${ok.phone.replace(/[^\d+]/g, '')}`} onClick={() => track('jobs', 'firm-call')}>{_t("Позвонить")}</a> : null;
  const site = url ? <a className="tb-wh" href={url} target="_blank" rel="noopener nofollow" onClick={() => track('jobs', 'firm-site')}>{_t("Сайт ↗")}</a> : null;
  const failed = Boolean(url) && !wait && !read, callFirst = failed && Boolean(phone);
  return (
    <>
      <h1 className="tb-h1">{f.name}</h1>
      <p className="jb-under">{[f.kind, kmText(f.km)].filter(Boolean).join(' · ')}{ok && <><br /><Hours c={ok} /></>}</p>
      {at && <p className="jb-note">{_tj("Письмо этой компании уже было: {0}. Второе не нужно, лучше позвони.", ago(at / 1000))}</p>}
      {wait && <div className="tb-card jb-read" role="status"><b>{_t("Смотрю сайт компании…")}</b><p>{_t("Ищу вакансии и почту. Обычно это несколько секунд, ждать не обязательно.")}</p></div>}
      {read && jobs.length > 0 && <>
        <div className="jb-ver"><b>{_t("На сайте ищут людей")}</b><p>{_tj("Проверено сегодня в {0}", new Date(says.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }))}</p></div>
        <div className="jb-sites">{jobs.map((j) => <button key={j.o} type="button" onClick={() => take(j)}><span><b>{j.t}</b>{j.s && <small>{j.s}</small>}<small className="pay">{j.p || _t("Оплата не указана")}</small>{cats.includes(j.c) && <em>{_t("Твоя профессия")}</em>}</span><i aria-hidden="true">›</i></button>)}</div></>}
      {read && !jobs.length && <div className="jb-ver ask"><b>{says.u ? _t("Раздел о работе есть, а вакансий мы не увидели") : _t("Вакансий на сайте не нашли")}</b><p>{says.u ? _t("Открой его: список может показываться только в браузере.") : _t("Но спросить можно. Вежливо и один раз.")}</p>{says.u && <a className="tb-wh" href={says.u} target="_blank" rel="noopener nofollow">{_t("Открыть раздел ↗")}</a>}</div>}
      {failed && <div className="jb-ver ask"><b>{s === 'signin' ? _t("Войди, и мы сами посмотрим сайт") : says?.st === 'social' ? _t("Своего сайта нет, только страница в соцсети") : s === 'limit' ? _t("На сегодня сайтов хватит") : _t("Сайт прочитать не получилось")}</b><p>{says?.st === 'social' ? _t("Вакансии там бывают в закреплённых записях. Спросить можно сообщением или по телефону.") : _tj("Раздел «{0}» или «{1}»: там пишут о работе. Почту ищи в «Contact».", say.w[0], say.w[1])}</p>{s === 'net' && <button type="button" className="tb-wh" onClick={() => setAgain(again + 1)}>{_t("Попробовать ещё раз")}</button>}</div>}
      {c === 'limit' && <div className="jb-ver ask"><b>{_t("На сегодня компаний хватит")}</b><p>{_tj("В день открываем не больше {0}. Завтра можно снова, а эту посмотри на карте Google.", CARD_DAY)}</p></div>}
      {ok && !url && <div className="jb-ver ask"><b>{_t("Вакансия не объявлена")}</b><p>{_t("Но спросить можно. Вежливо и один раз.")}</p></div>}
      {s === 'signin' && <Oops f="signin" />}
      {read && says.m && <div className="tb-card jb-to"><p><span>{_t("Почта")}</span><b translate="no">{says.m}</b></p>{says.mu && <a href={says.mu} target="_blank" rel="noopener nofollow">{_t("Страница, где она указана ↗")}</a>}</div>}
      {read && !says.m && <p className="jb-note">{_t("Почты на сайте не нашли. Можно позвонить или написать через форму на сайте.")}</p>}
      {callFirst ? phone : gold('tb-gold')}
      {c === null && <p className="tb-tiny" role="status">{_t("Открываю сайт и телефон…")}</p>}
      {(site || phone) && <div className="tb-r2">{site}{callFirst ? gold('tb-wh') : phone}</div>}
      {read && jobs.length > 0 && <p className="tb-tiny">{_t("Сайт читает программа и может ошибиться. Перед письмом загляни на него: вакансию могли уже закрыть.")}</p>}
      {c !== null && !ok?.site && !ok?.phone && <p className="jb-note">{ok ? _t("Сайта и телефона у этой компании на карте нет.") : c === 'net' ? _t("Сайт и телефон сейчас не открылись.") : ''} <a href={page} target="_blank" rel="noopener"><Gm /> ↗</a></p>}
      <div className="jb-ask jb-plain"><span><b>{_t("Что сказать по телефону")}</b><small lang={say.l} dir="auto">«{say.t}»</small>{say.t !== mine && <small>{mine}</small>}</span><Copy text={say.t} cls="jb-mini" /></div>
      <p className="tb-tiny">{_t("Данные о компании:")} <a href={page} target="_blank" rel="noopener"><Gm /></a></p>
    </>
  );
}

export function AskView({ f, m, up, toCv, from }: { f: Near; m: JobsMine; up: Up; toCv: () => void; from?: FromSite }) {
  const a = m.a, vac = from?.job, own = talkOf(a?.cc ?? ''), langs = vac && own.includes(from.l) ? [from.l, ...own.filter((x) => x !== from.l)] : own, city = a?.city?.name ?? '', job = (a?.cats ?? []).slice(0, 2).map((c) => CAT[c].n[1]).join(', ') || a?.words || '';
  const keyOf = (x: string) => [x, city, job, ...(vac ? [vac.o] : [])].join('|');
  const [to, setTo] = useState(() => langs.find((x) => m.ask?.k === keyOf(x)) ?? langs[0]);
  const k = keyOf(to), ask = m.ask?.k === k ? m.ask : null;
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [bad, setBad] = useState<Fail | null>(null);
  const [edit, setEdit] = useState(false);
  const [mail, setMail] = useState(from?.mail ?? ''); // from the company's site, read for the person or typed by them; not kept
  // the letter was begun before the site was read: its address comes here by itself
  useEffect(() => { if (from) return undefined; let off = false; void readingOf(f.gid)?.then((x) => { if (!off && typeof x === 'object' && x.m) setMail((v) => v || x.m); }); return () => { off = true; }; }, [f.gid, from]);
  const [cv, setCv] = useState(false);
  const [opened, setOpened] = useState(false);
  const make = async (mood = '') => {
    setBusy(true); setBad(null); track('jobs', 'ask');
    const r = await help('ask', { me: [m.me, m.cv].filter(Boolean).join('\n'), langs: a?.langs, to, job, city, mood, ...(vac ? { vac: vac.o, vacs: vac.s } : {}), prev: mood && ask ? ask.text : undefined });
    setBusy(false);
    if (typeof r === 'object') { setNote(r.note); setEdit(false); up({ ask: { k, su: r.subject, text: r.letter, gl: r.gloss } }); } else setBad(r);
  };
  const name = (m.name ?? '').trim(), signed = (s: string) => (name ? s.replace(/\[name\]/gi, name) : s), text = ask ? signed(ask.text) : '', noName = /\[name\]/i.test(ask?.text ?? '');
  const body = cv && m.cv ? `${text}\n\n---\n\n${m.cv}` : text, good = mailOk(mail), can = canWrite(m, f.gid), go = ask && good && !(noName && !name) && can ? mailLinks(mail.trim(), ask.su, body, navigator.userAgent, isIOS()) : null;
  const sent = () => { track('jobs', 'ask-mail'); setOpened(true); if (go?.long) void copyText(body); up({ firms: Object.fromEntries([[f.gid, Date.now()] as [string, number], ...Object.entries(m.firms ?? {}).filter((x) => x[0] !== f.gid).sort((x, y) => y[1] - x[1])].slice(0, 300)) }); };
  return (
    <>
      <h1 className="tb-h1">{_t("Письмо")}</h1>
      <p className="jb-under">{f.name}{vac && <><br />{_tj("Вакансия: {0}", vac.t)}</>}</p>
      {langs.length > 1 && <><div className="tb-lbl">{_t("На каком языке")}</div><Chips label={_t("На каком языке")} l={langs.map((x) => [x, langName(x)])} on={(x) => x === to} tap={(x) => { if (!busy) { setTo(x); setEdit(false); setNote(''); setBad(null); } }} /></>}
      {!ask && <><Me m={m} up={up} /><button type="button" className="tb-gold" disabled={busy || m.me.trim().length < 15} onClick={() => make()}>{busy ? _t("Пишу…") : _t("Написать письмо")}</button></>}
      {bad && <Oops f={bad} />}
      {ask && (
        <>
          {note && <p className="jb-note">{note}</p>}
          {noName && <label className="jb-name">{_t("Имя и фамилия в письме")}<input type="text" autoComplete="name" maxLength={60} value={m.name ?? ''} onChange={(e) => up({ name: e.target.value })} /></label>}
          <label className="jb-name">{_t("Кому")}<input type="email" inputMode="email" autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={120} placeholder={_t("Вставь почту с сайта компании")} value={mail} onChange={(e) => setMail(e.target.value)} /></label>
          {edit ? <><label className="jb-name">{_t("Тема письма")}<input type="text" maxLength={140} lang={to} value={ask.su} onChange={(e) => up({ ask: { ...ask, su: e.target.value } })} /></label><textarea className="jb-cv" rows={12} value={text} aria-label={_t("Письмо")} lang={to} dir="auto" onChange={(e) => up({ ask: { ...ask, text: e.target.value } })} /></>
            : <><div className="tb-card jb-to"><p><span>{_t("Тема письма")}</span><b lang={to}>{ask.su}</b></p></div><div className="tb-card jb-letter" lang={to} dir="auto">{text}</div></>}
          {ask.gl && <p className="jb-note"><b>{_t("О чём письмо:")}</b> {signed(ask.gl)}</p>}
          <div className="jb-qr"><button type="button" disabled={busy} onClick={() => make('short')}>{_t("Короче")}</button><button type="button" disabled={busy} onClick={() => make('warm')}>{_t("Теплее")}</button></div>
          {busy && <p className="tb-tiny" role="status">{_t("Пишу…")}</p>}
          <div className="tb-r2"><button type="button" className="tb-wh" aria-pressed={edit} onClick={() => setEdit(!edit)}>{edit ? _t("Готово") : _t("Исправить")}</button><Copy text={text} /></div>
          {m.cv ? <label className="jb-tick jb-addcv"><input type="checkbox" checked={cv} onChange={(e) => setCv(e.target.checked)} /><span>{_t("Добавить резюме под письмом")}</span></label> : <button type="button" className="tb-wh" onClick={toCv}>{_t("Собрать резюме")}</button>}
          {!can ? <p className="jb-note">{_tj("Сегодня уже {0} писем, на сегодня хватит. Завтра можно снова.", FIRMS_DAY)}</p>
            : go ? <><a className="tb-gold" href={go.gmail} {...(go.gmail.startsWith('https:') ? { target: '_blank', rel: 'noopener' } : {})} onClick={sent}>{_t("Отправить через Gmail")}</a><a className="tb-wh" href={go.other} onClick={sent}>{_t("Открыть в другой почте")}</a></>
              : <p className="jb-note">{!good ? (mail.trim() ? _t("Проверь почту: в ней ошибка.") : _t("Почта компании есть на её сайте, обычно внизу страницы. Вставь её в поле «Кому».")) : _t("Впиши имя и фамилию выше, и письмо можно отправлять.")}</p>}
          {go?.long && <p className="jb-note">{_t("Письмо длинное и само в почту не поместится. Мы скопируем текст: вставь его в открывшееся письмо.")}</p>}
          <p className="tb-tiny">{opened && _t("Gmail не открылся? Нажми «Открыть в другой почте».")} {_tj("Письмо уйдёт с твоего ящика, и ответ придёт тебе. Не больше {0} компаний в день, чтобы это не стало спамом.", FIRMS_DAY)}</p>
        </>
      )}
      <LaterPaid />
    </>
  );
}
