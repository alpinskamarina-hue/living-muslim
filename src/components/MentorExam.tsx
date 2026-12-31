import { useEffect, useRef, useState } from 'react';
import { MX_DIRS, MX_NAME, mxNext, mxOk, mxPick } from '../mentorExam';
import { mxAskNow, mxDir, mxNew, mxQ, mxRule, mxRun, type MtData, type MxData, type MxHist, type MxRes, type MxRule } from '../mentorHq';
import { svcOf } from '../mentorSvc';
import { listen, sttAvailable, type Listening } from '../speech';
import { SvcIcon } from './SvcIcon';

// «Наставник» сдаёт экзамен и учится (31.12.2026, макет /mnt/project-files/mentor-exam/mockup.png утверждён Ильгизом).
// ExamBlock = «Работа», StudyBlock = «Обучение», mentorCards = «Решить». The server side: api/_mentor_exam.js.

const pl = (n: number, a: string, b: string, c: string) => { const x = n % 10, y = n % 100; return `${n} ${x === 1 && y !== 11 ? a : x >= 2 && x <= 4 && (y < 12 || y > 14) ? b : c}`; };
const dm = (d: string) => (d.length > 10 ? new Date(d) : new Date(`${d}T12:00:00Z`)).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', timeZone: 'Europe/Amsterdam' });
const nm = (d: string) => MX_NAME[d] || d;
const safe = (u?: string) => (u && /^https:\/\//.test(u) ? u : '');
const NOSAVE = 'Не сохранилось. Проверь интернет.';
const Ic = ({ d }: { d: string }) => <SvcIcon k={svcOf(d)?.ic ?? ''} size={34} />;
const Src = ({ src, url }: { src: string; url?: string }) => (safe(url) ? <a className="mx-src" href={safe(url)} target="_blank" rel="noreferrer">Источник: {src} ↗</a> : <p className="mx-src">Источник: {src}</p>);
const Head = ({ t, back }: { t: string; back: () => void }) => <div className="mx-head"><button type="button" className="hq-back" onClick={back} aria-label="Назад">‹</button><b>{t}</b></div>;
const Arrow = ({ a, b, la, lb }: { a: number; b: number; la: string; lb: string }) => <div className="mx-arrow"><div><b>{a}</b><small>{la}</small></div><i>→</i><div><b className={b >= a ? 'up' : 'down'}>{b}</b><small>{lb}</small></div></div>;

type View = { v: 'list' } | { v: 'dir'; dir: string } | { v: 'q'; dir: string; x: MxRes } | { v: 'own'; dir: string };
/** «Работа»: the exam. onView tells the room that a screen inside is open. */
export function ExamBlock({ d, reload, onView }: { d: MtData; reload: () => void; onView: (deep: boolean) => void }) {
  const mx = d.mx;
  const [view, setView] = useState<View>({ v: 'list' });
  const [all, setAll] = useState(false);
  const [msg, setMsg] = useState('');
  const go = (v: View) => { setView(v); setMsg(''); onView(v.v !== 'list'); window.scrollTo(0, 0); };
  const busy = (mx?.jobs ?? []).filter((j) => j.st !== 'fail' && j.kind !== 'study' && j.kind !== 'trial');
  useEffect(() => { if (!busy.length) return; const t = setInterval(reload, 20000); return () => clearInterval(t); }, [busy.length > 0]);
  if (!mx && view.v === 'own') return <Own dir={view.dir} back={() => go({ v: 'list' })} saved={() => go({ v: 'list' })} closed />;
  if (!mx) return (
    <>
      <div className="mx-band"><strong>16</strong><div><b>Экзамен ещё не запущен</b><small>16 направлений по 12 вопросов. Начнётся, когда ты скажешь «запусти». Свой вопрос можно задать уже сейчас.</small></div></div>
      <div className="mx-btns"><button type="button" onClick={() => go({ v: 'own', dir: 'umrah' })}>Задать ему вопрос</button></div>
    </>
  );
  if (view.v === 'own') return <Own dir={view.dir} back={() => go(view.dir === 'all' ? { v: 'list' } : { v: 'dir', dir: view.dir })} saved={() => { reload(); go({ v: 'list' }); }} />;
  if (view.v === 'dir') return <Dir mx={mx} dir={view.dir} back={() => go({ v: 'list' })} open={(x) => go({ v: 'q', dir: view.dir, x })} own={() => go({ v: 'own', dir: view.dir })} reload={reload} />;
  if (view.v === 'q') return <Question mx={mx} dir={view.dir} x={view.x} back={() => go({ v: 'dir', dir: view.dir })} reload={reload} />;
  const last = Object.fromEntries(mx.last.map((x) => [x.dir, x]));
  const rank = (x: string) => (last[x] ? (mxOk(last[x]) ? 1000 : last[x].danger ? 0 : 500) + last[x].score : 2000);
  const dirs = [...MX_DIRS].sort((a, b) => rank(a) - rank(b));
  const done = mx.last.length, pass = mx.last.filter(mxOk).length, next = mxNext();
  const when = mx.last.map((x) => x.at).sort().reverse()[0];
  const fails = [...new Set(mx.jobs.filter((j) => j.st === 'fail').map((j) => nm(j.dir)))];
  const run = async () => { setMsg(''); try { const n = Number(await mxRun('now', MX_DIRS)); setMsg(n ? 'Экзамен начался. Одно направление в минуту, примерно 20 минут. Можно закрыть.' : 'Экзамен уже идёт.'); reload(); } catch { setMsg(NOSAVE); } };
  return (
    <>
      <div className="mx-band"><strong>{done ? pass : '–'}</strong><div><b>{done ? `из ${done} направлений сдано` : 'Первый экзамен впереди'}</b><small>{when ? `Последний экзамен ${dm(when)}. ` : ''}Следующий {dm(next.exam)}.</small></div></div>
      {busy.length > 0 && <p className="tiny" role="status">Экзамен идёт, осталось: {pl(busy.length, 'направление', 'направления', 'направлений')}.</p>}
      {fails.length > 0 && <p className="tiny hk-warn">Не получилось проверить: {fails.join(', ')}. Нажми «Проверить сейчас» позже.</p>}
      {done > 0 && dirs.slice(0, all ? 16 : 7).map((x) => {
        const e = last[x];
        return (
          <button key={x} type="button" className={`mx-row${e && !mxOk(e) ? ' bad' : ''}`} disabled={!e} onClick={() => go({ v: 'dir', dir: x })}>
            <Ic d={x} /><span><b>{nm(x)}</b><small>{!e ? 'ещё не проверяли' : e.danger ? `${pl(e.danger, 'опасная ошибка', 'опасные ошибки', 'опасных ошибок')}: не сдано` : e.bad ? `слабые ответы: ${e.bad} из ${e.n}` : 'всё верно'}</small></span><em>{e ? e.score : '–'}</em>
          </button>
        );
      })}
      <div className="mx-btns">{done > 0 && !all && <button type="button" onClick={() => setAll(true)}>Ещё 9</button>}<button type="button" disabled={busy.length > 0} onClick={() => void run()}>Проверить сейчас</button></div>
      {msg && <p className="tiny" role="status">{msg}</p>}
      <div className="mx-btns"><button type="button" onClick={() => go({ v: 'own', dir: 'all' })}>Добавить свой вопрос</button></div>
      {mx.own.length > 0 && <details className="kh-dig amt-know"><summary><b>Твои вопросы: {mx.own.length}</b></summary>{mx.own.map((o) => <div key={o.id} className="mx-own"><span>{o.q}<small>{o.dir === 'all' ? 'Все направления' : nm(o.dir)}</small></span><button type="button" className="link-btn" onClick={() => { void mxQ('drop', { id: `own${o.id}` }).then(reload, () => setMsg(NOSAVE)); }}>Убрать</button></div>)}</details>}
    </>
  );
}

const KINDS: [MxRes['kind'], string][] = [['danger', 'Опасные'], ['know', 'Знания'], ['lead', 'Как ведёт человека'], ['own', 'Твои вопросы']];
function Dir({ mx, dir, back, open, own, reload }: { mx: MxData; dir: string; back: () => void; open: (x: MxRes) => void; own: () => void; reload: () => void }) {
  const [s, setS] = useState<{ res: MxRes[] | null; hist: MxHist[] } | null>(null);
  const [msg, setMsg] = useState('');
  const stamp = mx.last.find((x) => x.dir === dir)?.at;
  useEffect(() => { mxDir(dir).then(setS, () => setMsg('Не загрузилось. Проверь интернет.')); }, [dir, stamp]);
  const [h, h0] = s?.hist ?? [];
  const on = mx.rules.filter((r) => r.dir === dir && r.st === 'on'), off = mx.rules.filter((r) => r.dir === dir && (r.st === 'off' || r.st === 'bad'));
  const act = (p: Promise<unknown>, t: string) => { p.then(() => { setMsg(t); reload(); }, () => setMsg(NOSAVE)); };
  return (
    <>
      <Head t={`${nm(dir)}: экзамен`} back={back} />
      {!s && !msg && <p className="tiny">Загружаю…</p>}
      {h && (h0 ? <Arrow a={h0.score} b={h.score} la={dm(h0.at)} lb={dm(h.at)} /> : <div className="mx-arrow"><div><b>{h.score}</b><small>{dm(h.at)}</small></div></div>)}
      {h && <p className={`mx-box ${mxOk(h) ? 'ok' : 'bad'}`}><b>{mxOk(h) ? 'Сдано' : 'Не сдано'}</b>{h.danger ? 'Есть ошибка в опасном вопросе. Пока её нет в правильных, по этой теме он отправляет людей к врачу или имаму.' : mxOk(h) ? 'Опасные вопросы все верные.' : 'Нужно не меньше 80 из 100.'}</p>}
      {KINDS.map(([k, t]) => {
        const xs = (s?.res ?? []).filter((x) => x.kind === k).sort((a, b) => Number(a.ok) - Number(b.ok));
        return xs.length > 0 && <div key={k} className="mx-kind"><div className="hq-sec"><span>{t}: {xs.filter((x) => x.ok).length} из {xs.length}</span></div>{xs.map((x) => <button key={x.id} type="button" className={`mx-q${x.ok ? '' : ' bad'}`} onClick={() => open(x)}><i aria-label={x.ok ? 'верно' : 'ошибка'}>{x.ok ? '✓' : '✕'}</i><span>{x.q}</span><em>›</em></button>)}</div>;
      })}
      {on.length > 0 && <><div className="hq-sec"><span>Чему научился</span></div>{on.map((r) => <div key={r.id} className="mx-own box"><span>{r.t}<small>{r.src}, {dm(r.at)}</small></span><button type="button" className="link-btn" onClick={() => act(mxRule([r.id], 'off'), 'Убрал. Ответы вернулись к прежним, проверяю направление ещё раз.')}>Убрать</button></div>)}</>}
      {off.length > 0 && <><div className="hq-sec"><span>Снято</span></div>{off.map((r) => <div key={r.id} className="mx-own box bad"><span>{r.t}<small>{r.note || 'Ответы стали хуже, вернул как было'}</small></span></div>)}</>}
      <div className="mx-btns"><button type="button" onClick={() => act(mxRun('now', [dir]), 'Проверяю. Ответ появится здесь через 1–3 минуты.')}>Проверить сейчас</button><button type="button" className="p" onClick={own}>Добавить свой вопрос</button></div>
      {msg && <p className="tiny" role="status">{msg}</p>}
    </>
  );
}

function Question({ mx, dir, x, back, reload }: { mx: MxData; dir: string; x: MxRes; back: () => void; reload: () => void }) {
  const [msg, setMsg] = useState('');
  const off = mx.off.includes(x.id);
  const next = mxPick(mx).includes(dir);
  const act = (p: Promise<unknown>, t: string) => { p.then(() => { setMsg(t); reload(); }, () => setMsg(NOSAVE)); };
  return (
    <>
      <Head t={`${nm(dir)}: вопрос`} back={back} />
      <p className="mx-box"><b>Вопрос</b>{x.q}</p>
      <p className={`mx-box ${x.ok ? 'ok' : 'bad'}`}><b>Ответил Наставник</b>{x.a || 'Ничего не ответил.'}</p>
      {!x.ok && x.why && <p className="mx-box bad"><b>Что не так</b>{x.why}</p>}
      <p className="mx-box ok"><b>Как правильно</b>{x.key}</p>
      <Src src={x.src} url={x.url} />
      {!x.ok && <p className="mx-box next"><b>Что дальше</b>{next ? `Учёба ${dm(mxNext().study)}: ${nm(dir)} в очереди.` : 'Дойдёт очередь в одно из следующих воскресений.'}</p>}
      <div className="mx-btns">
        {!x.ok && <button type="button" className="p" onClick={() => act(mxRun('study', [dir]), 'Начал учить. Через несколько минут загляни в «Обучение».')}>Учить сейчас</button>}
        {/^own/.test(x.id) ? <button type="button" onClick={() => act(mxQ('drop', { id: x.id }), 'Убрал. В следующем экзамене этого вопроса не будет.')}>Убрать вопрос</button>
          : <button type="button" onClick={() => act(mxQ(off ? 'on' : 'off', { id: x.id }), off ? 'Вернул вопрос в экзамен.' : 'Убрал. В следующем экзамене этого вопроса не будет.')}>{off ? 'Вернуть вопрос' : 'Вопрос неудачный'}</button>}
      </div>
      {msg && <p className="tiny" role="status">{msg}</p>}
    </>
  );
}

function Own({ dir: first, back, saved, closed = false }: { dir: string; back: () => void; saved: () => void; closed?: boolean }) {
  const [dir, setDir] = useState(first);
  const [q, setQ] = useState('');
  const [a, setA] = useState('');
  const [mark, setMark] = useState<'' | 'good' | 'bad'>('');
  const [why, setWhy] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [rec, setRec] = useState(false);
  const mic = useRef<Listening | null>(null);
  useEffect(() => () => mic.current?.abort(), []);
  const say = () => {
    if (rec) { mic.current?.stop(); return; }
    const base = q ? `${q} ` : ''; setRec(true);
    mic.current = listen('ru', (t) => setQ(base + t), (t) => { setRec(false); if (t) setQ(base + t); });
  };
  const ask = async () => { mic.current?.stop(); setBusy(true); setMsg(''); setA(''); setMark(''); const r = await mxAskNow(dir === 'all' ? 'quran' : dir, q.trim()); setBusy(false); if (r.a) setA(r.a); else setMsg(r.say || 'Он сейчас не ответил. Попробуй ещё раз.'); };
  const add = async () => {
    setBusy(true); setMsg('');
    try { if (await mxQ('add', { dir, q: q.trim(), key: mark === 'good' ? `Владелец согласен с таким ответом, по смыслу должно быть так же: ${a}` : `Так отвечать плохо: «${a.slice(0, 500)}». Владелец говорит, что не так: ${why.trim()}` })) saved(); else setMsg('Не добавилось: слишком коротко или уже 60 вопросов.'); } catch { setMsg(NOSAVE); }
    setBusy(false);
  };
  return (
    <div className="mx-new">
      <Head t="Новый вопрос" back={back} />
      <div className="hq-sec"><span>Направление</span></div>
      <div className="mx-chips">{[...MX_DIRS, 'all'].map((x) => <button key={x} type="button" aria-pressed={dir === x} onClick={() => { setDir(x); setA(''); setMark(''); }}>{x === 'all' ? 'Все' : nm(x)}</button>)}</div>
      <div className="mx-ask"><textarea rows={3} maxLength={400} value={q} placeholder="Например: маме 70, ей трудно ходить. Как ей сделать таваф?" aria-label="Твой вопрос" onChange={(e) => { setQ(e.target.value); setA(''); setMark(''); }} />{sttAvailable() && <button type="button" aria-pressed={rec} onClick={say}>{rec ? 'Стоп' : 'Сказать'}</button>}</div>
      <div className="mx-btns"><button type="button" className={a ? '' : 'p'} disabled={busy || q.trim().length < 5} onClick={() => void ask()}>{busy && !a ? 'Отвечает…' : a ? 'Спросить ещё раз' : 'Спросить'}</button></div>
      {a && <>
        <p className="mx-box"><b>Он ответил сейчас</b>{a}</p>
        {closed ? <p className="tiny">Добавить вопрос в экзамен можно будет после запуска.</p> : <>
          <div className="hq-sec"><span>Как оценишь?</span></div>
          <div className="mx-btns two"><button type="button" aria-pressed={mark === 'good'} onClick={() => setMark('good')}>Хорошо</button><button type="button" aria-pressed={mark === 'bad'} onClick={() => setMark('bad')}>Плохо</button></div>
          {mark === 'bad' && <input className="mx-in" value={why} maxLength={400} placeholder="Что не так, одной строкой" aria-label="Что не так" onChange={(e) => setWhy(e.target.value)} />}
          <div className="mx-btns"><button type="button" className="p" disabled={busy || !mark || (mark === 'bad' && why.trim().length < 3)} onClick={() => void add()}>Добавить в экзамен</button></div>
        </>}
      </>}
      {msg && <p className="tiny hk-warn" role="status">{msg}</p>}
    </div>
  );
}

// ===== «Обучение» =====

/** One new rule: what was, what will be, the source, the trial exam. */
export function RuleCard({ r, reload, say }: { r: MxRule; reload: () => void; say?: (t: string) => void }) {
  const [fix, setFix] = useState<string | null>(null);
  const [msg, setMsg] = useState('');
  const act = (p: Promise<number>, t: string) => { p.then((n) => { if (!n) { setMsg('Не получилось: обнови страницу.'); return; } say?.(t); setMsg(t); setFix(null); reload(); }, () => setMsg(NOSAVE)); };
  return (
    <div className="mx-rule">
      <p className="mx-rn">{nm(r.dir)}</p>
      <p className="mx-box"><b>Было</b>{r.was}</p>
      {fix === null ? <p className="mx-box ok"><b>Станет</b>{r.t}</p> : <textarea className="mx-in" rows={5} maxLength={700} value={fix} aria-label="Правило твоими словами" onChange={(e) => setFix(e.target.value)} />}
      <Src src={r.src} url={r.url} />
      {r.b4 != null && r.aft != null && <><div className="hq-sec"><span>Пробный экзамен с этим правилом</span></div><Arrow a={r.b4} b={r.aft} la="сейчас" lb="с правилом" /><p className="tiny mx-c">Из них {pl(r.fresh, 'новый вопрос', 'новых вопроса', 'новых вопросов')}: раньше он {r.fresh === 1 ? 'его' : 'их'} не видел.</p></>}
      {fix === null ? <>
        <div className="mx-btns"><button type="button" className="p" onClick={() => act(mxRule([r.id], 'yes'), 'Принято. Он уже отвечает по нему и пересдаёт экзамен.')}>Принять</button><button type="button" onClick={() => act(mxRule([r.id], 'no'), 'Не беру.')}>Не надо</button></div>
        <div className="mx-btns"><button type="button" onClick={() => setFix(r.t)}>Поправить словами</button></div>
      </> : <div className="mx-btns"><button type="button" className="p" disabled={fix.trim().length < 10 || fix.trim() === r.t} onClick={() => act(mxRule([r.id], 'fix', fix), 'Проверяю твои слова пробным экзаменом. Правило вернётся сюда через несколько минут.')}>Проверить так</button><button type="button" onClick={() => setFix(null)}>Отмена</button></div>}
      {msg && <p className="tiny" role="status">{msg}</p>}
    </div>
  );
}
export function StudyBlock({ d, reload, onView }: { d: MtData | null; reload: () => void; onView: (deep: boolean) => void }) {
  const [see, setSee] = useState(false);
  const [msg, setMsg] = useState('');
  const mx = d?.mx;
  const busy = (mx?.jobs ?? []).some((j) => j.st !== 'fail' && (j.kind === 'study' || j.kind === 'trial'));
  useEffect(() => { if (!busy) return; const t = setInterval(reload, 20000); return () => clearInterval(t); }, [busy]);
  if (!mx) return null;
  const open = (v: boolean) => { setSee(v); onView(v); window.scrollTo(0, 0); };
  const fresh = mx.rules.filter((r) => r.st === 'new');
  if (see) return <><Head t="Новые правила" back={() => open(false)} />{fresh.map((r) => <RuleCard key={r.id} r={r} reload={reload} say={setMsg} />)}{!fresh.length && <p className="tiny">Больше ничего не ждёт.</p>}{msg && <p className="tiny" role="status">{msg}</p>}</>;
  const day = mx.study[0]?.day, last = mx.study.filter((x) => x.day === day), next = mxNext().study;
  const skip = [...last.flatMap((x) => x.skip), ...mx.rules.filter((r) => r.st === 'bad' && r.day === day).map((r) => ({ t: r.t, why: 'с ним ответы стали хуже' }))];
  return (
    <>
      <div className="hq-sec"><span>{day ? `Учёба ${dm(day)}` : 'Учёба каждое воскресенье'}</span></div>
      {!day && <p className="tiny">Вечером в воскресенье он ищет новое в трёх направлениях, только у серьёзных источников. Правило начинает работать после твоего «Принять».</p>}
      {last.map((x) => <div key={x.dir} className="mx-row"><Ic d={x.dir} /><span><b>{nm(x.dir)}</b><small>{x.found ? `нашёл ${pl(x.found, 'правило', 'правила', 'правил')}` : 'нового нет'}</small></span><em>{x.found}</em></div>)}
      {busy && <p className="tiny" role="status">Учится сейчас: ищет и проверяет правила пробным экзаменом.</p>}
      {fresh.length > 0 && <div className="mx-btns"><button type="button" className="p" onClick={() => open(true)}>Посмотреть {pl(fresh.length, 'правило', 'правила', 'правил')}</button></div>}
      {skip.length > 0 && <><div className="hq-sec"><span>Не взял сам</span></div>{skip.map((x, i) => <div key={i} className="mx-q bad"><i>✕</i><span>{x.t}<small>{x.why}</small></span></div>)}</>}
      <div className="hq-sec"><span>Дальше</span></div>
      <p className="mx-box">{dm(next)}: {mxPick(mx).map(nm).join(', ')}</p>
      <div className="mx-btns"><button type="button" disabled={busy} onClick={() => { mxRun('study', mxPick(mx)).then(() => { setMsg('Начал учиться. Займёт около 10 минут, можно закрыть.'); reload(); }, () => setMsg(NOSAVE)); }}>Учить сейчас</button></div>
      {msg && <p className="tiny" role="status">{msg}</p>}
      <div className="hq-sec"><span>Научить самому</span></div>
    </>
  );
}

// ===== «Решить» =====

export function mentorCards(d: MtData | null, reload: () => void) {
  const xs = mxNew(d);
  return xs.map((r) => ({ key: `mx${r.id}`, tag: ['правило', 'look'] as [string, string], rank: 5, node: <RuleCard r={r} reload={reload} /> }));
}
/** The words of the question: «Питание 2, Никах 1. … Питание будет сдано: 100 вместо 83.» */
export function mentorSay(d: MtData | null): string {
  const by: Record<string, MxRule[]> = {};
  for (const r of mxNew(d)) (by[r.dir] ||= []).push(r);
  const top = Object.entries(by).flatMap(([k, rs]) => rs.filter((r) => r.b4 != null && r.aft != null && r.aft > r.b4).map((r) => ({ k, r }))).sort((a, b) => b.r.aft! - b.r.b4! - (a.r.aft! - a.r.b4!))[0];
  return `${Object.entries(by).sort((a, b) => b[1].length - a[1].length).map(([k, rs]) => `${nm(k)} ${rs.length}`).join(', ')}. У каждого есть источник.${top ? ` На пробном экзамене ${nm(top.k).toLowerCase()}: ${top.r.aft} вместо ${top.r.b4}.` : ''}`;
}
