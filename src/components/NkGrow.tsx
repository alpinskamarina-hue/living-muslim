import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { deskTask } from '../desk';
import {
  balance, fromWall, goalSub, inviteText, meetSteps, meetUrl, meetWhen, ngAll, ngErr, ngGoal, ngHint, ngMeet, ngMeetAct, ngMeetQ, ngMeets, ngPartner, ngPartnerAct, ngPartners, ngRu, ngStories, ngStory,
  ngStoryWhere, partnerText, partnerUrl, PF, pFilter, place, PST, pTag, slugOf, srcName, storySteps, wall, WHO, ZONES, zoneName,
  type NgAll, type NgMeet, type NgPartner, type NgPF, type NgR, type NgSt, type NgStep, type NgStory, type NgTab, type NgWho,
} from '../nkGrow';
import { COUNTRIES } from '../places';
import { AskOwner } from './Desk';

// «Рост Никаха» (26.12.2026, макет /mnt/project-files/karina-hq/rost/mockup.png утверждён). A person of the team leads it,
// the owner sees everything on «Обзор» and may change any part. Who may what is decided in supabase/nikah-grow.sql.

/** member: a person of the team. post: a new post of Сафир with this text. write: the owner's chat with a person of the team. */
export interface GrowProps { member: boolean; post?: (text: string) => void; write?: (email: string) => void; onChange: () => void }

function useNg<T>(f: () => Promise<T | null>): { d: T | null; err: string; load: () => Promise<void> } {
  const [d, setD] = useState<T | null>(null);
  const [err, setErr] = useState('');
  const load = useCallback(async () => { try { const x = await f(); setD(x); setErr(x ? '' : 'Не открылось. Обнови страницу.'); } catch { setErr('Нет связи.'); } }, [f]);
  useEffect(() => { void load(); }, [load]);
  return { d, err, load };
}

function Copy({ t, label, cls = '' }: { t: string; label: string; cls?: string }) {
  const [ok, setOk] = useState(false);
  const copy = async () => { try { await navigator.clipboard.writeText(t); setOk(true); setTimeout(() => setOk(false), 2000); } catch { prompt('Скопируй:', t); } };
  return <button type="button" className={`dsk-btn ${cls}`} onClick={copy}>{ok ? 'Скопировано ✓' : label}</button>;
}
const Steps = ({ l }: { l: NgStep[] }) => <ol className="ngr-steps">{l.map(([t, s]) => <li key={t} className={s} aria-current={s === 'now' ? 'step' : undefined}>{s === 'ok' ? '✓ ' : ''}{t}</li>)}</ol>;
const Dl = ({ l }: { l: [string, ReactNode][] }) => <dl className="dsk-dl">{l.map(([a, b]) => <span key={a} className="ngr-dl"><dt>{a}</dt><dd>{b}</dd></span>)}</dl>;
/** Runs a change, says what went wrong, asks the numbers again. */
async function run(p: Promise<NgR | boolean>, then: () => void): Promise<boolean> {
  const r = await p.catch(() => null);
  if (r === true || (r && !r.error)) { then(); return true; }
  alert(ngErr(r || null));
  return false;
}

// ===== Цель =====

function GoalForm({ a, onDone, onClose }: { a: NgAll; onDone: () => void; onClose: () => void }) {
  const was = a.goal.set ? a.goal : a.goal.last;
  const [n, setN] = useState(String(was?.n ?? 10));
  const [who, setWho] = useState<NgWho>(was?.who ?? 'f');
  const [c, setC] = useState(was?.country ?? '');
  const [busy, setBusy] = useState(false);
  const save = async () => { setBusy(true); if (await run(ngGoal(Number(n) || 0, who, c), onDone)) onClose(); setBusy(false); };
  return (
    <form className="dsk-add ngr-form" onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <label>Сколько за неделю<input inputMode="numeric" value={n} maxLength={4} onChange={(e) => setN(e.target.value.replace(/\D/g, ''))} /></label>
      <div className="dsk-seg wrap">{(Object.keys(WHO) as NgWho[]).map((w) => <button key={w} type="button" aria-pressed={who === w} onClick={() => setWho(w)}>{WHO[w]}</button>)}</div>
      <label>Страна<select value={c} onChange={(e) => setC(e.target.value)}><option value="">Все страны</option>{COUNTRIES.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
      <span><button type="submit" className="dsk-btn n" disabled={busy || !Number(n)}>Сохранить цель</button><button type="button" className="dsk-btn" onClick={onClose}>Отмена</button></span>
    </form>
  );
}

function GoalCard({ a, reload }: { a: NgAll; reload: () => void }) {
  const [edit, setEdit] = useState(false);
  const g = a.goal;
  return (
    <section className="dsk-card gold">
      <h3>Цель недели{g.set && !edit && <button type="button" className="dsk-btn ngr-r" onClick={() => setEdit(true)}>Изменить</button>}</h3>
      {edit ? <GoalForm a={a} onDone={reload} onClose={() => setEdit(false)} /> : g.set ? <>
        <b className="ngr-big">{g.got} из {g.n} {WHO[g.who!]}</b>
        <i className="ngr-bar" role="img" aria-label={`Сделано ${g.got} из ${g.n}`}><b style={{ width: `${Math.min(100, Math.round((100 * (g.got ?? 0)) / (g.n || 1)))}%` }} /></i>
        <p className="tiny">{goalSub(g)}</p>
      </> : <><p>На эту неделю цели ещё нет. Лучше одна страна и одна цифра.</p><button type="button" className="dsk-btn n" onClick={() => setEdit(true)}>Поставить цель</button></>}
    </section>
  );
}

function Sources({ a }: { a: NgAll }) {
  return (
    <section className="dsk-card">
      <h3>Откуда пришли анкеты за 7 дней</h3>
      {!a.src.length ? <p className="tiny">За неделю страницу Никаха никто не открывал и анкет не было.</p> : <table className="ngr-t">
        <thead><tr><th scope="col"><span className="ngr-sr">Источник</span></th><th scope="col">открыли</th><th scope="col">анкет</th><th scope="col">сёстры</th></tr></thead>
        <tbody>{a.src.map((s) => <tr key={s.k}><th scope="row">{srcName(s)}</th><td>{s.opens}</td><td>{s.made}</td><td>{s.f}</td></tr>)}</tbody>
      </table>}
      <p className="tiny">«Открыли» считает страницу Никаха на сайте. У анкет, созданных до этого раздела, источника нет.</p>
    </section>
  );
}

function Goal({ a, reload, member }: { a: NgAll; reload: () => void; member: boolean }) {
  const [gave, setGave] = useState('');
  const hint = ngHint(a), all = a.f + a.m;
  const to = member ? null : a.desk[0]?.email;
  const task = async () => { const r = await deskTask(to ?? null, 'add', { t: `Никах: ${hint}`.slice(0, 400) }).catch(() => null); setGave(r?.id ? 'Задача добавлена в «Мой день».' : 'Не сохранилось, попробуй ещё раз.'); };
  return (
    <>
      <GoalCard a={a} reload={reload} />
      <div className="dsk-2">
        <section className="dsk-card">
          <h3>Сестёр и братьев поровну?</h3>
          {all > 0 && <div className="ngr-split"><span style={{ flexGrow: Math.max(a.f, all * 0.3) }}>сёстры {a.f}</span><span style={{ flexGrow: Math.max(a.m, all * 0.3) }}>братья {a.m}</span></div>}
          <p>{balance(a.f, a.m)}</p>
        </section>
        <section className="dsk-card">
          <h3>Главная цифра</h3>
          <b className="ngr-big">{ngRu(a.rooms, 'знакомство', 'знакомства', 'знакомств')}</b>
          <p className="tiny">начались за неделю, на прошлой было {a.rooms_prev}</p>
        </section>
      </div>
      <Sources a={a} />
      <section className="dsk-card">
        <p><b>Подсказка:</b> {hint}</p>
        {gave ? <p className="tiny" role="status">{gave}</p> : (member || to) && <button type="button" className="dsk-btn y" onClick={task}>{member ? 'В задачи' : `В задачи: ${a.desk[0].name}`}</button>}
      </section>
    </>
  );
}

// ===== Партнёры =====

function PartnerForm({ p, onDone, onClose }: { p?: NgPartner; onDone: (id?: number) => void; onClose: () => void }) {
  const [v, setV] = useState({ name: p?.name ?? '', kind: p?.kind ?? '', city: p?.city ?? '', note: p?.note ?? '' });
  const [slug, setSlug] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => setV({ ...v, [k]: e.target.value });
  const link = slug ?? slugOf(v.name);
  const save = async () => {
    setBusy(true);
    const r = await ngPartner(p?.id ?? null, { ...v, ...(p ? {} : { slug: link }) }).catch(() => null);
    setBusy(false);
    if (!r?.id) { alert(ngErr(r)); return; }
    onDone(r.id); onClose();
  };
  return (
    <form className="dsk-card gold dsk-add ngr-form" onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <h3>{p ? 'Изменить партнёра' : 'Новый партнёр'}</h3>
      <label>Имя<input value={v.name} maxLength={60} autoFocus onChange={set('name')} /></label>
      <label>Кто это<input value={v.kind} maxLength={60} placeholder="имам, сваха, ведёт женский круг" onChange={set('kind')} /></label>
      <label>Город<input value={v.city} maxLength={60} onChange={set('city')} /></label>
      {!p && <label>Адрес ссылки (латиницей)<input value={link} maxLength={24} onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))} /></label>}
      <label>Заметка<textarea value={v.note} rows={2} maxLength={600} onChange={set('note')} /></label>
      <span><button type="submit" className="dsk-btn n" disabled={busy || !v.name.trim()}>Сохранить</button><button type="button" className="dsk-btn" onClick={onClose}>Отмена</button></span>
      <p className="tiny">Не пиши сюда телефоны и личное. За анкеты партнёрам не платим.</p>
    </form>
  );
}

function PartnerCard({ p, reload }: { p: NgPartner; reload: () => void }) {
  const [edit, setEdit] = useState(false);
  const [text, setText] = useState<string | null>(null);
  const act = (a: NgSt | 'later') => run(ngPartnerAct(p.id, a), reload);
  if (edit) return <PartnerForm p={p} onDone={reload} onClose={() => setEdit(false)} />;
  const [t, c] = pTag(p);
  return (
    <section className="dsk-card">
      <h3>{p.name}<i className={`dsk-tag ${c}`}>{t}</i></h3>
      <Dl l={[['Ссылка', partnerUrl(p).replace('https://', '')], ['По ссылке', `${p.opens} открыли, ${ngRu(p.made, 'анкета', 'анкеты', 'анкет')}, ${ngRu(p.rooms, 'знакомство', 'знакомства', 'знакомств')}`], ...(p.note ? [['Заметка', p.note] as [string, string]] : []),
        ...(p.remind ? [['Напомнить', new Date(`${p.remind}T12:00:00Z`).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' })] as [string, string]] : [])]} />
      <div className="dsk-btns">
        <Copy t={partnerUrl(p)} label="Скопировать ссылку" cls="n" />
        <button type="button" className="dsk-btn" aria-expanded={text !== null} onClick={() => setText(text === null ? partnerText(p) : null)}>Текст для партнёра</button>
        <button type="button" className="dsk-btn" onClick={() => act('later')}>Напомнить через 3 дня</button>
        <button type="button" className="dsk-btn" onClick={() => setEdit(true)}>Изменить</button>
      </div>
      {text !== null && <div className="dsk-add"><textarea value={text} rows={9} onChange={(e) => setText(e.target.value)} aria-label="Текст для партнёра" /><span><Copy t={text} label="Скопировать текст" cls="g" /></span></div>}
      <p className="tiny">Следующий шаг</p>
      <div className="dsk-seg wrap ngr-st">{(['new', 'wait', 'reply', 'date', 'help'] as NgSt[]).map((s) => <button key={s} type="button" aria-pressed={p.st === s} onClick={() => act(s)}>{PST[s][0]}</button>)}
        <button type="button" onClick={() => { if (confirm(`Убрать партнёра «${p.name}»? Ссылка продолжит открывать Никах, но в списке партнёра не будет.`)) void act('off'); }}>убрать</button></div>
    </section>
  );
}

function Partners({ onChange }: { onChange: () => void }) {
  const { d, err, load } = useNg(ngPartners);
  const [f, setF] = useState<NgPF>('all');
  const [open, setOpen] = useState<number | null>(null);
  const [add, setAdd] = useState(false);
  const reload = () => { void load(); onChange(); };
  if (!d) return <p className="tiny">{err || 'Загружаю…'}</p>;
  const l = pFilter(d, f);
  return (
    <>
      <div className="ngr-top"><div className="dsk-seg wrap">{(Object.keys(PF) as NgPF[]).map((k) => <button key={k} type="button" aria-pressed={f === k} onClick={() => setF(k)}>{PF[k]}{k === 'all' ? ` ${pFilter(d, 'all').length}` : ''}</button>)}</div>
        <button type="button" className="dsk-btn g" onClick={() => setAdd(true)}>+ Партнёр</button></div>
      {add && <PartnerForm onDone={(id) => { reload(); setF('all'); if (id) setOpen(id); }} onClose={() => setAdd(false)} />}
      <section className="dsk-card">
        {!l.length && <p className="tiny">{f === 'all' ? 'Партнёров пока нет. Это имамы, свахи, ведущие женских кругов и админы групп: у каждого будет своя ссылка.' : 'Здесь пусто.'}</p>}
        {l.map((p) => {
          const [t, c] = pTag(p);
          return <div key={p.id} className="ngr-one"><button type="button" className="dsk-prow" aria-expanded={open === p.id} onClick={() => setOpen(open === p.id ? null : p.id)}>
            <i className="dsk-pav">{p.name.trim().charAt(0).toUpperCase()}</i><span><b>{p.name}</b><small>{[p.kind, p.city, p.made ? `пришло: ${ngRu(p.made, 'анкета', 'анкеты', 'анкет')}` : p.days > 0 ? `последний шаг ${ngRu(p.days, 'день', 'дня', 'дней')} назад` : ''].filter(Boolean).join(' · ')}</small></span><i className={`dsk-tag ${c}`}>{t}</i></button>
            {open === p.id && <PartnerCard p={p} reload={reload} />}</div>;
        })}
      </section>
      <p className="tiny">Партнёр видит только число анкет. Кто эти люди, ему не показываем. За анкеты не платим.</p>
    </>
  );
}

// ===== Встречи =====

const mine = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Moscow'; } catch { return 'Europe/Moscow'; } };
function MeetForm({ m, name, onDone, onClose }: { m?: NgMeet; name: string; onDone: () => void; onClose: () => void }) {
  const [tz, setTz] = useState(m?.tz ?? mine());
  const [v, setV] = useState({ title: m?.title ?? '', about: m?.about ?? '', host: m?.host ?? name, guest: m?.guest ?? '', url: m?.url ?? '', dur: String(m?.dur ?? 60), at: m ? wall(m.at, m.tz) : '' });
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => setV({ ...v, [k]: e.target.value });
  const zones = ZONES.some((z) => z[0] === tz) ? ZONES : [[tz, zoneName(tz)] as [string, string], ...ZONES];
  const save = async () => {
    const at = v.at ? fromWall(v.at.slice(0, 16), tz) : '';
    if (m && m.n > 0 && Date.parse(at) !== Date.parse(m.at) && !confirm(`Записались ${ngRu(m.n, 'сестра', 'сестры', 'сестёр')}. Всем уйдёт письмо о новом времени. Перенести?`)) return;
    setBusy(true);
    if (await run(ngMeet(m?.id ?? null, { ...v, dur: Number(v.dur), at, tz }), onDone)) onClose();
    setBusy(false);
  };
  return (
    <form className="dsk-card gold dsk-add ngr-form" onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <h3>{m ? 'Изменить встречу' : 'Новая встреча'}<i className="dsk-tag b">только сёстры</i></h3>
      <label>Тема<input value={v.title} maxLength={100} autoFocus placeholder="10 вопросов до никаха" onChange={set('title')} /></label>
      <label>О чём поговорим<textarea value={v.about} rows={3} maxLength={600} onChange={set('about')} /></label>
      <div className="ngr-two"><label>Когда<input type="datetime-local" value={v.at} onChange={set('at')} /></label>
        <label>По времени<select value={tz} onChange={(e) => setTz(e.target.value)}>{zones.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
        <label>Сколько минут<select value={v.dur} onChange={set('dur')}>{[30, 45, 60, 90, 120].map((x) => <option key={x}>{x}</option>)}</select></label></div>
      <div className="ngr-two"><label>Кто ведёт<input value={v.host} maxLength={60} onChange={set('host')} /></label><label>Гость<input value={v.guest} maxLength={80} placeholder="можно не писать" onChange={set('guest')} /></label></div>
      <label>Ссылка на Zoom или Google Meet<input type="url" value={v.url} maxLength={400} placeholder="https://" onChange={set('url')} /></label>
      <p className="tiny">Ссылку увидят только записавшиеся, за час до начала. Её можно добавить позже. Запись эфира не делаем.</p>
      <span><button type="submit" className="dsk-btn n" disabled={busy || !v.title.trim() || !v.at}>Сохранить</button><button type="button" className="dsk-btn" onClick={onClose}>Отмена</button></span>
    </form>
  );
}

function MeetDone({ m, reload }: { m: NgMeet; reload: () => void }) {
  const [came, setCame] = useState(String(m.came ?? m.came_auto));
  const [t, setT] = useState(m.result);
  return (
    <div className="dsk-add ngr-form">
      <label>Сколько пришло<input inputMode="numeric" value={came} maxLength={4} onChange={(e) => setCame(e.target.value.replace(/\D/g, ''))} /></label>
      <label>О чём говорили, что решили<textarea value={t} rows={3} maxLength={1000} placeholder="Без имён сестёр" onChange={(e) => setT(e.target.value)} /></label>
      <span><button type="button" className="dsk-btn n" disabled={!came} onClick={() => run(ngMeetAct(m.id, 'done', Number(came), t), reload)}>Сохранить итог</button></span>
    </div>
  );
}

function Questions({ m, reload }: { m: NgMeet; reload: () => void }) {
  if (!m.qs.length) return null;
  const set = async (id: string, st: 'plan' | 'imam' | 'drop', t = '') => { if (t) await navigator.clipboard.writeText(`Вопрос сестры перед встречей «${m.title}»: ${t}`).catch(() => {}); void run(ngMeetQ(id, st), reload); };
  const fresh = m.qs.filter((q) => q.st === 'new').length;
  return (
    <section className="dsk-card">
      <h3>Вопросы от сестёр до встречи{fresh > 0 && <i className="dsk-tag y">{fresh}</i>}</h3>
      {m.qs.map((q) => (
        <div key={q.id} className="dsk-row ngr-q"><span>«{q.t}»<br /><small>{q.st === 'plan' ? 'в плане встречи' : q.st === 'imam' ? 'для имама, вопрос скопирован' : 'без имени'}</small></span>
          {q.st === 'new' ? <><button type="button" className="dsk-btn" onClick={() => set(q.id, 'plan')}>Взять в план</button><button type="button" className="dsk-btn y" onClick={() => set(q.id, 'imam', q.t)}>Имаму</button></> : <i className={`dsk-tag ${q.st === 'plan' ? 'g' : 'y'}`}>{q.st === 'plan' ? 'в плане' : 'имаму'}</i>}
          <button type="button" className="dsk-x" aria-label="Убрать вопрос" onClick={() => { if (confirm('Убрать этот вопрос?')) void set(q.id, 'drop'); }}>✕</button></div>
      ))}
      <p className="tiny">Вопросы по фикху отдаём имаму, сами на них не отвечаем. Кто спросил, не видно никому.</p>
    </section>
  );
}

function MeetCard({ m, reload, post, name }: { m: NgMeet; reload: () => void; post?: (t: string) => void; name: string }) {
  const [edit, setEdit] = useState(false);
  if (edit) return <MeetForm m={m} name={name} onDone={reload} onClose={() => setEdit(false)} />;
  return (
    <>
      <section className="dsk-card gold">
        <h3>{m.over ? 'Встреча прошла' : 'Ближайшая встреча'}<i className="dsk-tag b">только сёстры</i></h3>
        <b className="ngr-big">«{m.title}»</b>
        <p>{meetWhen(m.at, m.tz)}, {zoneName(m.tz)}{m.host ? ` · ведёт ${m.host}` : ''}{m.guest ? `, гость ${m.guest}` : ''}</p>
        <Steps l={meetSteps(m)} />
        {m.over ? <MeetDone m={m} reload={reload} /> : <>
          <Dl l={[['Записались', ngRu(m.n, 'сестра', 'сестры', 'сестёр')], ['Напомним', 'за день и за час, письмом и на телефон'], ['Где эфир', m.url ? <>{m.url.replace(/^https:\/\//, '').slice(0, 60)}<br /><small>ссылку видят только записавшиеся</small></> : 'ссылки ещё нет, добавь её через «Изменить»']]} />
          <div className="dsk-btns">
            <Copy t={inviteText(m)} label="Скопировать приглашение" cls="g" />
            {post && <button type="button" className="dsk-btn" onClick={() => post(inviteText(m))}>Пост в соцсети</button>}
            <button type="button" className="dsk-btn" onClick={() => setEdit(true)}>Изменить</button>
            <a className="dsk-btn ngr-a" href={meetUrl(m)} target="_blank" rel="noreferrer">Страница записи</a>
            <button type="button" className="dsk-btn r" onClick={() => { if (confirm(m.n ? `Отменить встречу? ${ngRu(m.n, 'сестра', 'сестры', 'сестёр')} получат письмо об отмене.` : 'Отменить встречу?')) void run(ngMeetAct(m.id, 'off'), reload); }}>Отменить</button>
          </div></>}
      </section>
      <Questions m={m} reload={reload} />
    </>
  );
}

function Meets({ onChange, post, name }: { onChange: () => void; post?: (t: string) => void; name: string }) {
  const { d, err, load } = useNg(ngMeets);
  const [add, setAdd] = useState(false);
  const reload = () => { void load(); onChange(); };
  if (!d) return <p className="tiny">{err || 'Загружаю…'}</p>;
  // what waits for the result first, then the coming ones by date
  const live = d.filter((m) => !m.done_at).sort((a, b) => Date.parse(a.at) - Date.parse(b.at)), past = d.filter((m) => m.done_at);
  return (
    <>
      {!live.length && !add && <section className="dsk-card gold"><h3>Встреч пока нет</h3><p>Онлайн-разговор с сёстрами: тема, время и ссылка на Zoom или Google Meet. Запись, напоминания и вопросы без имени приложение берёт на себя.</p></section>}
      {live.map((m) => <MeetCard key={m.id} m={m} reload={reload} post={post} name={name} />)}
      {add ? <MeetForm name={name} onDone={reload} onClose={() => setAdd(false)} /> : <button type="button" className="dsk-btn n big" onClick={() => setAdd(true)}>+ Новая встреча</button>}
      {past.length > 0 && <section className="dsk-card"><h3>Прошли</h3>{past.map((m) => (
        <details key={m.id} className="ngr-past"><summary className="dsk-row"><span>«{m.title}»<br /><small>{meetWhen(m.at, m.tz)} · пришли {m.came ?? 0} из {m.n} · после встречи {ngRu(m.made, 'новая анкета', 'новые анкеты', 'новых анкет')}</small></span><i className="dsk-tag g">итог готов</i></summary>
          <MeetDone m={m} reload={reload} /></details>))}</section>}
    </>
  );
}

// ===== Истории =====

const ST: Record<NgStory['st'], [string, string]> = { ask: ['ждёт согласия', 'y'], draft: ['нужен текст', 'r'], read: ['пара читает текст', 'b'], out: ['вышла', 'g'], off: ['отозвана', ''] };
function StoryCard({ s, reload, post, member }: { s: NgStory; reload: () => void; post?: (t: string) => void; member: boolean }) {
  const [t, setT] = useState(s.t ?? '');
  const [edit, setEdit] = useState(s.st === 'draft');
  useEffect(() => { setT(s.t ?? ''); setEdit(s.st === 'draft'); }, [s.st, s.t]);
  const [tag, c] = ST[s.st];
  if (s.st === 'off') return <section className="dsk-card"><h3>История № {s.id}<i className="dsk-tag">отозвана</i></h3><p>Пара отозвала историю. С сайта она уже убрана, посты в соцсетях нужно снять.</p></section>;
  if (s.st === 'ask') return (
    <section className="dsk-card gold">
      <h3>Новая пара сообщила о никахе<i className={`dsk-tag ${c}`}>{tag}</i></h3>
      <p>Приложение спросило обоих: «Можно рассказать вашу историю без имён?»</p>
      <Steps l={storySteps(s)} />
      <p className="tiny">Пока нет двух «да», видно только эту строку.</p>
    </section>
  );
  const send = async (go: boolean) => { if (await run(ngStory(s.id, t, go), reload) && go) setEdit(false); };
  return (
    <section className="dsk-card">
      <h3>История № {s.id}<i className={`dsk-tag ${c}`}>{tag}{s.st === 'read' && s.oks ? ' · 1 из 2 согласен' : ''}</i></h3>
      <Steps l={storySteps(s)} />
      {(s.words?.length ?? 0) > 0 && s.st !== 'out' && <div className="ngr-words"><small>Что они написали сами</small>{s.words!.map((w) => <p key={w}>«{w}»</p>)}</div>}
      {edit ? <div className="dsk-add">
        <textarea value={t} rows={6} maxLength={1200} placeholder="Как познакомились, что помогло, чему научились. Без имён, города и фото." aria-label="Текст истории" onChange={(e) => setT(e.target.value)} />
        <span><button type="button" className="dsk-btn n" disabled={t.trim().length < 40} onClick={() => send(true)}>Отправить паре</button><button type="button" className="dsk-btn" onClick={() => send(false)}>Сохранить черновик</button></span>
      </div> : <blockquote className="ngr-story">{s.t}</blockquote>}
      {s.fixed === 'pair' && s.st === 'read' && <p className="tiny">Пара поправила текст сама.</p>}
      <p className="tiny">Без имён, города и фото. Последнее слово у пары: можно поправить или отказаться.</p>
      <div className="dsk-btns">{s.st === 'read' && !edit && <button type="button" className="dsk-btn" onClick={() => setEdit(true)}>Изменить</button>}
        {s.st === 'out' && s.soc && post && <button type="button" className="dsk-btn n" onClick={() => post(s.t ?? '')}>Пост в соцсети</button>}
        {member && s.st !== 'out' && <AskOwner refTo={{ k: 'nikah', id: `story${s.id}`, t: `История № ${s.id}` }} />}</div>
      <h3>{s.st === 'out' ? 'Где показана' : 'Где покажем, когда пара одобрит'}</h3>
      {([['site', 'Страница Никаха', 'блок «Истории пар»'], ['soc', 'Соцсети', 'черновик у Сафира, публикует человек']] as ['site' | 'soc', string, string][]).map(([k, l, sub]) => (
        <div key={k} className="dsk-row"><span>{l}<br /><small>{sub}</small></span><button type="button" role="switch" aria-checked={s[k]} aria-label={l} className={`hqx-sw${s[k] ? '' : ' off'}`} onClick={() => run(ngStoryWhere(s.id, k === 'site' ? !s.site : s.site, k === 'soc' ? !s.soc : s.soc), reload)} /></div>
      ))}
    </section>
  );
}

function Stories({ onChange, post, member }: { onChange: () => void; post?: (t: string) => void; member: boolean }) {
  const { d, err, load } = useNg(ngStories);
  const reload = () => { void load(); onChange(); };
  if (!d) return <p className="tiny">{err || 'Загружаю…'}</p>;
  return (
    <>
      {!d.length && <section className="dsk-card gold"><h3>Историй пока нет</h3><p>Когда пара нажмёт «Мы заключили никах», приложение само спросит обоих, можно ли рассказать их историю без имён. После двух «да» история появится здесь.</p></section>}
      {d.map((s) => <StoryCard key={s.id} s={s} reload={reload} post={post} member={member} />)}
      <section className="dsk-card"><p><b>Пара может отозвать историю.</b> Тогда на сайте она исчезает сразу, а в «Мой день» приходит задача снять посты. Придуманных историй не пишем.</p></section>
    </>
  );
}

// ===== Обзор (the owner) =====

function Weeks({ l }: { l: NgAll['weeks'] }) {
  const max = Math.max(1, ...l.flatMap((w) => [w.f, w.m]));
  return (
    <section className="dsk-card">
      <h3>По неделям</h3>
      <div className="ngr-weeks">{l.map((w, i) => (
        <div key={w.week}><span className="ngr-cols">{([['f', w.f, 'сёстры'], ['m', w.m, 'братья']] as [string, number, string][]).map(([k, n, t]) => <span key={k} title={`${t}: ${n}`}><em>{n}</em><i className={k} style={{ height: `${Math.round((64 * n) / max)}px` }} /></span>)}</span>
          <small>{i === l.length - 1 ? 'эта' : `с ${new Date(`${w.week}T12:00:00Z`).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' })}`}</small></div>
      ))}</div>
      <p className="ngr-leg"><i className="f" />новые сёстры <i className="m" />новые братья</p>
    </section>
  );
}

function Overview({ a, go, reload, write }: { a: NgAll; go: (t: Tab) => void; reload: () => void; write?: (email: string) => void }) {
  const [edit, setEdit] = useState(false);
  const g = a.goal, t = a.team, who = a.desk[0];
  return (
    <>
      <div className="dsk-nums">{([[g.set ? `${g.got} / ${g.n}` : 'нет', g.set ? `цель недели, ${place(g.country)}` : 'цели на неделю'], [a.f + a.m, `анкет: ${ngRu(a.f, 'сестра', 'сестры', 'сестёр')}, ${ngRu(a.m, 'брат', 'брата', 'братьев')}`], [a.rooms, 'знакомств за неделю'], [a.done, 'никахов']] as [ReactNode, string][]).map(([n, l]) => <div key={l}><b>{n}</b><span>{l}</span></div>)}</div>
      <div className="dsk-2">
        <Weeks l={a.weeks} />
        <section className="dsk-card">
          <h3>{who ? `Что делает ${who.name}` : 'Что сделано'}</h3>
          {([['part', 'Партнёры', t.fresh ? `${ngRu(t.fresh, 'новый', 'новых', 'новых')} за неделю, помогают ${t.help}` : `помогают ${t.help}`, t.partners],
            ['meet', 'Встречи', t.meet ? `записались ${t.meet.n}` : 'ближайшей нет', t.meet ? new Date(t.meet.at).toLocaleDateString('ru-RU', { timeZone: t.meet.tz, day: 'numeric', month: 'short' }) : '–'],
            ['story', 'Истории', t.asks ? `ждём согласия: ${t.asks}` : t.stories ? 'готовим текст' : 'ждём пару', t.out]] as [Tab, string, string, ReactNode][]).map(([k, l, s, n]) => (
            <button key={k} type="button" className="dsk-prow" onClick={() => go(k)}><span><b>{l}</b><small>{s}</small></span><b>{n}</b></button>))}
        </section>
      </div>
      <section className="dsk-card">
        <h3>Требует внимания</h3>
        {!a.attn.length && <p className="tiny">Всё спокойно.</p>}
        {a.attn.map((x, i) => <div key={i} className="dsk-row"><span>{x.t}<br /><small>{x.s}</small></span>{x.work ? <i className="dsk-tag g">в работе</i> : <button type="button" className="dsk-btn" onClick={() => go(x.go)}>Открыть</button>}</div>)}
        {write && who && <button type="button" className="dsk-btn y" onClick={() => write(who.email)}>Написать: {who.name}</button>}
      </section>
      <section className="dsk-card">
        <h3>Страна и цель</h3>
        {edit ? <GoalForm a={a} onDone={reload} onClose={() => setEdit(false)} /> : <>
          <p>{g.set ? `${place(g.country)}, ${g.n} ${WHO[g.who!]} в неделю.${g.by ? ` Цель от: ${g.by}.` : ''}` : 'Цель на эту неделю не поставлена.'}</p>
          <span className="dsk-btns"><button type="button" className="dsk-btn" onClick={() => setEdit(true)}>{g.set ? 'Поправить цель' : 'Поставить цель'}</button><button type="button" className="dsk-btn n" onClick={() => go('goal')}>Открыть, как видит {who?.name || 'команда'}</button></span></>}
      </section>
      {!who && <p className="tiny">Право «Никах» пока ни у кого в команде не включено, раздел видишь только ты.</p>}
    </>
  );
}

// ===== the page =====

type Tab = 'view' | NgTab;
const T: Record<Tab, string> = { view: 'Обзор', goal: 'Цель', part: 'Партнёры', meet: 'Встречи', story: 'Истории' };

export function NkGrow({ member, post, write, onChange, name = '' }: GrowProps & { name?: string }) {
  const { d: a, err, load } = useNg(ngAll);
  const [tab, setTab] = useState<Tab>(member ? 'goal' : 'view');
  const reload = () => { void load(); onChange(); };
  const go = (t: Tab) => { setTab(t); window.scrollTo(0, 0); if (t === 'view' || t === 'goal') void load(); };
  const tabs: Tab[] = member ? ['goal', 'part', 'meet', 'story'] : ['view', 'part', 'meet', 'story'];
  return (
    <div className="hqx-body dsk ngr">
      <div className="dsk-hello"><h2>Рост Никаха</h2><div className="dsk-seg wrap">{tabs.map((t) => <button key={t} type="button" aria-pressed={tab === t || (t === 'view' && tab === 'goal')} onClick={() => go(t)}>{T[t]}</button>)}</div></div>
      {tab === 'part' ? <Partners onChange={reload} /> : tab === 'meet' ? <Meets onChange={reload} post={post} name={name} /> : tab === 'story' ? <Stories onChange={reload} post={post} member={member} />
        : !a ? <p className="tiny">{err || 'Считаю…'}</p> : tab === 'goal' ? <>{!member && <button type="button" className="link-btn ngr-back" onClick={() => go('view')}>‹ К обзору</button>}<Goal a={a} reload={reload} member={member} />{member && a.attn.some((x) => x.go !== 'goal' && !x.work) && <section className="dsk-card"><h3>Ждёт тебя</h3>{a.attn.filter((x) => x.go !== 'goal' && !x.work).map((x, i) => <div key={i} className="dsk-row"><span>{x.t}<br /><small>{x.s}</small></span><button type="button" className="dsk-btn" onClick={() => go(x.go)}>Открыть</button></div>)}</section>}</>
          : <Overview a={a} go={go} reload={reload} write={write} />}
    </div>
  );
}
