import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { secInfo } from '../sections';
import { countryName, flag } from '../team';
import { hqBlock, hqDelete, hqNewsEmails, hqPeople, hqUser, type Card, type Filter2, type People2, type Person2, type Step2, type Why } from '../hqData';
import { SRC_KIND } from '../srcKind';

// Штаб → «Пользователи» (07.12.2026, макет /mnt/project-files/hq-analytics/mockup.png, экраны 3, 4, 5, 7). Super-admin only:
// the server (lm_hq_users…) answers nobody else. Opening a card, blocking, deleting and the newsletter export are written
// to the journal by the server, with the nick, never the email. Faith data (marks, habits, nikah, cycle, messages) is
// not returned by the server at all.
// 28.12.2026 (макет /mnt/project-files/hq-users-more/mockup.png): sex, country, language, where from and the step where the
// person stopped, each in its own column; tiles; «Портрет» without names (HqPortrait.tsx). Before hq-users-more.sql is
// run the old list answers: the new tiles, filters and columns stay hidden.

const HqPortrait = lazy(() => import('./HqPortrait').then((m) => ({ default: m.HqPortrait })));

const MAIN: [Filter2, string][] = [['all', 'Все'], ['in', 'Вошли'], ['nocode', 'Не ввели код'], ['new', 'Новые 7 дн'], ['nonick', 'Без ника'], ['nocircle', 'Без круга'], ['away', 'Не были 14 дн'], ['sis', 'Сёстры'], ['bro', 'Братья']];
const REST: [Filter2, string][] = [['google', 'Google'], ['email', 'Код'], ['news', 'С рассылкой'], ['blocked', '⛔ Блок'], ['guests', 'Гости с ником']];
const OLD = [MAIN[0], MAIN[3], ...REST];
/** Where the person stopped: words for a man (or not known) and for a woman. */
const STEP: Record<Exclude<Step2, ''>, [string, string, string]> = {
  code: ['Не ввёл код', 'Не ввела код', 'no'], nick: ['Нет ника', 'Нет ника', 'wait'], circle: ['Нет круга', 'Нет круга', 'wait'],
  install: ['Не установил', 'Не установила', 'wait'], remind: ['Нет напоминаний', 'Нет напоминаний', 'wait'], done: ['Все шаги', 'Все шаги', 'ok'],
};
const DEVICE: Record<string, string> = { ios: 'iPhone', android: 'Android', desktop: 'компьютер' };
const srcName = (k: string) => (k && k !== 'none' ? SRC_KIND[k] ?? k : '');
const land = (k: string) => (k ? `${flag(k)} ${countryName(k)}` : '');
const COLORS = ['#2f7a52', '#7a2e4a', '#244a7a', '#b8862c', '#3d4c66', '#13294b', '#8a5a2e'];
const color = (s: string) => COLORS[[...s].reduce((a, c) => a + c.charCodeAt(0), 0) % COLORS.length];
const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: '2-digit' }) : '—');
const full = (iso: string | null) => (iso ? new Date(iso).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—');
const ago = (iso: string | null) => {
  if (!iso) return '—';
  const m = Math.round((Date.now() - Date.parse(iso)) / 60000);
  return m < 3 ? 'сейчас' : m < 60 ? `${m} мин` : m < 1440 ? `${Math.round(m / 60)} ч` : m < 2880 ? 'вчера' : `${Math.round(m / 1440)} дн`;
};
const short = (e: string | null) => { if (!e) return 'без почты'; const [a, b] = e.split('@'); return a.length > 9 ? `${a.slice(0, 8)}…@${b}` : e; };
const who = (p: { nick: string | null; name: string }) => (p.nick ? `@${p.nick}` : p.name || 'без ника');
const sex = (g: string) => (g === 'm' || g === 'brother' ? 'брат' : g === 'f' || g === 'sister' ? 'сестра' : '');
const WHY: Record<string, string> = { landing: 'лендинг', streak: 'серия дней', circle: 'приглашение в круг', install: 'установка на телефон', pay: 'оплата', profile: 'профиль', other: 'другое' };

function Av({ p, size = 38 }: { p: { nick: string | null; name: string; email: string | null }; size?: number }) {
  const s = p.nick || p.name || p.email || '?';
  return <span className="hqx-av" style={{ width: size, height: size, fontSize: size * 0.4, background: color(s), color: '#fff' }}>{(p.nick || p.name || '—').charAt(0).toUpperCase()}</span>;
}
const None = ({ t = 'не знаем' }: { t?: string }) => <i className="hqx-u-none">{t}</i>;
function StepTag({ p }: { p: { step?: Step2; gender: string } }) {
  if (!p.step) return <None />;
  const [m, f, tone] = STEP[p.step];
  return <span className={`hqx-u-tag ${tone}`}>{sex(p.gender) === 'сестра' ? f : m}</span>;
}
const G = () => <span className="hqx-u-g" title="Вход через Google">G</span>;

function useWide(px: number) {
  const q = `(min-width: ${px}px)`;
  const [w, setW] = useState(() => typeof matchMedia !== 'undefined' && matchMedia(q).matches);
  useEffect(() => { const m = matchMedia(q); const f = () => setW(m.matches); m.addEventListener('change', f); return () => m.removeEventListener('change', f); }, [q]);
  return w;
}

// ===== карточка человека =====

/** true = done, false = not done, null = the phone has not told yet. */
const steps = (c: Card): [string, boolean | null][] => {
  const f = c.gender === 'f';
  const list: [string, boolean | null][] = [[f ? 'Вошла' : 'Вошёл', Boolean(c.inn)], ['Ник', Boolean(c.nick)], ['Круг', c.circles.length > 0]];
  if (c.device !== 'desktop' || c.installed) list.push([f ? 'Установила' : 'Установил', c.known ? c.installed ?? null : null]);
  return [...list, ['Напоминания', c.known ? Boolean(c.remind) : null], ['Рассылка', Boolean(c.mail?.news)]];
};

function CardView({ k, onClose, onChanged }: { k: string; onClose: () => void; onChanged: () => void }) {
  const [c, setC] = useState<Card | null | undefined>(undefined);
  const [at] = useState(() => new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }));
  const [ask, setAsk] = useState<'' | 'block' | 'del'>('');
  const [why, setWhy] = useState<Why>('gdpr');
  const [conf, setConf] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const load = () => hqUser(k).then(setC).catch(() => setC(null));
  useEffect(() => { setC(undefined); setAsk(''); setMsg(''); setConf(''); void load(); }, [k]); // eslint-disable-line react-hooks/exhaustive-deps

  if (c === undefined) return <p className="tiny">Открываю карточку…</p>;
  if (!c) return <p className="tiny">Человека не нашли (возможно, уже удалён).</p>;
  const want = (c.nick ?? (c.email ?? '').split('@')[0]).toLowerCase();
  const rep = c.reports.dm + c.reports.chat + c.reports.posts + c.reports.stories;
  const block = async (days: number) => {
    setBusy(true); setMsg('');
    const r = await hqBlock(c.key, days).catch(() => null);
    setBusy(false); setAsk('');
    if (r?.ok) { setMsg(days === 0 ? 'Блок снят.' : 'Заблокирован. Записано в журнал.'); void load(); onChanged(); return; }
    setMsg({ super: 'Супер-админа заблокировать нельзя.', guest: 'У гостя нет аккаунта: блокировать нечего, можно только удалить.', db: `База не дала: ${r?.msg ?? ''}` }[r?.error ?? ''] ?? 'Не получилось.');
  };
  const del = async () => {
    setBusy(true); setMsg('');
    const r = await hqDelete(c.key, why, conf).catch(() => null);
    setBusy(false);
    if (r?.ok) { onChanged(); onClose(); return; }
    setMsg({ confirm: 'Ник не совпал.', team: 'Это человек из команды Штаба: сначала убери его из «Команды».', db: `База не дала удалить, ничего не удалено: ${r?.msg ?? ''}` }[r?.error ?? ''] ?? 'Не получилось.');
  };

  return (
    <div className="hqx-u-card">
      <div className="hqx-u-head">
        <button type="button" className="hqx-u-x" onClick={onClose} aria-label="Закрыть">‹</button>
        <Av p={c} size={44} />
        <div><b>{who(c)}{c.banned && <span className="hqx-u-tag no">блок</span>}</b><small>{[c.name && c.nick ? c.name : '', sex(c.gender), c.more ? '' : c.city].filter(Boolean).join(' · ') || '—'}</small></div>
      </div>
      <div className="hqx-u-kv">
        {c.more && <><span>Пол</span><b>{sex(c.gender) || <None t="не указан" />}</b>
          <span>Страна</span><b>{land(c.country ?? '') || <None />}</b>
          <span>Язык</span><b>{c.lang ? c.lang.toUpperCase() : <None />}</b>
          <span>Откуда</span><b>{srcName(c.src ?? '') || <None />}</b>
          <span>Устройство</span><b>{c.device ? `${DEVICE[c.device] ?? c.device}${c.installed ? ', установлено' : c.installed === false ? ', не установлено' : ''}` : <None />}</b></>}
        <span>Почта</span><b>{c.email ?? 'нет (гость, не входил)'}</b>
        <span>Вход</span><b>{c.provider === 'google' ? <><G /> Google</> : c.provider === 'email' ? '✉ код из письма' : 'гость'}{c.pw ? ' · пароль задан' : ''}</b>
        <span>Создан</span><b>{full(c.created)}</b>
        <span>Последний вход</span><b>{c.last_in ? full(c.last_in) : '—'}</b>
        <span>Был в приложении</span><b>{c.seen ? `${ago(c.seen)} назад`.replace('сейчас назад', 'сейчас').replace('вчера назад', 'вчера') : c.more ? <None t={c.gender === 'f' ? 'не заходила' : 'не заходил'} /> : '—'}</b>
        {c.mail?.why && <><span>Откуда почта</span><b>{WHY[c.mail.why] ?? c.mail.why}</b></>}
        {!c.more && c.lang && <><span>Язык</span><b>{c.lang.toUpperCase()}</b></>}
        {c.banned && <><span>Блок до</span><b>{new Date(c.banned).getFullYear() > 2100 ? 'навсегда' : full(c.banned)}</b></>}
      </div>
      {c.more && c.provider !== 'guest' && <><div className="hqx-sec">Шаги</div>
        <div className="hqx-u-tags">{steps(c).map(([t, v]) => <span key={t} className={`hqx-u-tag ${v ? 'ok' : v === false ? 'wait' : ''}`}>{v ? '✓ ' : v === false ? '✕ ' : '? '}{t}</span>)}</div>
        {!c.known && c.inn && <p className="tiny">Знаком «?» отмечено то, что узнаем, когда человек снова откроет приложение.</p>}</>}
      <div className="hqx-sec">Согласия</div>
      <div className="hqx-u-tags">
        {c.consent ? <span className="hqx-u-tag ok">Условия и приватность · {c.consent.ver.split('-').reverse().join('.')}</span> : <span className="hqx-u-tag">Документы: нет записи</span>}
        {c.consent && <span className={`hqx-u-tag ${c.consent.faith ? 'ok' : ''}`}>Данные о вере · {c.consent.faith ? 'да' : 'нет'}</span>}
        <span className={`hqx-u-tag ${c.mail?.news ? 'ok' : ''}`}>Рассылка · {c.mail?.news ? `да${c.mail.news_at ? `, с ${day(c.mail.news_at)}` : ''}` : 'нет'}</span>
      </div>
      <div className="hqx-sec">Круги · {c.circles.length} <i className={rep ? 'bad' : ''}>жалобы · {rep}</i></div>
      <div className="hqx-u-list">
        {c.circles.length === 0 ? <span className="tiny">Ни в одном круге.</span> : c.circles.map((x) => (
          <div key={x.code}>{x.title || (x.kind ? `Круг «${secInfo(x.kind).t}»` : 'Круг')} <small>{x.owner ? 'владелец' : 'участник'} · {x.n} чел.</small></div>
        ))}
        {rep > 0 && <div className="bad">Жалобы на него: в личке {c.reports.dm}, в чатах {c.reports.chat}, на посты {c.reports.posts}, на сторис {c.reports.stories}. Разбор — в «Помощниках» → Решить.</div>}
      </div>
      <div className="hqx-u-hide"><b>Не показываем:</b> какие разделы открывает именно этот человек, отметки намаза и Корана, привычки, анкету никаха, «Мой цикл», переписку. Это особые данные; их видит только сам человек.</div>
      <div className="hqx-u-acts">
        {c.email && <a className="hqx-u-a" href={`mailto:${c.email}`}>✉ Написать</a>}
        {c.provider !== 'guest' && (c.banned ? <button type="button" className="hqx-u-a n" disabled={busy} onClick={() => block(0)}>Снять блок</button>
          : <button type="button" className="hqx-u-a n" onClick={() => setAsk(ask === 'block' ? '' : 'block')}>⛔ Заблокировать</button>)}
        <button type="button" className="hqx-u-a r" onClick={() => setAsk(ask === 'del' ? '' : 'del')}>🗑 Удалить</button>
      </div>
      {ask === 'block' && <div className="hqx-u-box">
        <b>Заблокировать {who(c)}?</b>
        <p className="tiny">Человек не сможет войти. Уже открытый вход закончится в течение часа. Снимается одной кнопкой.</p>
        <div className="hqx-chips">{([[7, '7 дней'], [30, '30 дней'], [-1, 'Навсегда']] as [number, string][]).map(([n, l]) => <button type="button" key={n} disabled={busy} className="hqx-chip" onClick={() => block(n)}>{l}</button>)}</div>
      </div>}
      {ask === 'del' && <div className="hqx-u-box red">
        <b>Удалить {who(c)} навсегда?</b>
        <p className="tiny">Удаляются: профиль, почта, согласия, копия в облаке, его сообщения и посты в кругах, анкета никаха. Круги, где он владелец, переходят следующему участнику. Отменить нельзя.</p>
        <div className="hqx-chips">{([['gdpr', 'Просьба человека (GDPR)'], ['rules', 'Нарушение правил'], ['robot', 'Робот / спам']] as [Why, string][]).map(([w, l]) => <button type="button" key={w} className={`hqx-chip${why === w ? ' on' : ''}`} onClick={() => setWhy(w)}>{l}</button>)}</div>
        <label className="hqx-field"><small>Чтобы подтвердить, напиши {c.nick ? 'ник' : 'почту до знака @'}: {want}</small><input value={conf} onChange={(e) => setConf(e.target.value)} autoCapitalize="off" autoCorrect="off" /></label>
        <button type="button" className="hqx-btn hqx-u-del" disabled={busy || conf.trim().replace(/^@/, '').toLowerCase() !== want} onClick={del}>{busy ? '…' : 'Удалить навсегда'}</button>
        <p className="tiny">В журнал попадёт: кто, когда и почему удалил. Сама почта в журнале не хранится.</p>
      </div>}
      {msg && <p className="hqx-note">{msg}</p>}
      <div className="hqx-u-eye">👁 Просмотр записан в журнал · {at}</div>
    </div>
  );
}

// ===== список =====

export function HqUsers() {
  const [q, setQ] = useState('');
  const [qq, setQq] = useState('');
  const [f, setF] = useState<Filter2>('all');
  const [d, setD] = useState<People2 | null>(null);
  const [rows, setRows] = useState<Person2[]>([]);
  const [err, setErr] = useState('');
  const [cc, setCc] = useState('');
  const [src, setSrc] = useState('');
  const [more, setMore] = useState(false);
  const [view, setView] = useState<'list' | 'all'>('list');
  const [open, setOpen] = useState<string | null>(null);
  const [exp, setExp] = useState('');
  const wide = useWide(1100);
  const tmr = useRef<number | undefined>(undefined);
  const onQ = (v: string) => { setQ(v); window.clearTimeout(tmr.current); tmr.current = window.setTimeout(() => setQq(v.trim()), 300); };
  const turn = useRef(0); // a slow answer to an earlier filter must not replace the newer one
  const load = (off = 0) => { const my = ++turn.current; return hqPeople(qq, f, cc, src, off).then((x) => {
    if (my !== turn.current) return;
    if (!x) { setErr('Список людей видит только супер-админ, вошедший кодом.'); return; }
    setErr(''); setD(x); setRows((r) => (off ? [...r, ...x.rows] : x.rows));
  }).catch((e) => { if (my === turn.current) setErr(String((e as Error).message) === '404' ? 'Нужно один раз запустить hq-users.sql в Supabase.' : 'Не получилось загрузить. Попробуй ещё раз.'); }); };
  useEffect(() => { void load(0); }, [qq, f, cc, src]); // eslint-disable-line react-hooks/exhaustive-deps

  const csv = async () => {
    setExp('…');
    const list = await hqNewsEmails().catch(() => null);
    if (!list) { setExp('Не получилось.'); return; }
    const esc = (s: string) => `"${s.replace(/"/g, '""')}"`;
    const body = ['email,nick,name,since', ...list.map((x) => [x.email, x.nick ?? '', x.name, x.since ? x.since.slice(0, 10) : ''].map(esc).join(','))].join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([`﻿${body}`], { type: 'text/csv;charset=utf-8' }));
    a.download = `living-muslim-newsletter-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    setExp(`Скачано: ${list.length}. Записано в журнал.`);
  };

  const card = open && <CardView k={open} onClose={() => setOpen(null)} onChanged={() => void load(0)} />;
  const t = d?.tiles;
  const chip = ([k, l]: [Filter2, string]) => <button type="button" key={k} className={`hqx-chip${f === k ? ' on' : k === 'nocode' ? ' hqx-u-red' : ''}`} onClick={() => setF(k)}>{l}{d ? ` · ${d.counts[k] ?? 0}` : ''}</button>;
  const pick = (label: string, all: string, v: string, set: (x: string) => void, list: { k: string; n: number }[], name: (k: string) => string) => (
    <select className={`hqx-chip${v ? ' on' : ''}`} aria-label={label} value={v} onChange={(e) => set(e.target.value)}>
      <option value="">{v ? all : `${label} ▾`}</option>{list.map((x) => <option key={x.k} value={x.k}>{name(x.k)} · {x.n}</option>)}
    </select>);
  return (
    <div className={`hqx-body hqx-u${d && !d.old ? ' v2' : ''}${wide && open ? ' has-card' : ''}`}>
      <div className="hqx-u-lock">🔒 Видишь только ты. Каждое открытие карточки, блок, удаление и выгрузка — в журнал.</div>
      {d && !d.old && <div className="hqx-fn-seg hqx-st-seg">
        <button type="button" aria-pressed={view === 'list'} onClick={() => setView('list')}>Люди</button>
        <button type="button" aria-pressed={view === 'all'} onClick={() => setView('all')}>Портрет аудитории</button>
      </div>}
      {view === 'all' ? <Suspense fallback={<p className="tiny">Загружаю…</p>}><HqPortrait /></Suspense> : <>
      {t && <div className="hqx-st-tiles">
        <div className="hqx-st-tile"><span>Вошли</span><b>{t.inn}</b><small>настоящие аккаунты</small></div>
        <div className="hqx-st-tile"><span>Не ввели код</span><b>{t.nocode}</b><small>оставили почту, но не вошли</small></div>
        <div className="hqx-st-tile"><span>Были за 7 дней</span><b>{t.week}</b><small>из тех, кто вошёл</small></div>
        <div className="hqx-st-tile"><span>Вернулись через неделю</span><b>{t.back}</b><small>из {t.old}, кому больше 7 дней</small></div>
      </div>}
      <div className="hqx-u-top">
        <input className="hqx-u-q" type="search" placeholder="🔍 Ник, имя или почта" value={q} onChange={(e) => onQ(e.target.value)} />
        <button type="button" className="hqx-btn o hqx-u-exp" onClick={csv} disabled={exp === '…'}>⬇ Почты для рассылки{d ? ` · ${d.counts.news}` : ''}</button>
      </div>
      {exp && exp !== '…' && <p className="tiny">{exp} Только те, кто подтвердил почту и согласился на рассылку.</p>}
      <div className="hqx-chips">
        {(d?.old ? OLD : MAIN).map(chip)}
        {d && !d.old && <>
          {pick('Страна', 'Все страны', cc, setCc, d.ccs ?? [], (k) => (k === '?' ? 'не знаем' : countryName(k)))}
          {pick('Откуда', 'Отовсюду', src, setSrc, d.srcs ?? [], (k) => srcName(k) || 'не знаем')}
          <button type="button" className="hqx-chip" aria-expanded={more} onClick={() => setMore(!more)}>{more ? 'Меньше' : 'Ещё'}</button>
          {(more || REST.some(([k]) => k === f)) && REST.map(chip)}
        </>}
      </div>
      {err && <p className="hqx-note">{err}</p>}
      <div className="hqx-u-split">
        <div className="hqx-u-rows">
          <div className="hqx-u-row hd"><span /><span>Ник</span><span>Почта</span><span>Пол</span>{d?.old ? <><span>Вход</span><span>Создан</span></> : <><span>Страна</span><span className="hqx-u-lg">Язык</span><span className="hqx-u-fr">Откуда пришёл</span><span>Где остановился</span></>}<span>Был</span></div>
          {!d && !err ? <p className="tiny">Загружаю людей…</p> : rows.length === 0 && !err ? <p className="tiny">Никого не нашли.</p> : rows.map((p) => (
            <button type="button" key={p.key} className={`hqx-u-row${open === p.key ? ' on' : ''}`} onClick={() => setOpen(p.key)}>
              <Av p={p} />
              <span className="hqx-u-nk">{p.nick ? `@${p.nick}` : <i>без ника</i>}{p.provider === 'google' && <G />}{p.banned && <span className="hqx-u-tag no">блок</span>}</span>
              <span className="hqx-u-ml"><span className="hqx-u-s">{short(p.email)}</span><span className="hqx-u-f">{p.email ?? '—'}</span></span>
              <span className="hqx-u-sx">{sex(p.gender) || <None t="не указан" />}</span>
              {d?.old ? <>
                <span className="hqx-u-in">{p.provider === 'google' ? 'Google' : p.provider === 'email' ? '✉ код' : 'гость'}</span>
                <span className="hqx-u-rg"><span className="hqx-u-s">с </span>{day(p.created)}</span>
              </> : <>
                <span className="hqx-u-ld">{land(p.country) || <None />}</span>
                <span className="hqx-u-lg">{p.lang ? p.lang.toUpperCase() : <None />}</span>
                <span className="hqx-u-fr">{srcName(p.src) || <None />}</span>
                <span className="hqx-u-ct">{[sex(p.gender), land(p.country), p.lang.toUpperCase(), srcName(p.src)].filter(Boolean).join(' · ')}</span>
                <span className="hqx-u-st"><StepTag p={p} /></span>
              </>}
              <span className="hqx-u-sn">{p.seen ? ago(p.seen) : <None t={p.gender === 'f' ? 'не заходила' : 'не заходил'} />}</span>
            </button>
          ))}
          {d && rows.length < d.total && <button type="button" className="hqx-btn o" onClick={() => void load(rows.length)}>Ещё ({d.total - rows.length})</button>}
          {d && <p className="tiny hqx-u-n">Показаны {rows.length} из {d.total}.</p>}
        </div>
        {wide && card && <aside className="hqx-u-side">{card}</aside>}
      </div>
      </>}
      {view === 'list' && !wide && card && <div className="hqx-dim" onClick={() => setOpen(null)}><div className="hqx-sheet" onClick={(e) => e.stopPropagation()}><div className="hqx-grab" />{card}</div></div>}
    </div>
  );
}
