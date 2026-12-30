// «Работа» (mockup approved by Ильгиз 30.12.2026, /mnt/project-files/jobs/): honest vacancies and freelance orders from platforms
// that allow showing them. The form, the pick of the day, one ad with what it says about prayer and hours, freelance, «Свои»
// (the board «Ищут»), an ad of one's own to check, a letter, a CV and a rehearsal. Rules and professions: src/jobsRules.js.
// The same component inside the app («Сервисы») and on /jobs; the answers of the form stay on the phone (src/jobs.ts).
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { AppState } from '../types';
import { LANG, _t, _tj } from '../i18n';
import { ASK_PRAY, CAT, CATS, DOUBT_N, HIDE_N, HOMES, LANDS, LANGS, SRC, catsOf, judge, type Job, type P2 } from '../jobsRules';
import { askList, blank, failText, help, landsOf, loadAll, pick, readJobs, saveJobs, suits, type Answers, type Check, type Cv, type Fail, type Feed, type Hidden, type How, type JobsMine, type Lett, type Prep, type Say, type Tr } from '../jobs';
import { listen, sttAvailable, type Listening } from '../speech';
import { signInUrl } from '../auth';
import { openSignIn } from '../emailAsk';
import { isSister } from '../sisters';
import { savedGender } from '../openCircles';
import { cloudMe } from '../cloud';
import { SeekAdd, SeekBoard } from './SeekBoard';
import { copyText } from '../sentMark';
import { track } from '../usage';

const L = (x: P2) => x[LANG === 'en' ? 1 : 0];
const pre = () => (LANG === 'en' ? '/en' : '');
export const jobsLead = () => _t("Вакансии и фриланс без харама и обмана: от сантехника до дизайнера. Поиск бесплатный.");

/** Line icons, 24×24. */
const P: Record<string, string> = {
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM16 16l5 5', globe: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c5 5 5 13 0 18M12 3c-5 5-5 13 0 18', two: 'M8 5a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM17 7a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5zM2 20c0-4 2-6 6-6s6 2 6 6M16 15c4 0 6 2 6 5',
  doc: 'M6 3h9l4 4v14H6zM9 11h7M9 15h7', save: 'M6 3h12v18l-6-5-6 5z', mic: 'M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM6 11a6 6 0 0 0 12 0M12 17v4', ask: 'M4 5h16v11H10l-5 4v-4H4zM9.500 9a2.500 2.500 0 1 1 3 2.400V13', pen: 'M4 20l1-5L16 4l4 4L9 19zM14 6l4 4', paste: 'M8 4h8v4H8zM6 6H5v15h14V6h-1M9 12h6M9 16h6',
};
const Li = ({ k, s = 20 }: { k: string; s?: number }) => <svg className="jb-li" width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={P[k]} /></svg>;

const CUR: Record<string, string> = { USD: '$', EUR: '€', GBP: '£', SEK: 'kr', NOK: 'kr', PLN: 'zł', RUB: '₽' };
const fmt = (n: number) => n.toLocaleString(LANG === 'en' ? 'en-US' : 'ru-RU').replace(/\u00a0/g, ' ');
function pay(j: Job): string {
  if (!j.sal) return j.salt || '';
  const { a, b, cur, per } = j.sal, c = CUR[cur] ?? cur, x = a && b && a !== b ? `${fmt(a)}–${fmt(b)}` : fmt(a || b);
  return `${x} ${c}${per ? ` ${{ hour: _t("в час"), day: _t("в день"), month: _t("в месяц"), year: _t("в год") }[per]}` : ''}`;
}
function ago(at: number): string {
  const d = Math.floor((Date.now() - at * 1000) / 864e5);
  return d < 1 ? _t("сегодня") : d === 1 ? _t("вчера") : _tj("{0} дн. назад", d);
}
const isLocal = (j: { s: string }) => SRC[j.s].where !== 'remote';
const placeOf = (j: Job) => {
  const l = j.g.split(', ');
  return [isLocal(j) ? [j.g, L(LANDS[SRC[j.s].where])].filter(Boolean).join(', ') : _t("Удалённо"), !isLocal(j) && (!j.g || /worldwide|anywhere/i.test(j.g) ? _t("любая страна") : l.length > 3 ? _tj("{0} стран", l.length) : j.g),
    j.ty === 'contract' ? _t("заказ или контракт") : j.ty === 'part' ? _t("неполный день") : ''].filter(Boolean).join(' · ');
};
/** A Swedish or Norwegian ad is named by its profession in the person's language, the original stands under it. */
/** Adzuna asks for its name on every ad, at least 116×23 px, with a link to its site in that country. */
const isAz = (s: string) => s.startsWith('az_');
const AzMark = ({ s }: { s: string }) => (isAz(s) ? <a className="jb-az" href={SRC[s].home} target="_blank" rel="noopener">Adzuna</a> : null);
const nameOf = (j: Job): [string, string] => (j.l !== 'en' && CAT[j.cat[0]] ? [L(CAT[j.cat[0]].n), j.t] : [j.t, '']);

function Chips({ l, on, tap, label }: { l: [string, string][]; on: (k: string) => boolean; tap: (k: string) => void; label: string }) {
  return <div className="jb-qr" role="group" aria-label={label}>{l.map(([k, n]) => <button key={k} type="button" aria-pressed={on(k)} onClick={() => tap(k)}>{n}</button>)}</div>;
}

/** A field that can be spoken into. */
function Say2({ v, set, rows = 3, ph, label, lang }: { v: string; set: (s: string) => void; rows?: number; ph: string; label: string; lang?: string }) {
  const [rec, setRec] = useState<Listening | null>(null);
  const [no, setNo] = useState(false);
  const live = useRef<Listening | null>(null), put = useRef(set);
  put.current = set;
  useEffect(() => () => live.current?.abort(), []);
  const talk = () => {
    if (rec) { rec.stop(); return; }
    const base = v ? `${v.trimEnd()} ` : '';
    const x = listen(lang ?? (LANG === 'en' ? 'en-US' : 'ru-RU'), (s) => put.current(base + s), (s, e) => { live.current = null; setRec(null); if (e) setNo(true); else if (s) put.current((base + s).trim()); });
    live.current = x; setRec(x); setNo(false);
  };
  return (
    <div className="jb-say">
      {rows > 1 ? <textarea rows={rows} maxLength={6000} value={v} placeholder={rec ? _t("Слушаю… говори") : ph} aria-label={label} onChange={(e) => set(e.target.value)} />
        : <input type="text" maxLength={200} value={v} placeholder={rec ? _t("Слушаю… говори") : ph} aria-label={label} onChange={(e) => set(e.target.value)} />}
      {sttAvailable() && <button type="button" className={rec ? 'on' : ''} aria-label={rec ? _t("Остановить запись") : _t("Сказать голосом")} onClick={talk}><Li k="mic" /></button>}
      {no && <small>{_t("Нет доступа к микрофону.")}</small>}
    </div>
  );
}

const Oops = ({ f }: { f: Fail }) => <p className="jb-note" role="alert">{failText(f)}{f === 'signin' && <> <a href={signInUrl} onClick={openSignIn}>{_t("Войти")}</a></>}</p>;
const LaterPaid = () => <p className="tb-tiny">{_t("Помощник с письмами станет платным. Пока бесплатно, потому что идёт развитие. Поиск работы бесплатен всегда.")}</p>;
function Copy({ text, cls = 'jb-green' }: { text: string; cls?: string }) {
  const [ok, setOk] = useState(false);
  return <button type="button" className={cls} onClick={() => { void copyText(text).then((y) => { setOk(Boolean(y)); setTimeout(() => setOk(false), 2500); }); }}>{ok ? _t("Скопировано ✓") : _t("Скопировать")}</button>;
}

// ───── the form ─────
function Form({ a0, sister, done }: { a0: Answers | null; sister: boolean; done: (a: Answers) => void }) {
  const [a, setA] = useState<Answers>(a0 ?? blank());
  const [all, setAll] = useState(false);
  const up = (p: Partial<Answers>) => setA((x) => ({ ...x, ...p }));
  const flip = <T,>(l: T[], k: T) => (l.includes(k) ? l.filter((x) => x !== k) : [...l, k]);
  // the country by the internet address, once and only if nothing is chosen
  useEffect(() => { if (a.cc) return; fetch('/api/hit?ip=1').then((r) => (r.ok ? r.json() : null)).then((j) => { const c = String(j?.country || '').toLowerCase(); if (HOMES.some((h) => h[0] === c)) setA((x) => (x.cc ? x : { ...x, cc: c })); }).catch(() => {}); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const tapCat = (k: string) => setA((x) => { const cats = flip(x.cats, k); return { ...x, cats, how: CAT[k].hand && cats.includes(k) && !x.how.includes('near') ? [...x.how, 'near'] : x.how }; });
  const say = (t: string) => setA((x) => { const f = catsOf(t).filter((c) => !x.cats.includes(c)); return { ...x, words: t, cats: [...x.cats, ...f], how: f.some((c) => CAT[c].hand) && !x.how.includes('near') ? [...x.how, 'near'] : x.how }; });
  const names = (hand: boolean): [string, string][] => CATS.filter((c) => !!c.hand === hand && (all || a.cats.includes(c.id) || CATS.filter((y) => !!y.hand === hand).indexOf(c) < 6)).map((c) => [c.id, L(c.n)]);
  const ready = a.how.length > 0 && (a.cats.length > 0 || a.words.trim().length > 2);
  return (
    <>
      <h1 className="tb-h1">{_t("Что ищешь?")}</h1>
      <div className="tb-lbl">{_t("Как хочешь работать")}</div>
      <Chips label={_t("Как хочешь работать")} l={[['near', _t("На месте")], ['remote', _t("Удалённо")], ['free', _t("Фриланс")]]} on={(k) => a.how.includes(k as How)} tap={(k) => up({ how: flip(a.how, k as How) })} />
      <div className="tb-lbl">{_t("Что умеешь")}</div>
      <Say2 rows={1} v={a.words} set={say} ph={_t("Например: сантехник, варю")} label={_t("Что умеешь")} />
      <p className="jb-sub">{_t("Руками")}</p>
      <Chips label={_t("Руками")} l={names(true)} on={(k) => a.cats.includes(k)} tap={tapCat} />
      <p className="jb-sub">{_t("За компьютером и с людьми")}</p>
      <Chips label={_t("За компьютером и с людьми")} l={names(false)} on={(k) => a.cats.includes(k)} tap={tapCat} />
      {!all && <button type="button" className="link-btn jb-more" onClick={() => setAll(true)}>{_t("Показать все профессии")}</button>}
      <div className="tb-lbl">{_t("Где живёшь")}</div>
      <select className="jb-sel" value={a.cc} aria-label={_t("Где живёшь")} onChange={(e) => up({ cc: e.target.value })}><option value="">{_t("Выбери страну")}</option>{HOMES.map(([k, ru, en]) => <option key={k} value={k}>{LANG === 'en' ? en : ru}</option>)}</select>
      {a.how.includes('near') && <label className="jb-chk"><input type="checkbox" checked={a.move} onChange={(e) => up({ move: e.target.checked })} /><span>{_t("Можно переехать ради работы")}</span></label>}
      <div className="tb-lbl">{_t("Языки")}</div>
      <Chips label={_t("Языки")} l={LANGS.filter(([k], i) => all || i < 6 || a.langs.includes(k)).map(([k, ru, en]) => [k, LANG === 'en' ? en : ru])} on={(k) => a.langs.includes(k)} tap={(k) => up({ langs: flip(a.langs, k) })} />
      <div className="tb-lbl">{_t("Что важно")}</div>
      <Chips label={_t("Что важно")} l={[['pray', _t("Успевать намаз")], ['juma', _t("Свободна джума")], ['part', _t("Неполный день")], ...(sister ? [['hijab', _t("Можно в хиджабе")] as [string, string]] : [])]} on={(k) => Boolean(a[k as 'pray'])} tap={(k) => up({ [k]: !a[k as 'pray'] })} />
      <button type="button" className="tb-gold" disabled={!ready} onClick={() => done(a)}>{_t("Показать работу")}</button>
      <p className="tb-tiny">{ready ? _t("Ответы остаются на этом телефоне. Входить не нужно.") : _t("Выбери, как хочешь работать, и хотя бы одну профессию.")}</p>
    </>
  );
}

// ───── letters, the CV, the rehearsal, the check ─────
type Ad = { id?: string; t: string; c: string; x: string; l?: string };
function Me({ m, up }: { m: JobsMine; up: (p: Partial<JobsMine>) => void }) {
  return (
    <>
      <div className="tb-lbl">{_t("Расскажи о себе")}</div>
      <Say2 rows={5} v={m.me} set={(me) => up({ me })} ph={_t("Например: 6 лет сантехник, делал отопление в домах, есть права B, говорю по-русски и немного по-английски")} label={_t("Расскажи о себе")} />
      <p className="tb-tiny">{_t("Помощник берёт только то, что здесь написано, и ничего не придумывает. Текст хранится на этом телефоне.")}</p>
    </>
  );
}
const adOf = (ad: Ad) => ({ id: ad.id, t: ad.t, c: ad.c, x: ad.x });

function LetterView({ ad, m, up, go }: { ad: Ad; m: JobsMine; up: (p: Partial<JobsMine>) => void; go: (v: View) => void }) {
  const [out, setOut] = useState<Lett | Fail | null>(null);
  const [busy, setBusy] = useState(false);
  const make = async (mood = '') => {
    setBusy(true); track('jobs', 'letter');
    const r = await help('letter', { ad: adOf(ad), me: [m.me, m.cv].filter(Boolean).join('\n'), langs: m.a?.langs, mood, prev: mood && out && typeof out === 'object' ? out.letter : undefined });
    setBusy(false);
    if (typeof r === 'object') { setOut(r); up({ letters: [{ t: ad.t, c: ad.c, text: r.letter, at: Date.now() }, ...m.letters.filter((x) => x.t !== ad.t || x.c !== ad.c)].slice(0, 20) }); } else setOut((o) => (o && typeof o === 'object' ? o : r));
  };
  const ok = out && typeof out === 'object' ? out : null;
  return (
    <>
      <h1 className="tb-h1">{_t("Письмо")}</h1>
      <p className="jb-under">{[ad.t, ad.c].filter(Boolean).join(' · ')}</p>
      {!ok && <><Me m={m} up={up} /><button type="button" className="tb-gold" disabled={busy || m.me.trim().length < 15} onClick={() => make()}>{busy ? _t("Пишу…") : _t("Написать письмо")}</button></>}
      {typeof out === 'string' && <Oops f={out} />}
      {ok && (
        <>
          <p className="jb-note">{ok.note}</p>
          <div className="tb-card jb-letter">{ok.letter}</div>
          {ok.gloss && <p className="jb-note"><b>{_t("О чём письмо:")}</b> {ok.gloss}</p>}
          <div className="jb-qr"><button type="button" disabled={busy} onClick={() => make('short')}>{_t("Короче")}</button><button type="button" disabled={busy} onClick={() => make('warm')}>{_t("Теплее")}</button><button type="button" disabled={busy} onClick={() => make('pray')}>{_t("Спросить о намазе")}</button></div>
          {busy && <p className="tb-tiny" role="status">{_t("Пишу…")}</p>}
          <div className="tb-r2"><Copy text={ok.letter} /><button type="button" className="tb-wh" onClick={() => go({ v: 'prep', ad })}>{_t("Репетиция")}</button></div>
          <p className="tb-tiny">{_t("Прочитай перед отправкой. Отправить нужно на сайте вакансии.")}</p>
        </>
      )}
      <LaterPaid />
    </>
  );
}

function PrepView({ ad, m, up }: { ad: Ad; m: JobsMine; up: (p: Partial<JobsMine>) => void }) {
  const [out, setOut] = useState<Prep | Fail | null>(null);
  const [busy, setBusy] = useState(false);
  const [i, setI] = useState(0);
  const [ans, setAns] = useState('');
  const [fix, setFix] = useState<Say | Fail | null>(null);
  const voice = ad.l === 'sv' ? 'sv-SE' : ad.l === 'no' ? 'nb-NO' : ad.l === 'nl' ? 'nl-NL' : ad.l === 'de' ? 'de-DE' : /[а-яё]{4}/i.test(ad.x) ? 'ru-RU' : 'en-US';
  const start = async () => { setBusy(true); setOut(await help('prep', { ad: adOf(ad), me: [m.me, m.cv].filter(Boolean).join('\n'), langs: m.a?.langs })); setBusy(false); setI(0); };
  const ok = out && typeof out === 'object' && out.q?.length ? out : null, q = ok?.q[i];
  const send = async () => { if (!q) return; setBusy(true); setFix(await help('say', { ad: adOf(ad), me: m.me, langs: m.a?.langs, q: q.q, a: ans })); setBusy(false); };
  return (
    <>
      <h1 className="tb-h1">{_t("Репетиция")}</h1>
      <p className="jb-under">{[ad.t, ad.c].filter(Boolean).join(' · ')}</p>
      {!ok && <><Me m={m} up={up} /><button type="button" className="tb-gold" disabled={busy} onClick={start}>{busy ? _t("Готовлю вопросы…") : _t("Начать репетицию")}</button>{typeof out === 'string' && <Oops f={out} />}</>}
      {ok && q && (
        <>
          <div className="tb-lbl">{_tj("Вопрос {0} из {1}", i + 1, ok.q.length)}</div>
          <div className="tb-card"><p className="tb-q">{q.q}</p>{q.tr && <small className="tb-r">{q.tr}</small>}</div>
          <p className="jb-note"><b>{_t("Что сказать:")}</b> {q.tip}</p>
          <Say2 rows={4} v={ans} set={setAns} lang={voice} ph={_t("Ответь как на встрече: напиши или скажи")} label={_t("Твой ответ")} />
          <button type="button" className="jb-green" disabled={busy || ans.trim().length < 3} onClick={send}>{busy ? _t("Слушаю внимательно…") : _t("Проверить ответ")}</button>
          {typeof fix === 'string' && <Oops f={fix} />}
          {fix && typeof fix === 'object' && <div className="tb-card jb-list"><p><b>{_t("Хорошо:")}</b> {fix.good}</p><p><b>{_t("Поправь:")}</b> {fix.fix}</p><p><b>{_t("Можно так:")}</b> {fix.better}</p></div>}
          {i + 1 < ok.q.length ? <button type="button" className="tb-wh" onClick={() => { setI(i + 1); setAns(''); setFix(null); }}>{_t("Следующий вопрос")}</button> : <p className="jb-note">{_t("Это был последний вопрос. Пусть Аллах облегчит тебе встречу.")}</p>}
        </>
      )}
      <LaterPaid />
    </>
  );
}

function CvView({ m, up }: { m: JobsMine; up: (p: Partial<JobsMine>) => void }) {
  const [busy, setBusy] = useState(false);
  const [to, setTo] = useState('en');
  const [out, setOut] = useState<Cv | Fail | null>(null);
  const make = async () => { setBusy(true); track('jobs', 'cv'); const r = await help('cv', { me: m.me, langs: m.a?.langs, to }); setBusy(false); setOut(r); if (typeof r === 'object') up({ cv: r.cv }); };
  return (
    <>
      <h1 className="tb-h1">{_t("Резюме")}</h1>
      <Me m={m} up={up} />
      <div className="tb-lbl">{_t("На каком языке")}</div>
      <Chips label={_t("На каком языке")} l={[['en', _t("Английский")], ['ru', _t("Русский")], ['nl', _t("Нидерландский")], ['de', _t("Немецкий")], ['sv', _t("Шведский")], ['no', _t("Норвежский")]]} on={(k) => to === k} tap={setTo} />
      <button type="button" className="tb-gold" disabled={busy || m.me.trim().length < 20} onClick={make}>{busy ? _t("Собираю…") : m.cv ? _t("Собрать заново") : _t("Собрать резюме")}</button>
      {typeof out === 'string' && <Oops f={out} />}
      {out && typeof out === 'object' && out.miss.length > 0 && <div className="jb-note"><b>{_t("Допиши о себе, и станет сильнее:")}</b><ul>{out.miss.map((x) => <li key={x}>{x}</li>)}</ul></div>}
      {m.cv && <><textarea className="jb-cv" rows={14} value={m.cv} aria-label={_t("Резюме")} onChange={(e) => up({ cv: e.target.value })} /><Copy text={m.cv} /></>}
      <LaterPaid />
    </>
  );
}

function CheckView({ m, up, go, sister }: { sister: boolean;  m: JobsMine; up: (p: Partial<JobsMine>) => void; go: (v: View) => void }) {
  const [x, setX] = useState('');
  const [busy, setBusy] = useState(false);
  const [out, setOut] = useState<Check | Fail | null>(null);
  const quick = useMemo(() => (x.trim().length > 30 ? judge(x.slice(0, 200), x) : null), [x]);
  const run = async () => { setBusy(true); track('jobs', 'check'); setOut(await help('check', { ad: { t: '', c: '', x } })); setBusy(false); };
  const ok = out && typeof out === 'object' ? out : null;
  const ad: Ad = { t: ok?.title ?? '', c: '', x };
  const near = () => { const f = ok ? catsOf(`${ok.skill} ${ok.title}`) : []; if (!f.length) { go({ v: 'form' }); return; } up({ a: { ...(m.a ?? blank()), cats: f, words: '', how: f.some((c) => CAT[c].hand) ? ['near', 'remote', 'free'] : ['remote', 'free'] } }); go({ v: 'main', tab: 'pick' }); };
  const verdict = (k: 'ok' | 'ask' | 'no', t: [string, string, string], why: string) => <div className={`jb-ver ${k}`}><b>{k === 'ok' ? t[0] : k === 'ask' ? t[1] : t[2]}</b><p>{why}</p></div>;
  return (
    <>
      <h1 className="tb-h1">{sister ? _t("Нашла сама?") : _t("Нашёл сам?")}</h1>
      <p className="jb-under">{_t("Вакансия из LinkedIn, Telegram или от знакомого. Вставь её текст, проверим.")}</p>
      <div className="jb-say"><textarea rows={7} maxLength={8000} value={x} placeholder={_t("Вставь сюда текст вакансии")} aria-label={_t("Текст вакансии")} onChange={(e) => { setX(e.target.value); setOut(null); }} /></div>
      {quick && !ok && (quick.hide || quick.doubt.length > 0) && <div className={`jb-ver ${quick.hide ? 'no' : 'ask'}`}><b>{quick.hide ? _t("Сразу видно") : _t("Есть вопрос")}</b><p>{quick.hide ? _tj("В тексте есть: {0}.", L(HIDE_N[quick.hide])) : quick.doubt.map((d) => L(DOUBT_N[d])).join('. ')}</p></div>}
      {!ok && <button type="button" className="tb-gold" disabled={busy || x.trim().length < 30} onClick={run}>{busy ? _t("Читаю…") : _t("Проверить вакансию")}</button>}
      {typeof out === 'string' && <Oops f={out} />}
      {ok && (
        <>
          <h2 className="tb-h2">{ok.title}</h2>
          {verdict(ok.halal, [_t("В самой работе вопросов не видно"), _t("Есть вопрос"), _t("Похоже, работа с запретным")], ok.halal_why)}
          {verdict(ok.scam, [_t("Обмана не видно"), _t("Проверь перед откликом"), _t("Похоже на обман")], ok.scam_why)}
          {ok.says.length > 0 && <><div className="tb-lbl">{_t("Что сказано об условиях")}</div><div className="tb-card jb-list"><ul>{ok.says.map((s) => <li key={s}>{s}</li>)}</ul></div></>}
          {ok.ask.length > 0 && <><div className="tb-lbl">{_t("О чём спросить")}</div><div className="tb-card jb-list"><ul>{ok.ask.map((s) => <li key={s}>{s}</li>)}</ul></div></>}
          <div className="tb-list">
            <button type="button" className="tb-row" onClick={near}><i className="tb-ri"><Li k="search" /></i><span>{_t("Найти похожие")}</span><em>›</em></button>
            {ok.scam !== 'no' && ok.halal !== 'no' && <><button type="button" className="tb-row" onClick={() => go({ v: 'letter', ad })}><i className="tb-ri"><Li k="pen" /></i><span>{_t("Написать письмо")}</span><em>›</em></button>
              <button type="button" className="tb-row" onClick={() => go({ v: 'prep', ad })}><i className="tb-ri"><Li k="mic" /></i><span>{_t("Подготовиться к разговору")}</span><em>›</em></button></>}
          </div>
        </>
      )}
      <div className="jb-ask"><Li k="ask" s={22} /><span><b>{_t("Это подсказка, а не фетва")}</b><small>{_t("Спорное решает тот, кто знает.")}</small></span></div>
      <LaterPaid />
    </>
  );
}

// ───── one ad ─────
function AdView({ j, m, up, go, sister }: { j: Job; m: JobsMine; up: (p: Partial<JobsMine>) => void; go: (v: View) => void; sister: boolean }) {
  const [tr, setTr] = useState<Tr | Fail | null>(null);
  const [busy, setBusy] = useState(false);
  const [name, orig] = nameOf(j), p = pay(j), far = !j.x;
  const ad: Ad = { id: j.id, t: j.t, c: j.c, x: j.x, l: j.l };
  const not: [string, string] = far ? ['wk', _t("На сайте")] : ['wk', _t("Не сказано")];
  const line = (yes: boolean | undefined, t: string) => <p><span className={`jb-gd ${yes ? '' : not[0]}`}>{yes ? _t("Да") : not[1]}</span><span>{t}</span></p>;
  const tl = async () => { setBusy(true); setTr(await help('tr', { ad: adOf(ad) })); setBusy(false); };
  const phrase = ASK_PRAY[j.l] ?? ASK_PRAY.en, mine = ASK_PRAY[LANG === 'en' ? 'en' : 'ru'];
  const sent = m.sent[j.id], local = isLocal(j), home = m.a?.cc === SRC[j.s].where;
  return (
    <>
      <h1 className="tb-h1">{name}</h1>
      <p className="jb-under">{orig && <><i lang={j.l}>{orig}</i><br /></>}{[j.c, placeOf(j)].filter(Boolean).join(' · ')}{p && <b>{p}</b>}</p>
      <div className="tb-card jb-ck">
        <p><span className={`jb-gd ${far || j.d.length ? 'wk' : ''}`}>{far ? _t("На сайте") : j.d.length ? _t("Спроси") : _t("Проверено")}</span><span>{far ? _t("Площадка даёт только название. Прочитай на сайте, чем занимается компания") : j.d.length ? j.d.map((d) => L(DOUBT_N[d])).join('. ') : _t("Алкоголя, азартных игр, процентов и признаков обмана в тексте не нашли")}</span></p>
        {line(j.f.flex, _t("Гибкий график"))}
        {line(j.f.pray, _t("Можно ли отойти на намаз"))}
        {m.a?.juma && line(false, _t("Свободна ли пятница днём"))}
        {(sister || m.a?.hijab) && line(j.f.hijab, _t("Можно ли в хиджабе"))}
      </div>
      {!j.f.pray && <div className="jb-ask"><Li k="ask" s={22} /><span><b>{_t("Как спросить о намазе")}</b><small lang={j.l}>«{phrase}»</small>{phrase !== mine && <small>{mine}</small>}</span><Copy text={phrase} cls="jb-mini" /></div>}
      {j.x && !(tr && typeof tr === 'object') && <><div className="tb-lbl">{_t("Начало объявления")}</div><div className="tb-card jb-x" lang={j.l}>{j.x}</div></>}
      {tr && typeof tr === 'object' && <div className="tb-card jb-list"><b>{tr.title}</b><p>{tr.what}</p>{tr.need.length > 0 && <><b>{_t("Нужно")}</b><ul>{tr.need.map((x) => <li key={x}>{x}</li>)}</ul></>}{tr.give.length > 0 && <><b>{_t("Предлагают")}</b><ul>{tr.give.map((x) => <li key={x}>{x}</li>)}</ul></>}{tr.how && <p>{tr.how}</p>}</div>}
      {typeof tr === 'string' && <Oops f={tr} />}
      {(LANG !== 'en' || j.l !== 'en') && !(tr && typeof tr === 'object') && <button type="button" className="tb-wh" disabled={busy} onClick={tl}>{busy ? _t("Читаю…") : _t("Перевести и объяснить")}</button>}
      {local && !home && <p className="jb-note">{SRC[j.s].where === 'gb' ? _t("Работа в Великобритании: разрешение на работу обычно нужно и гражданам ЕС. Спроси работодателя, помогает ли он с ним. За визу и место вперёд не плати.") : _tj("Работа в другой стране: {0}. Гражданам ЕС отдельное разрешение обычно не нужно, остальным нужно. Спроси работодателя, помогает ли он с ним. За визу и место вперёд не плати.", L(LANDS[SRC[j.s].where]))}</p>}
      <div className="tb-r2"><button type="button" className="tb-wh" onClick={() => go({ v: 'letter', ad })}>{_t("Написать письмо")}</button><button type="button" className="tb-wh" onClick={() => go({ v: 'prep', ad })}>{_t("Подготовиться")}</button></div>
      <a className="tb-gold" href={j.u} target="_blank" rel="noopener" onClick={() => { track('jobs', 'apply'); up({ sent: { ...m.sent, [j.id]: Date.now() }, saved: m.saved.some((x) => x.id === j.id) ? m.saved : [j, ...m.saved].slice(0, 60) }); }}>{_t("Откликнуться на сайте ↗")}</a>
      {sent && <p className="tb-tiny">{_tj("Эту вакансию здесь уже открывали: {0}. Она лежит в «Моё».", ago(sent / 1000))}</p>}
      <p className="tb-tiny">{_t("Источник:")} <a href={j.u} target="_blank" rel="noopener">{SRC[j.s].n}</a>. {_t("Полный текст и отклик у них.")} {j.at > 0 && _tj("Опубликовано: {0}.", ago(j.at))} {j.ex > 0 && _tj("Открыто до {0}.", new Date(j.ex * 1000).toLocaleDateString(LANG === 'en' ? 'en-GB' : 'ru-RU', { day: 'numeric', month: 'long' }))}</p>
      <AzMark s={j.s} />
      <button type="button" className="link-btn jb-more" onClick={() => { up({ gone: [j.id, ...m.gone].slice(0, 300), saved: m.saved.filter((x) => x.id !== j.id) }); go({ v: 'back' }); }}>{_t("Больше не показывать")}</button>
    </>
  );
}

type Tab = 'pick' | 'free' | 'own' | 'mine';
type View = { v: 'form' | 'check' | 'cv' | 'back' } | { v: 'main'; tab: Tab } | { v: 'ad'; j: Job } | { v: 'letter' | 'prep'; ad: Ad } | { v: 'hid'; l: Hidden[] };

export function JobsApp({ back, onExit, state }: { back?: string; onExit?: () => void; state?: AppState }) {
  const [m, setM] = useState<JobsMine>(readJobs);
  const [st, setSt] = useState<View[]>(() => [m.a ? { v: 'main', tab: 'pick' } : { v: 'form' }]);
  const [f, setF] = useState<Feed | null | undefined>(undefined);
  const [n, setN] = useState({ pick: 8, free: 8 });
  const [again, setAgain] = useState(0);
  const [svc, setSvc] = useState(false);
  const cur = st[st.length - 1];
  const ys = useRef<number[]>([]);
  const top = useRef<HTMLDivElement>(null);
  const seen = useRef(m.last);
  const sister = state ? isSister(state) : savedGender() === 'f';
  const up = (p: Partial<JobsMine>) => setM((x) => { const y = { ...x, ...p }; saveJobs(y); return y; });
  useEffect(() => { track('jobs', 'home'); up({ last: Math.floor(Date.now() / 1000) }); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const key = m.a ? askList(m.a).join('|') : '';
  useEffect(() => {
    if (!m.a) return undefined;
    let off = false;
    setF(undefined);
    void loadAll(m.a).then((x) => { if (!off) setF(x); });
    return () => { off = true; };
  }, [key, again]); // eslint-disable-line react-hooks/exhaustive-deps
  const show = () => { if (onExit) window.scrollTo(0, 0); else top.current?.scrollIntoView({ block: 'start' }); };
  const pop = () => { if (st.length < 2) { onExit?.(); return; } const y = ys.current.pop() ?? 0; setSt((l) => l.slice(0, -1)); setTimeout(() => window.scrollTo(0, y), 0); };
  const go = (v: View) => {
    if (v.v === 'back') { pop(); return; }
    if (v.v === 'main') { ys.current = []; setSt([v]); } else { ys.current.push(window.scrollY); setSt((l) => [...l, v]); }
    setTimeout(show, 0);
  };
  const a = m.a;
  const picks = useMemo(() => (a && f ? pick(f.rows, a, m) : []), [f, a, m.gone]); // eslint-disable-line react-hooks/exhaustive-deps
  const free = useMemo(() => (a && f ? pick(f.rows, { ...a, how: [...new Set<How>([...a.how, 'free'])] }, m, true) : []), [f, a, m.gone]); // eslint-disable-line react-hooks/exhaustive-deps
  const hid = useMemo(() => (a && f ? f.hid.filter((h) => suits(h, a)) : []), [f, a]);
  const has = (j: Job) => m.saved.some((x) => x.id === j.id);
  const keep = (j: Job) => up({ saved: has(j) ? m.saved.filter((x) => x.id !== j.id) : [j, ...m.saved].slice(0, 60) });

  const card = (j: Job) => {
    const [name, orig] = nameOf(j), p = pay(j), c = a?.cats.find((x) => j.cat.includes(x));
    return (
      <div key={j.id} className="tb-card jb-card">
        <div className="jb-body"><button type="button" className="jb-open" onClick={() => go({ v: 'ad', j })}>
          <b>{name}</b>
          {orig && <small lang={j.l}>{orig}</small>}
          <small>{[j.c, placeOf(j)].filter(Boolean).join(' · ')}</small>
          <strong className={p ? undefined : 'none'}>{p || _t("Оплата не указана")}</strong>
          <span className="jb-tags">
            {c && <i className="jb-gd">{_tj("Подходит: {0}", L(CAT[c].n).toLowerCase())}</i>}
            {j.f.pray && <i className="jb-gd">{_t("Есть где помолиться")}</i>}
            {j.f.hijab && sister && <i className="jb-gd">{_t("Можно в хиджабе")}</i>}
            {j.f.flex && <i className="jb-gd">{_t("Гибкий график")}</i>}
            {j.d.length > 0 && <i className="jb-gd wk">{_t("Есть вопрос")}</i>}
            {a?.pray && !j.f.pray && !j.f.flex && <i className="jb-gd wk">{_t("О намазе не сказано")}</i>}
          </span>
          <small className="jb-from">{!isAz(j.s) && `${SRC[j.s].n} · `}{ago(j.at)}{seen.current > 0 && j.at > seen.current && <em>{_t("новое")}</em>}{m.sent[j.id] && <em>{_t("уже смотрели")}</em>}</small>
          </button><AzMark s={j.s} /></div>
        <button type="button" className={`tb-save${has(j) ? ' on' : ''}`} aria-pressed={has(j)} aria-label={has(j) ? _t("Убрать из сохранённого") : _t("Сохранить")} onClick={() => keep(j)}><Li k="save" /></button>
      </div>
    );
  };
  const list = (l: Job[], k: 'pick' | 'free') => <>{l.slice(0, n[k]).map(card)}{l.length > n[k] && <button type="button" className="tb-wh" onClick={() => setN({ ...n, [k]: n[k] + 12 })}>{l.some((j) => isAz(j.s)) ? _t("Показать ещё") : _tj("Показать ещё · {0}", l.length - n[k])}</button>}</>;
  const wait = f === undefined ? <p className="jb-wait" role="status">{_t("Собираю свежие вакансии…")}</p> : f === null ? <div className="jb-note" role="alert">{_t("Площадки сейчас не отвечают. Проверь интернет или попробуй через минуту.")} <button type="button" className="link-btn" onClick={() => setAgain(again + 1)}>{_t("Попробовать ещё раз")}</button></div> : null;
  // work near home exists only where a platform lets us: say it, and offer what there is
  const nearNo = a && a.how.includes('near') && !landsOf(a).length;
  const handOnly = a && a.cats.length > 0 && a.cats.every((c) => CAT[c]?.hand);
  const homeN = a ? HOMES.find((h) => h[0] === a.cc) : undefined;

  let body: ReactNode;
  if (cur.v === 'form') body = <Form a0={a} sister={sister} done={(x) => { up({ a: x }); setN({ pick: 8, free: 8 }); go({ v: 'main', tab: 'pick' }); }} />;
  else if (cur.v === 'check') body = <CheckView m={m} up={up} go={go} sister={sister} />;
  else if (cur.v === 'cv') body = <CvView m={m} up={up} />;
  else if (cur.v === 'letter') body = <LetterView ad={cur.ad} m={m} up={up} go={go} />;
  else if (cur.v === 'prep') body = <PrepView ad={cur.ad} m={m} up={up} />;
  else if (cur.v === 'ad') body = <AdView j={cur.j} m={m} up={up} go={go} sister={sister} />;
  else if (cur.v === 'hid') {
    body = (
      <>
        <h1 className="tb-h1">{_t("Что мы скрыли")}</h1>
        <p className="jb-under">{_t("Показываем причину, чтобы нас можно было проверить.")}</p>
        {cur.l.map((h) => <div key={h.id} className="tb-card jb-card"><div className="jb-open"><b>{h.t}</b><small>{h.c}</small><span className="jb-tags"><i className="jb-gd no">{L(HIDE_N[h.h])}</i></span>{isAz(h.s) ? <AzMark s={h.s} /> : <small className="jb-from">{SRC[h.s].n}</small>}</div></div>)}
        <p className="tb-tiny">{_t("Проверяет программа по словам в объявлении, она может ошибиться. Это подсказка, а не фетва.")}</p>
      </>
    );
  } else if (cur.v === 'main') {
    const T: [Tab, string, string][] = [['pick', 'search', _t("Подборка")], ['free', 'globe', _t("Фриланс")], ['own', 'two', _t("Свои")], ['mine', 'doc', _t("Моё")]];
    const tab = cur.tab;
    body = (
      <>
        <div className="jb-nav" role="tablist" aria-label={_t("Работа")}>{T.map(([k, ic, t]) => <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => go({ v: 'main', tab: k })}><Li k={ic} s={21} />{t}</button>)}</div>
        {tab === 'pick' && a && (
          <>
            <h1 className="tb-h1">{f ? (picks.length ? (picks.some((j) => isAz(j.s)) ? _t("Для тебя") : _tj("Для тебя · {0}", picks.length)) : _t("Пока ничего нет")) : _t("Для тебя")}<button type="button" className="link-btn jb-edit" onClick={() => go({ v: 'form' })}>{_t("Анкета")}</button></h1>
            {nearNo && <div className="jb-note"><p>{homeN && a.cc !== 'xx' ? _tj("Рядом с домом ({0}) бесплатных площадок у нас пока нет, ищем их каждую неделю.", LANG === 'en' ? homeN[2] : homeN[1]) : _t("Рядом с домом бесплатных площадок у нас пока нет, ищем их каждую неделю.")} {_t("Такая работа уже есть в Нидерландах, Германии, Великобритании, Швеции и Норвегии.")}</p><button type="button" className="jb-green" onClick={() => up({ a: { ...a, move: true } })}>{_t("Показать эти страны")}</button></div>}
            {f?.off && <p className="tb-tiny">{_t("Вакансии Норвегии ещё подключаем.")}</p>}
            {wait}
            {f && list(picks, 'pick')}
            {f && !picks.length && !nearNo && <p className="jb-note">{handOnly && !a.how.includes('near') ? _t("Работа руками бывает на месте. Открой анкету и выбери «На месте».") : _t("По этим ответам сегодня пусто. Добавь ещё одну профессию или язык в анкете, а завтра появятся новые вакансии.")}</p>}
            {f && !a.langs.includes('en') && picks.some((j) => j.l === 'en') && <p className="tb-tiny">{_t("Удалённая работа почти вся на английском. Кнопка «Перевести и объяснить» есть в каждой вакансии.")}</p>}
            <div className="tb-list">
              {hid.length > 0 && <button type="button" className="tb-row" onClick={() => go({ v: 'hid', l: hid })}><span>{hid.some((h) => isAz(h.s)) ? _t("Что мы скрыли") : _tj("Скрыли вакансий: {0}", hid.length)}</span><em>{_t("почему ›")}</em></button>}
              <button type="button" className="tb-row" onClick={() => go({ v: 'check' })}><i className="tb-ri"><Li k="paste" /></i><span>{sister ? _t("Нашла сама?") : _t("Нашёл сам?")}<small>{_t("Вставь текст, проверим на харам и обман")}</small></span><em>›</em></button>
            </div>
          </>
        )}
        {tab === 'free' && a && (
          <>
            <h1 className="tb-h1">{_t("Фриланс")}<button type="button" className="link-btn jb-edit" onClick={() => go({ v: 'form' })}>{_t("Анкета")}</button></h1>
            <p className="jb-under">{_t("Заказы и контракты, где бы ты ни жил.")}</p>
            {wait ?? (askList(a).includes('set=remote') ? null : <div className="jb-note"><p>{_t("В анкете не выбрано «Удалённо» или «Фриланс».")}</p><button type="button" className="jb-green" onClick={() => up({ a: { ...a, how: [...a.how, 'free'] } })}>{_t("Искать заказы")}</button></div>)}
            {f && list(free, 'free')}
            {f && askList(a).includes('set=remote') && !free.length && <p className="jb-note">{handOnly ? _t("Для работы руками удалённых заказов почти не бывает. Предложи свои услуги своим: брат или сестра рядом могут искать мастера.") : _t("Под твои навыки заказов сегодня нет. Завтра появятся новые.")}</p>}
            <p className="jb-note"><b>{_t("Не плати, чтобы получить заказ.")}</b> {_t("Просят перевод, код из СМС или фото паспорта до договора? Это обман.")}</p>
            <button type="button" className="tb-wh" onClick={() => (cloudMe() ? setSvc(true) : go({ v: 'main', tab: 'own' }))}>{_t("Предложить услуги своим")}</button>
            <p className="tb-tiny">{_t("Заказы сейчас на английском. Русские площадки добавим, когда они разрешат показ.")}</p>
          </>
        )}
        {tab === 'own' && (cloudMe() ? <SeekBoard sister={sister} only={['job', 'biz']} /> : (
          <><h1 className="tb-h1">{_t("Свои")}</h1><p className="jb-under">{_t("Братья и сёстры ищут работников, работу и мастеров. Отвечают через чат приложения, телефон никто не видит.")}</p>
            {state ? <p className="jb-note">{_t("Чтобы видеть своих, создай круг или войди в общий: вкладка «Круг».")}</p> : <a className="tb-gold" href="/app/?go=svc&s=jobs">{_t("Открыть в приложении")}</a>}</>
        ))}
        {tab === 'mine' && (
          <>
            <h1 className="tb-h1">{_t("Моё")}</h1>
            <div className="tb-list">
              <button type="button" className="tb-row" onClick={() => go({ v: 'cv' })}><i className="tb-ri"><Li k="doc" /></i><span>{_t("Резюме")}<small>{m.cv ? _t("Готово, можно поправить") : _t("Расскажи о себе своими словами, соберём")}</small></span><em>›</em></button>
              <button type="button" className="tb-row" onClick={() => go({ v: 'check' })}><i className="tb-ri"><Li k="paste" /></i><span>{_t("Проверить вакансию")}<small>{_t("Вставь текст из LinkedIn или Telegram")}</small></span><em>›</em></button>
              <button type="button" className="tb-row" onClick={() => go({ v: 'form' })}><i className="tb-ri"><Li k="search" /></i><span>{_t("Анкета")}<small>{a ? a.cats.map((c) => L(CAT[c].n)).join(', ') || a.words : ''}</small></span><em>›</em></button>
            </div>
            <div className="tb-lbl">{_t("Сохранённые вакансии")}</div>
            {m.saved.length ? m.saved.map(card) : <p className="tb-tiny">{_t("Здесь пока пусто. Нажми на закладку у вакансии.")}</p>}
            {m.letters.length > 0 && <><div className="tb-lbl">{_t("Мои письма")}</div>{m.letters.map((x) => <details key={x.at} className="tb-card jb-det"><summary>{[x.t, x.c].filter(Boolean).join(' · ')}</summary><p className="jb-letter">{x.text}</p><Copy text={x.text} /></details>)}</>}
            <p className="tb-tiny">{_t("Всё это хранится только на этом телефоне.")}</p>
          </>
        )}
        {(tab === 'pick' || tab === 'free') && <p className="tb-tiny jb-src">{_t("Площадки:")} {Object.values(SRC).map((s, i) => <span key={s.home}>{i > 0 && ', '}<a href={s.home} target="_blank" rel="noopener">{s.n}</a>{s.n === 'Adzuna' && ` (${L(LANDS[s.where])})`}</span>)}. {_t("Скрываем алкоголь, азартные игры, работу с процентами и обман. О намазе и хиджабе пишем, только если это сказано в объявлении.")}</p>}
        {svc && <SeekAdd side="help" kind="job" young={false} city="" sister={sister} onClose={() => setSvc(false)} onDone={() => { setSvc(false); go({ v: 'main', tab: 'own' }); }} />}
      </>
    );
  }
  return (
    <div ref={top} className={`${onExit ? 'page ' : ''}tb jb`}>
      {(onExit || st.length > 1) && <button type="button" className="link-btn pro-back tb-back" onClick={pop}>{st.length > 1 ? _t("← Назад") : back}</button>}
      {body}
      {!onExit && cur.v === 'form' && <p className="tb-tiny"><a href={`${pre()}/services`}>{_t("Все сервисы")}</a></p>}
    </div>
  );
}
