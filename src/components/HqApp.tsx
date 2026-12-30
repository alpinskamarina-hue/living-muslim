import { ideaFromUrl, ideaGet, openIdea, useIdeaNews } from '../ideas';
import { Ideas } from './Ideas';
import { Fragment, lazy, Suspense, useEffect, useRef, useState } from 'react';
import { authMe, loginInfo, pwLikeMail, sendCode, setPassword, signOut, verifyCode } from '../auth';
import { humanToken, warmHuman } from '../human';
import {
  COUNTRIES, NEVER, rememberTeam, ROLES, SECTIONS, countryName, flag, inviteMail, moveAccept, moveCancel, moveStart, roleName, teamFreeze, teamJournal,
  teamList, teamMe, teamPut, teamSwitch, teamUndo, type LogRow, type Lvl, type Me, type Member, type Perms, type Role,
} from '../team';
import { deskInbox, type DeskInbox } from '../desk';
import { hereText, secName, useHere, type Here, type HereAll } from '../hqHere';
import { hqLoad } from '../hqCache';
import { useNgN } from '../nkGrow';
import { Dot, MemberDesk, MyChat, MyDay, MyNikah, MySafir, useDesk } from './Desk';

// «Штаб» команды на своём адресе living-muslim.app/hq (07.12.2026, макет /mnt/project-files/hq-roles/mockup.png утверждён).
// Вход: почта + пароль, потом код из письма (сервер пускает только сессию, открытую кодом за последние 30 дней).
// Первый вход и «Забыли пароль?» (26.12.2026): код из письма, потом новый пароль. Человек команды без пароля дальше не проходит.
// Супер-админ: вкладки «Помощники» (весь прежний Штаб), «Стратегия», «Аналитика», «Пользователи», «Команда» (бывшие «Люди»), «Журнал», «Настройки». Остальные люди команды видят
// только свои разделы. Права проверяет supabase/team.sql, не эта страница.

const AdminPage = lazy(() => import('./Admin').then((m) => ({ default: m.AdminPage })));
// the Штаб's code starts downloading together with the check of the role, not after it (14.12.2026)
if (authMe()) void import('./Admin').catch(() => {});
const LoginWays = lazy(() => import('./PasswordSheet').then((m) => ({ default: m.LoginWays })));
// «Аналитика» (numbers, for roles with «stats» too) and «Пользователи» (super-admin only), 07.12.2026: supabase/hq-users.sql.
const HqStats = lazy(() => import('./HqStats').then((m) => ({ default: m.HqStats })));
// «Стратегия»: the plan to be named by ChatGPT, Claude and Gemini (28.12.2026, super-admin only): supabase/strategy.sql.
const HqStrategy = lazy(() => import('./HqStrategy').then((m) => ({ default: m.HqStrategy })));
const HqUsers = lazy(() => import('./HqUsers').then((m) => ({ default: m.HqUsers })));

const NkGrow = lazy(() => import('./NkGrow').then((m) => ({ default: m.NkGrow })));
/** A new post of Сафир with this text already in it (components/SafirNewPost.tsx). */
const postText = (t: string) => { try { sessionStorage.setItem('lm.sfNew', '1'); sessionStorage.setItem('lm.sfText', t); } catch { /* */ } };

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';

const ROLE_COLOR: Record<Role, string> = { super: '#13294b', country: '#2f7a52', mod: '#3d4c66', journalist: '#b8862c', marketer: '#7a2e4a', smm: '#8a3b62', dev: '#244a7a', custom: '#8a7a5a' };
const LVL_FULL: Lvl[] = ['none', 'do'];
const LVL: [Lvl, string][] = [['none', 'Нет'], ['view', 'Видит'], ['ask', 'С «утв.»'], ['do', 'Делает']];
const lvlName = (l?: Lvl) => LVL.find((x) => x[0] === (l ?? 'none'))?.[1] ?? 'Нет';
const ago = (iso: string | null) => {
  if (!iso) return 'ещё не входил';
  const m = Math.round((Date.now() - Date.parse(iso)) / 60000);
  return m < 2 ? 'сейчас в Штабе' : m < 60 ? `был ${m} мин назад` : m < 1440 ? `был ${Math.round(m / 60)} ч назад` : `был ${new Date(iso).toLocaleDateString('ru-RU')}`;
};
const tm = (iso: string) => new Date(iso).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

function Av({ name, role, size = 38, here }: { name: string; role: Role; size?: number; here?: Here | null }) {
  return <span className="hqx-av" style={{ width: size, height: size, fontSize: size * 0.4, background: ROLE_COLOR[role], color: role === 'super' ? '#f1d896' : '#fff' }}>{(name || '?').trim().charAt(0).toUpperCase()}<Dot h={here} /></span>;
}
const Badge = ({ role }: { role: Role }) => <span className={`hqx-role hqx-r-${role}`}>{roleName(role)}</span>;

// ===== вход =====

/** How the person came in: with the password, for the first time, or without remembering the password. */
type Why = 'pw' | 'first' | 'forgot';

function Login({ onIn, note }: { onIn: (why: Why) => void; note?: string }) {
  const [email, setEmail] = useState(authMe()?.email ?? '');
  const [pw, setPw] = useState('');
  const [step, setStep] = useState<'pw' | 'code'>('pw');
  const [why, setWhy] = useState<Why>('pw');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const box = useRef<HTMLDivElement>(null);
  const okMail = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());

  const send = async () => {
    const ts = await humanToken(box.current);
    const r = await sendCode(email.trim().toLowerCase(), '', 'ru', ts);
    if (r === 'ok' || r === 'wait') { setStep('code'); setErr(r === 'wait' ? 'Письмо уже в пути. Новый код можно запросить через минуту.' : ''); return; }
    setErr(r === 'net' ? 'Нет связи.' : r === 'email' ? 'Почта не подходит. Проверь, нет ли ошибки.' : 'Не получилось отправить код. Обнови страницу и попробуй ещё раз.');
  };
  const withPw = async () => {
    if (!okMail || pw.length < 8) { setErr('Почта и пароль (не меньше 8 знаков).'); return; }
    setBusy(true); setErr(''); setWhy('pw');
    try {
      // The password is checked here and its session thrown away: the Штаб opens only with the code that follows.
      const ts = await humanToken(box.current);
      const r = await fetch(`${SB}/auth/v1/token?grant_type=password`, { method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim().toLowerCase(), password: pw, gotrue_meta_security: { captcha_token: ts } }) });
      if (!r.ok) {
        const m = JSON.stringify(await r.json().catch(() => ''));
        setErr(r.status === 429 ? 'Слишком много попыток. Подожди несколько минут.' : /captcha/i.test(m) ? 'Проверка «не робот» не прошла. Обнови страницу и попробуй ещё раз.'
          : 'Почта или пароль не подошли. Если это первый вход или пароль забыт, выбери ниже.');
        return;
      }
      await send();
    } catch { setErr('Нет связи.'); } finally { setBusy(false); }
  };
  const byCode = async (w: Why) => { if (!okMail) { setErr('Сначала введи почту.'); return; } setWhy(w); setErr(''); setBusy(true); try { await send(); } finally { setBusy(false); } };
  const check = async () => {
    setBusy(true); setErr('');
    const s = await verifyCode(email.trim().toLowerCase(), code.trim());
    setBusy(false);
    if (!s) { setErr('Код не подошёл или устарел.'); return; }
    onIn(why);
  };

  return (
    <div className="hqx-login">
      <div className="hqx-logo">☪</div>
      <h1>Штаб Living Muslim</h1>
      <p className="tiny">Только для команды. Обычный вход в приложение — на <a href="/app/">living-muslim.app</a></p>
      {note && <p className="hqx-note">{note}</p>}
      {step === 'pw' ? <>
        <label className="hqx-field"><small>Почта</small><input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} onFocus={() => warmHuman(box.current)} /></label>
        <label className="hqx-field"><small>Пароль</small><input type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') void withPw(); }} /></label>
        <button type="button" className="hqx-btn" disabled={busy} onClick={withPw}>{busy ? '…' : 'Дальше'}</button>
        <div className="hqx-ways">
          <button type="button" className="link-btn" disabled={busy} onClick={() => byCode('first')}>Первый вход</button>
          <button type="button" className="link-btn" disabled={busy} onClick={() => byCode('forgot')}>Забыли пароль?</button>
        </div>
      </> : <>
        <p className="hqx-step">{why === 'pw' ? 'Шаг 2 · код' : 'Код'} из письма на {email.trim()}</p>
        {why !== 'pw' && <p className="tiny">{why === 'first' ? 'После кода придумаешь пароль.' : 'После кода придумаешь новый пароль.'}</p>}
        <input className="hqx-code" inputMode="numeric" autoComplete="one-time-code" maxLength={8} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} onKeyDown={(e) => { if (e.key === 'Enter') void check(); }} autoFocus />
        <p className="tiny">Код действует 10 минут. Если письма нет, загляни в «Спам». Это устройство запомнится на 30 дней, потом снова код.</p>
        <button type="button" className="hqx-btn g" disabled={busy || code.length < 6} onClick={check}>{busy ? '…' : 'Войти в Штаб'}</button>
        <div className="hqx-ways">
          <button type="button" className="link-btn" disabled={busy} onClick={() => { setStep('pw'); setCode(''); setErr(''); }}>‹ Назад</button>
          <button type="button" className="link-btn" disabled={busy} onClick={async () => { setCode(''); setErr(''); setBusy(true); try { await send(); } finally { setBusy(false); } }}>Прислать код ещё раз</button>
        </div>
      </>}
      {err && <p className="hqx-err">{err}</p>}
      <div ref={box} className="hqx-ts" />
      <p className="tiny hqx-fine">Если почты нет в команде, Штаб откроется пустым. Подбирать адреса бесполезно.</p>
    </div>
  );
}

/** The password after the first code, or a new one instead of a forgotten one. A person of the team cannot skip it. */
function NewPassword({ why, later, onDone }: { why: Why; later: boolean; onDone: () => void }) {
  const mail = authMe()?.email ?? '';
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const forgot = why === 'forgot';
  const save = async () => {
    if (pw.length < 8) { setErr('Пароль должен быть не короче 8 знаков.'); return; }
    if (pwLikeMail(pw, mail)) { setErr('Пароль не должен быть похож на почту.'); return; }
    if (pw !== pw2) { setErr('Пароли не совпадают.'); return; }
    setBusy(true); setErr('');
    // a forgotten password: every other phone and computer is signed out
    const r = await setPassword(pw, forgot, 'ru');
    setBusy(false);
    if (r === 'ok') { onDone(); return; }
    setErr(r === 'same' ? 'Это прежний пароль. Придумай новый.' : r === 'weak' ? 'Пароль слишком простой. Добавь цифры или другие буквы.' : r === 'net' ? 'Нет связи.' : 'Не сохранилось. Выйди и войди кодом ещё раз.');
  };
  return (
    <form className="hqx-login" onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <div className="hqx-logo">🔑</div>
      <h1>{forgot ? 'Новый пароль' : 'Придумай пароль'}</h1>
      <p className="tiny">Для {mail}. На новом устройстве понадобятся и пароль, и код из письма.</p>
      <input type="email" autoComplete="username" value={mail} readOnly hidden />
      <label className="hqx-field"><small>Пароль</small><input type={show ? 'text' : 'password'} autoComplete="new-password" maxLength={72} value={pw} onChange={(e) => setPw(e.target.value)} autoFocus /></label>
      <label className="hqx-field"><small>Ещё раз</small><input type={show ? 'text' : 'password'} autoComplete="new-password" maxLength={72} value={pw2} onChange={(e) => setPw2(e.target.value)} /></label>
      <p className="tiny">{pw.length >= 8 ? '✓' : '○'} не меньше 8 знаков · {pw && pw === pw2 ? '✓' : '○'} совпадают</p>
      {forgot && <p className="tiny">На других устройствах будет выполнен выход.</p>}
      {err && <p className="hqx-err" role="alert">{err}</p>}
      <button type="submit" className="hqx-btn g" disabled={busy}>{busy ? 'Сохраняю…' : 'Сохранить и открыть Штаб'}</button>
      <div className="hqx-ways"><button type="button" className="link-btn" onClick={() => setShow(!show)}>{show ? 'Скрыть пароль' : 'Показать пароль'}</button>
        {later && <button type="button" className="link-btn" onClick={onDone}>Позже</button>}</div>
    </form>
  );
}

/** «Штаб» as its own icon (public/hq.webmanifest, set by hqBoot.tsx). */
function InstallHq() {
  const [ev, setEv] = useState<any>(() => (window as any).lmHqInstall ?? null);
  useEffect(() => { const f = () => setEv((window as any).lmHqInstall ?? null); window.addEventListener('lm:hqinstall', f); return () => window.removeEventListener('lm:hqinstall', f); }, []);
  if (matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone) return null;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (/mac/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  return (
    <div className="hqx-set"><div><b>Штаб отдельным значком</b><small>{ev ? 'Откроется как приложение, без адресной строки.'
      : ios ? 'В Safari: «Поделиться» → «На экран „Домой“». На новом значке войди ещё раз.' : 'В меню браузера: «Установить приложение» или «Добавить на главный экран».'}</small></div>
      {ev && <button type="button" className="dsk-btn n" onClick={async () => { ev.prompt(); await ev.userChoice?.catch(() => null); (window as any).lmHqInstall = null; setEv(null); }}>Установить</button>}</div>
  );
}

// ===== Люди =====

function MemberSheet({ m, onClose, onSaved }: { m: Member | null; onClose: () => void; onSaved: () => void }) {
  const [who, setWho] = useState(m?.email ?? '');
  const [name, setName] = useState(m?.name ?? '');
  const [role, setRole] = useState<Exclude<Role, 'super'>>((m?.role as Exclude<Role, 'super'>) ?? 'country');
  const [cc, setCc] = useState<string[]>(m?.countries ?? ['DE']);
  const [perms, setPerms] = useState<Perms>(m?.perms ?? ROLES.country.perms);
  const [days, setDays] = useState(m ? (m.until ? Math.max(1, Math.round((Date.parse(m.until) - Date.now()) / 86400000)) : 0) : 90);
  const [more, setMore] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const pickRole = (r: Exclude<Role, 'super'>) => { setRole(r); if (r !== 'custom') setPerms(ROLES[r].perms); if (!ROLES[r].country && r !== 'custom') setCc([]); else if (!cc.length && r !== 'custom') setCc(['DE']); };
  const sees = SECTIONS.filter((s) => (perms[s.k] ?? 'none') !== 'none');
  const where = cc.length ? cc.map((c) => `${flag(c)} ${countryName(c)}`).join(', ') : 'все страны';
  const save = async () => {
    if (!who.trim()) { setErr('Ник или почта.'); return; }
    setBusy(true); setErr('');
    try {
      const r = await teamPut({ who: who.trim(), name, role, countries: cc, perms, days });
      if (!r || r.error) { setErr({ nick: 'Такого ника нет.', email: 'Почта не похожа на почту.', self: 'Это ты сам.', super: 'Супер-админа здесь не меняют.', auth: 'Нужен вход кодом заново.' }[r?.error ?? ''] ?? 'Не получилось.'); return; }
      if (r.new && r.email) await inviteMail(r.email);
      onSaved();
    } catch { setErr('Не получилось.'); } finally { setBusy(false); }
  };
  return (
    <div className="hqx-dim" onClick={onClose}>
      <div className="hqx-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="hqx-grab" />
        <h3>{m ? `Права: ${m.name || m.email}` : 'Пригласить в команду'}</h3>
        {!m && <label className="hqx-field"><small>Ник или почта</small><input value={who} placeholder="@nick или почта" onChange={(e) => setWho(e.target.value)} /></label>}
        <label className="hqx-field"><small>Имя (как его зовут в команде)</small><input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} /></label>
        <div className="hqx-sec">Роль</div>
        <div className="hqx-chips">{(Object.keys(ROLES) as Exclude<Role, 'super'>[]).map((r) => <button type="button" key={r} className={`hqx-chip${role === r ? ' on' : ''}`} onClick={() => pickRole(r)}>{ROLES[r].name}</button>)}</div>
        <p className="tiny">{ROLES[role].about}</p>
        <div className="hqx-sec">Страна</div>
        <div className="hqx-chips">
          <button type="button" className={`hqx-chip${cc.length === 0 ? ' on' : ''}`} onClick={() => setCc([])}>🌐 Все</button>
          {[...new Set([...COUNTRIES, ...cc])].map((c) => <button type="button" key={c} className={`hqx-chip${cc.includes(c) ? ' on' : ''}`} onClick={() => setCc(cc.includes(c) ? cc.filter((x) => x !== c) : [...cc, c])}>{flag(c)} {countryName(c)}</button>)}
          <input className="hqx-cc" placeholder="+ код" maxLength={2} value={more} onChange={(e) => { const v = e.target.value.toUpperCase().replace(/[^A-Z]/g, ''); setMore(v); if (v.length === 2) { setCc([...new Set([...cc, v])]); setMore(''); } }} />
        </div>
        <div className="hqx-sec">Доступ до</div>
        <div className="hqx-chips">{([[30, '1 месяц'], [90, '3 месяца'], [365, '1 год'], [0, 'Без срока']] as [number, string][]).map(([d, l]) => <button type="button" key={d} className={`hqx-chip${days === d ? ' on' : ''}`} onClick={() => setDays(d)}>{l}</button>)}</div>
        <div className="hqx-sec">Права по разделам</div>
        <div className="hqx-perm">
          {SECTIONS.map((s) => (
            <div className="hqx-prow" key={s.k}>
              <div><b>{s.name}</b><small>{s.hint}</small></div>
              <div className="hqx-tri">{LVL.filter(([l]) => !s.full || LVL_FULL.includes(l)).map(([l, t]) => <button type="button" key={l} className={(perms[s.k] ?? 'none') === l ? `on ${l}` : ''} onClick={() => { setPerms({ ...perms, [s.k]: l }); if (role !== 'custom' && role !== 'smm' && JSON.stringify({ ...perms, [s.k]: l }) !== JSON.stringify(ROLES[role].perms)) setRole('custom'); }}>{t}</button>)}</div>
            </div>
          ))}
        </div>
        <p className="tiny"><b>«С утв.»</b> — делает сам, но наружу выходит только после твоего «утверждаю». Набрался доверия — переключаешь на «Делает».</p>
        <div className="hqx-ok"><b>Увидит:</b> {sees.length ? sees.map((s) => `${s.name} (${lvlName(perms[s.k]).toLowerCase()})`).join(', ') : 'пока ничего'} — {where}.<br /><b>Не увидит никогда:</b> {NEVER}.</div>
        {err && <p className="hqx-err">{err}</p>}
        <button type="button" className="hqx-btn" disabled={busy} onClick={save}>{busy ? '…' : m ? 'Сохранить' : 'Отправить приглашение'}</button>
        {!m && <p className="tiny" style={{ textAlign: 'center' }}>Придёт письмо со ссылкой на Штаб. Войти можно только с этой почты, кодом из письма.</p>}
      </div>
    </div>
  );
}

/** One person: «Чат и дела» and «Доступ» (26.12.2026, макет karina-hq). */
type IdeaNews = ReturnType<typeof useIdeaNews>;
function MemberPage({ m, back, reload, here, news }: { m: Member; back: () => void; reload: () => void; here?: Here; news: IdeaNews }) {
  const [tab, setTab] = useState<'desk' | 'ideas' | 'access'>(() => (openIdea() ? 'ideas' : 'desk'));
  const [edit, setEdit] = useState(false);
  const left = Boolean(m.until && Date.parse(m.until) < Date.now());
  const sees = SECTIONS.filter((s) => (m.perms[s.k] ?? 'none') !== 'none');
  return (
    <div className="hqx-body dsk">
      <div className="dsk-who">
        <button type="button" className="hq-back" onClick={back} aria-label="Назад к команде">‹</button>
        <Av name={m.name || m.email} role={m.role} here={here} />
        <span><b>{m.name || m.email}</b><small className={here ? `hq-st ${here.st}` : ''}>{here ? hereText(here) : <>{roleName(m.role)} · {!m.active ? 'доступ выключен' : left ? 'срок доступа закончился' : m.joined_at ? ago(m.seen_at) : 'приглашение отправлено'}</>}</small></span>
        <div className="dsk-seg"><button type="button" aria-pressed={tab === 'desk'} onClick={() => setTab('desk')}>Чат и дела</button>{news.n && <button type="button" aria-pressed={tab === 'ideas'} onClick={() => setTab('ideas')}>Идеи{(news.n[m.email] ?? 0) > 0 && <em className="dsk-n">{news.n[m.email]}</em>}</button>}<button type="button" aria-pressed={tab === 'access'} onClick={() => setTab('access')}>Доступ</button></div>
      </div>
      {tab === 'desk' ? <MemberDesk email={m.email} /> : tab === 'ideas' ? <Ideas member={m.email} name={m.name || 'сотрудник'} onNews={news.load} /> : <>
        <div className="hqx-set"><div><b>{m.active ? 'Доступ включён' : 'Доступ выключен'}</b><small>Вход своей почтой и кодом из письма.{m.until ? ` Доступ до ${new Date(m.until).toLocaleDateString('ru-RU')}.` : ' Без срока.'} Выключатель закрывает Штаб сразу на всех устройствах.</small></div>
          <button type="button" aria-label={m.active ? 'Выключить доступ' : 'Включить доступ'} className={`hqx-sw${m.active ? '' : ' off'}`} onClick={async () => { await teamSwitch(m.email, !m.active).catch(() => null); reload(); }} /></div>
        <div className="dsk-2">
          <section className="dsk-card"><h3>Открыто</h3>{!sees.length && <p className="tiny">Пока ничего.</p>}{sees.map((s) => <div key={s.k} className="dsk-row"><span><b>{s.name}</b><br /><small>{s.hint}</small></span><i className="dsk-tag g">{lvlName(m.perms[s.k])}</i></div>)}
            <button type="button" className="dsk-btn n" onClick={() => setEdit(true)}>Изменить права</button></section>
          <section className="dsk-card"><h3>Закрыто всегда</h3>{['Деньги и выплаты', 'База, код и ключи', 'Пароли от соцсетей', 'Почты и телефоны людей', 'Другие помощники', 'Твоё «Решить» и чат с Хадиджей', 'Блокировка и удаление людей'].map((t) => <div key={t} className="dsk-row"><span>✕ {t}</span></div>)}</section>
        </div>
        <p className="tiny">Каждое действие записано в «Журнале» с датой. Стереть запись нельзя.</p>
      </>}
      {edit && <MemberSheet m={m} onClose={() => setEdit(false)} onSaved={() => { setEdit(false); reload(); }} />}
    </div>
  );
}

/** The people of the team for the menu and for «Команда»: who is there, whose messages are new, whose room is open. */
function useTeam(on: boolean) {
  const [list, setList] = useState<Member[] | null>(null);
  // the open room survives a reload: the page reloads itself once after an update, and the push link is already used up by then
  const [open, setOpenS] = useState(() => { try { return sessionStorage.getItem('lm.hqRoom') || ''; } catch { return ''; } });
  const setOpen = (e: string) => { setOpenS(e); try { if (e) sessionStorage.setItem('lm.hqRoom', e); else sessionStorage.removeItem('lm.hqRoom'); } catch { /* */ } };
  const [ib, setIb] = useState<DeskInbox | null>(null);
  const load = () => teamList().then((x) => setList(x ?? [])).catch(() => setList((l) => l ?? []));
  useEffect(() => { if (on) void load(); }, [on]);
  // a push about an idea: /hq?v=people&idea=5 opens the room it is in
  useEffect(() => { const id = on ? ideaFromUrl() : 0; if (id) void ideaGet(id).then((x) => { if (x) setOpen(x.member); }).catch(() => {}); }, [on]);
  // new messages: at once, when a room opens or closes, then every 20 seconds
  useEffect(() => {
    if (!on) return undefined;
    const look = () => deskInbox().then((x) => {
      if (x) setIb(x);
      // a push about a message: /hq?v=people&chat=1 opens the room where something waits
      const u = new URL(location.href);
      if (!x || !u.searchParams.get('chat')) return;
      u.searchParams.delete('chat'); history.replaceState(null, '', u.toString());
      const who = Object.keys(x.unread)[0] || x.asks[0]?.member;
      if (who) setOpen(who);
    }).catch(() => {});
    void look();
    const t = setInterval(() => { if (document.visibilityState === 'visible') void look(); }, 20000);
    return () => clearInterval(t);
  }, [on, open]);
  return { list, setList, open, setOpen, ib, load };
}

function People({ team, here, news }: { team: ReturnType<typeof useTeam>; here: HereAll | null; news: IdeaNews }) {
  const { list, setList, open, setOpen, ib, load } = team;
  const [edit, setEdit] = useState<Member | null | 'new'>(null);
  useEffect(() => { void load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const flip = async (m: Member) => { setList((l) => l?.map((x) => (x.email === m.email ? { ...x, active: !m.active } : x)) ?? null); await teamSwitch(m.email, !m.active).catch(() => null); void load(); };
  if (!list) return <p className="tiny hqx-pad">Загружаю…</p>;
  // who has not come in yet keeps «приглашён, ещё не входил»
  const hereOf = (m: Member) => (m.joined_at && m.active ? here?.people?.[m.email] : undefined);
  const cur = list.find((m) => m.email === open && m.role !== 'super');
  if (cur) return <MemberPage key={cur.email} m={cur} here={hereOf(cur)} back={() => setOpen('')} reload={load} news={news} />;
  return (
    <div className="hqx-body hqx-people">
      <button type="button" className="hqx-btn" onClick={() => setEdit('new')}>＋ Пригласить человека</button>
      {list.map((m) => {
        const left = m.until && Date.parse(m.until) < Date.now();
        return (
          <div key={m.email} className={`hqx-person${m.active && !left ? '' : ' off'}`} onClick={() => { if (m.role !== 'super') { setOpen(m.email); window.scrollTo(0, 0); } }}>
            <Av name={m.name || m.email} role={m.role} here={hereOf(m)} />
            <div className="hqx-pm">
              <b>{m.name || m.email}{m.role === 'super' && m.email === authMe()?.email?.toLowerCase() ? ' (ты)' : ''}</b>
              <small className={hereOf(m) ? `hq-st ${hereOf(m)!.st}` : ''}>{m.nick ? `@${m.nick} · ` : ''}{m.role === 'super' ? m.email : !m.active ? 'выключен · доступа нет' : left ? 'срок доступа закончился' : `${m.countries.length ? m.countries.map(flag).join(' ') + ' · ' : ''}${hereOf(m) ? hereText(hereOf(m)!) : m.joined_at ? ago(m.seen_at) : 'приглашён, ещё не входил'}`}</small>
              {m.until && m.role !== 'super' && !left && <small>доступ до {new Date(m.until).toLocaleDateString('ru-RU')}</small>}
              {m.role === 'super' && m.until && <small>супер-админ до {tm(m.until)} (перенос роли)</small>}
            </div>
            <div className="hqx-pr">
              <span className="dsk-pn">{(ib?.unread[m.email] ?? 0) > 0 && <em className="dsk-n">{ib!.unread[m.email]}</em>}<Badge role={m.role} /></span>
              {m.role !== 'super' && <button type="button" aria-label={m.active ? 'Выключить' : 'Включить'} className={`hqx-sw${m.active ? '' : ' off'}`} onClick={(e) => { e.stopPropagation(); void flip(m); }} />}
            </div>
          </div>
        );
      })}
      <p className="tiny">Тап по человеку: чат, задачи и доступ. Выключатель закрывает Штаб сразу на всех его устройствах.</p>
      <div className="hqx-card">
        <b>Программист</b> работает вне Штаба: свой GitHub, изменения через pull request, в main сливаешь ты по правилу «выложи». В Vercel — только тестовые ссылки, в Supabase — отдельная тестовая база. Ключи в чате не передаются. Ушёл — выключи его здесь и убери из GitHub и Vercel.
      </div>
      {edit && <MemberSheet m={edit === 'new' ? null : edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); void load(); }} />}
    </div>
  );
}

// ===== Журнал =====

function Journal({ mine }: { mine?: boolean }) {
  const [kind, setKind] = useState<string | null>(null);
  const [rows, setRows] = useState<LogRow[] | null>(null);
  const load = () => teamJournal(200, kind).then((x) => setRows(x ?? [])).catch(() => setRows([]));
  useEffect(() => { void load(); }, [kind]); // eslint-disable-line react-hooks/exhaustive-deps
  const undo = async (id: number) => { await teamUndo(id).catch(() => null); void load(); };
  const icon = (k: string) => ({ safir: '📣', nikah: '💍', nkgrow: '🌱', desk: '✅', users: '👁', team: '👥', enter: '🔑', security: '🛡', transfer: '👑' } as Record<string, string>)[k] ?? '•';
  return (
    <div className="hqx-body hqx-narrow">
      {!mine && <div className="hqx-chips">{([[null, 'Все'], ['team', 'Команда и права'], ['safir', 'Соцсети'], ['nikah', 'Никах'], ['nkgrow', 'Рост Никаха'], ['users', 'Пользователи'], ['enter', 'Входы'], ['security', 'Безопасность'], ['transfer', 'Супер-админ']] as [string | null, string][]).map(([k, l]) => <button type="button" key={l} className={`hqx-chip${kind === k ? ' on' : ''}`} onClick={() => setKind(k)}>{l}</button>)}</div>}
      {!rows ? <p className="tiny">Загружаю…</p> : rows.length === 0 ? <p className="tiny">Пока пусто.</p> : rows.map((r) => (
        <div key={r.id} className={`hqx-log${r.undone_at ? ' undone' : ''}${r.kind === 'security' ? ' sec' : ''}`}>
          <span className="hqx-li">{icon(r.kind)}</span>
          <div><b>{r.actor_name || r.actor}</b> {r.what}{r.target && r.kind !== 'enter' ? <> · <i>{r.target}</i></> : ''}{r.kind === 'enter' && r.target ? ` · ${r.target}` : ''}
            <small>{tm(r.at)}{r.undone_at ? ` · отменено ${tm(r.undone_at)}` : ''}</small></div>
          {r.can_undo && <button type="button" className="hqx-un" onClick={() => undo(r.id)}>Отменить</button>}
        </div>
      ))}
      <p className="tiny">Журнал не может стереть никто, даже супер-админ. Хранится 2 года.</p>
    </div>
  );
}

// ===== Настройки супер-админа =====

function Settings({ me, reload }: { me: Me; reload: () => void }) {
  const [to, setTo] = useState('');
  const [msg, setMsg] = useState('');
  const [sure, setSure] = useState(false);
  const mv = typeof me.move === 'object' && me.move ? me.move : null;
  const start = async () => {
    const r = await moveStart(to.trim()).catch(() => null);
    setMsg(r?.ok ? 'Готово. Теперь открой living-muslim.app/hq, войди с новой почты кодом и нажми «Принять роль». Ссылка действует 24 часа.' : 'Не получилось: проверь почту.');
    reload();
  };
  const freeze = async () => { const n = await teamFreeze().catch(() => -1); setSure(false); setMsg((n ?? -1) >= 0 ? `Выключено людей: ${n}. Включать обратно — по одному, во вкладке «Команда».` : 'Не получилось.'); };
  return (
    <div className="hqx-body hqx-narrow">
      <div className="hqx-sec">Только у тебя</div>
      {[['💶', 'Деньги, выплаты, оплаты', 'Хазин и «Вручную» → Оплаты'], ['👥', 'Выдача и снятие ролей', 'вкладка «Команда»'], ['🗑', 'Удаление данных людей', 'вкладка «Пользователи», по запросу GDPR'], ['🗄', 'Рабочая база и ключи сервисов', 'Supabase и Vercel только у тебя']].map(([i, t, s]) => (
        <div key={t} className="hqx-set"><div><b>{i} {t}</b><small>{s}</small></div><span>🔒</span></div>
      ))}
      <div className="hqx-never"><b>Никогда, ни для одной роли:</b> {NEVER}. Это проверяет сервер.</div>
      <div className="hqx-sec">Безопасность</div>
      <div className="hqx-set"><div><b>Код на почту при входе</b><small>всегда включён: без кода Штаб не открывается; знакомое устройство помнит 30 дней</small></div><span className="hqx-sw" /></div>
      <InstallHq />
      <Suspense fallback={null}><LoginWays /></Suspense>
      <div className="hqx-sec">Почта супер-админа</div>
      <div className="hqx-set gold"><div><b>Сейчас: {me.email}</b><small>{mv ? `перенос на ${mv.to} начат, ждёт входа с новой почты до ${tm(new Date(Date.parse(mv.at) + 86400000).toISOString())}` : 'перенести роль на новую почту — когда заведёшь отдельный ящик'}</small></div></div>
      {mv ? <button type="button" className="hqx-btn o" onClick={async () => { await moveCancel(); reload(); }}>Отменить перенос</button> : <>
        <label className="hqx-field"><small>Новая почта супер-админа</small><input type="email" value={to} placeholder="например ilgiz@living-muslim.app" onChange={(e) => setTo(e.target.value)} /></label>
        <button type="button" className="hqx-btn o" disabled={!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(to.trim())} onClick={start}>Начать перенос</button>
      </>}
      <p className="tiny">1) Новая почта здесь → 2) вход на /hq с новой почты кодом → 3) «Принять роль» → 4) старая почта остаётся супер-админом ещё 24 часа, потом становится обычным аккаунтом. Привычки и данные приложения не трогаются.</p>
      <div className="hqx-sec">Аварийно</div>
      {!sure ? <button type="button" className="hqx-btn red" onClick={() => setSure(true)}>⛔ Выключить всех людей команды</button>
        : <div className="hqx-never"><b>Точно выключить всех, кроме тебя?</b> Помощники продолжат работать.<div className="hqx-row2"><button type="button" className="hqx-btn red" onClick={freeze}>Да, выключить</button><button type="button" className="hqx-btn o" onClick={() => setSure(false)}>Нет</button></div></div>}
      {msg && <p className="hqx-note">{msg}</p>}
    </div>
  );
}

// ===== Штаб человека команды (не супер-админа) =====

type MTab = 'day' | 'safir' | 'nikah' | 'grow' | 'chat' | 'ideas' | 'log' | 'stats' | 'set';
/** The tabs of a person of the team: only what the owner opened. */
function memberTabs(me: Me, ideas: boolean, grow: boolean): [MTab, string][] {
  const p = me.perms ?? {};
  return [['day', 'Мой день'], ...(p.safir === 'do' ? [['safir', 'Соцсети'] as [MTab, string]] : []), ...(p.nikahdesk === 'do' ? [['nikah', 'Никах'] as [MTab, string]] : []), ...(grow ? [['grow', 'Рост Никаха'] as [MTab, string]] : []),
    ['chat', 'Ильгиз'], ...(ideas ? [['ideas', 'Идеи'] as [MTab, string]] : []), ...((p.stats ?? 'none') !== 'none' ? [['stats', 'Аналитика'] as [MTab, string]] : []), ['log', 'Мой журнал'], ['set', 'Настройки']];
}

function MemberHq({ me, tab, desk, go, owner, news, onGrow }: { onGrow: () => void; news: IdeaNews; me: Me; tab: MTab; desk: ReturnType<typeof useDesk>; go: (v: string) => void; owner?: Here | null }) {
  const perms = me.perms ?? {};
  const mine = SECTIONS.filter((s) => (perms[s.k] ?? 'none') !== 'none');
  const rest = mine.filter((s) => !s.full);
  const where = me.countries?.length ? me.countries.map((c) => `${flag(c)} ${countryName(c)}`).join(', ') : 'все страны';
  if (tab === 'stats') return <Suspense fallback={<p className="tiny hqx-pad">Загружаю…</p>}><HqStats sup={false} mine={me.countries ?? []} /></Suspense>;
  if (tab === 'log') return <Journal mine />;
  if (tab === 'set') return (
    <div className="hqx-body hqx-narrow">
      <InstallHq />
      <Suspense fallback={null}><LoginWays /></Suspense>
      <p className="tiny">Код из письма нужен на каждом новом устройстве и раз в 30 дней. Никому не пересылай его, даже если просят от имени Living Muslim.</p>
    </div>
  );
  if (tab === 'ideas') return <div className="hqx-body dsk"><Ideas member={null} name={me.name || 'Ты'} onNews={news.load} /></div>;
  if (tab === 'safir') return <MySafir desk={desk} />;
  if (tab === 'nikah') return <MyNikah desk={desk} />;
  if (tab === 'grow') return <Suspense fallback={<p className="tiny hqx-pad">Загружаю…</p>}><NkGrow member name={me.name ?? ''} onChange={onGrow} post={perms.safir === 'do' ? (t) => { postText(t); go('safir'); } : undefined} /></Suspense>;
  if (tab === 'chat') return desk.err === 'nosql' ? <p className="tiny hqx-pad">Чат скоро появится.</p> : <MyChat desk={desk} owner={owner} />;
  return <MyDay name={me.name ?? ''} desk={desk} safir={perms.safir === 'do'} nikah={perms.nikahdesk === 'do'} go={go} extra={<>
    {mine.length === 0 && <p className="tiny">Ильгиз ещё не открыл тебе разделы.</p>}
    {rest.length > 0 && <>
      <div className="hqx-scope">{me.countries?.length ? `Ты видишь только: ${where}.` : 'Твои разделы: по всем странам.'} Деньги, другие страны и почты людей закрыты.</div>
      {rest.map((s) => <div key={s.k} className="hqx-set"><div><b>{s.name}</b><small>{s.hint}</small></div><span className={`hqx-lvl ${perms[s.k]}`}>{lvlName(perms[s.k])}</span></div>)}
    </>}
    <p className="tiny">Всё, что ты делаешь в Штабе, пишется в журнал.{me.until ? ` Доступ до ${new Date(me.until).toLocaleDateString('ru-RU')}.` : ''}</p>
  </>} />;
}

// ===== страница =====

function TabIcon({ v }: { v: string }) {
  const p = { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, className: 'hqx-ti' };
  if (v === 'hq') return <svg {...p}><path d="M4 13l3-8h10l3 8v6H4z" /><path d="M4 13h5l1 2h4l1-2h5" /></svg>;
  if (v === 'strategy') return <svg {...p}><path d="M6 21V4M6 5h11l-2 4 2 4H6" /></svg>;
  if (v === 'people') return <svg {...p}><circle cx="9" cy="8" r="3" /><circle cx="17" cy="9" r="2.4" /><path d="M3 19c0-3 3-5 6-5s6 2 6 5M15 15c3 0 6 1.5 6 4" /></svg>;
  if (v === 'log') return <svg {...p}><path d="M6 3h9l4 4v14H6z" /><path d="M9 11h7M9 15h7M9 7h4" /></svg>;
  if (v === 'stats') return <svg {...p}><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></svg>;
  if (v === 'users') return <svg {...p}><circle cx="12" cy="8" r="3.5" /><path d="M5 20c0-3.6 3.1-6 7-6s7 2.4 7 6" /><path d="M18.5 4.5l1.5 1.5 3-3" /></svg>;
  if (v === 'chat') return <svg {...p}><path d="M4 5h16v11H10l-5 4v-4H4z" /><path d="M8 9h8M8 12h5" /></svg>;
  if (v === 'ideas') return <svg {...p}><path d="M9 18h6M10 21h4M8.5 15C6.5 13.5 6 11.500 6 10a6 6 0 0 1 12 0c0 1.500-.5 3.500-2.500 5z" /></svg>;
  if (v === 'safir') return <svg {...p}><path d="M4 10v4h3l8 5V5l-8 5z" /><path d="M18 9c1.3 1.6 1.3 4.4 0 6" /></svg>;
  if (v === 'nikah') return <svg {...p}><circle cx="9" cy="14" r="5" /><circle cx="15" cy="14" r="5" /><path d="M7 6l2-2 2 2-2 2.500z" /></svg>;
  if (v === 'grow') return <svg {...p}><path d="M12 21v-9" /><path d="M12 12c0-4-2.500-6-7-6 0 4 2.500 6 7 6z" /><path d="M12 14c0-4 2.500-7 7-7 0 4.500-2.500 7-7 7z" /></svg>;
  if (v === 'set') return <svg {...p}><circle cx="12" cy="12" r="3" /><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1" /></svg>;
  return <svg {...p}><rect x="4" y="4" width="7" height="7" rx="1.5" /><rect x="13" y="4" width="7" height="7" rx="1.5" /><rect x="4" y="13" width="7" height="7" rx="1.5" /><rect x="13" y="13" width="7" height="7" rx="1.5" /></svg>;
}

type SView = 'hq' | 'strategy' | 'stats' | 'users' | 'people' | 'grow' | 'log' | 'set';

export function HqApp() {
  const [me, setMe] = useState<Me | null | 'nosql' | undefined>(undefined);
  const [view, setView] = useState<SView>(() => { const v = new URLSearchParams(location.search).get('v'); return (['hq', 'strategy', 'stats', 'users', 'people', 'grow', 'log', 'set'] as SView[]).includes(v as SView) ? (v as SView) : 'hq'; });
  // ?v=safir is the way back from Google / Instagram after «Разрешить» (api/_safir.js), ?v=desk a push about a message
  const [stratN, setStratN] = useState(0); // a tap on «Стратегия» in the menu goes back to its first screen
  const [mtab, setMtab] = useState<MTab>(() => {
    const q = new URLSearchParams(location.search);
    try { const r = q.get('safir'); if (r) sessionStorage.setItem('lm.safirRes', r); if (q.get('v') === 'safir' && q.get('tab')) sessionStorage.setItem('lm.sfTab', q.get('tab')!); } catch { /* */ }
    if (q.get('v') === 'ideas') { ideaFromUrl(); return 'ideas'; }
    return q.get('v') === 'desk' ? 'chat' : q.get('v') === 'safir' ? 'safir' : q.get('v') === 'nikah' ? 'nikah' : q.get('v') === 'grow' ? 'grow' : openIdea() ? 'ideas' : 'day';
  });
  const member = Boolean(me && me !== 'nosql' && me.fresh && me.role && me.role !== 'super');
  const desk = useDesk(null, member);
  // who else is in the Штаб now; my own section goes to the super-admin only
  const here = useHere(Boolean(me && me !== 'nosql' && me.fresh && me.role), member ? mtab : '');
  const news = useIdeaNews(Boolean(me && me !== 'nosql' && me.fresh && me.role));
  const grow = useNgN(Boolean(me && me !== 'nosql' && me.fresh && (me.role === 'super' || me.perms?.nikahdesk === 'do')));
  const team = useTeam(Boolean(me && me !== 'nosql' && me.fresh && me.role === 'super'));
  // «Стратегия»: what is finished gets its tick and leaves the lists of the assistants, also when he does not open the plan
  const boss = Boolean(me && me !== 'nosql' && me.fresh && me.role === 'super');
  useEffect(() => { if (boss) void import('../strategy').then((m) => m.stSyncAll()).then(async (n) => { if (n) { const r = await import('../rashid'); await hqLoad('rashid', () => r.rashidLoad(8), true); } }).catch(() => { /* the next opening tries again */ }); }, [boss]);
  // «first» / «forgot» wait for the new password even after a reload of the page
  const [why, setWhy] = useState<Why>(() => { try { return (sessionStorage.getItem('lm.hqWhy') as Why) || 'pw'; } catch { return 'pw'; } });
  const [hasPw, setHasPw] = useState<boolean | null>(null);
  const onIn = (w: Why) => { try { if (w === 'pw') sessionStorage.removeItem('lm.hqWhy'); else sessionStorage.setItem('lm.hqWhy', w); } catch { /* */ } setWhy(w); setHasPw(null); setMe(undefined); load(); };
  const pwDone = () => { try { sessionStorage.removeItem('lm.hqWhy'); } catch { /* */ } setWhy('pw'); setHasPw(true); };
  const inside = Boolean(me && me !== 'nosql' && me.fresh && me.role);
  useEffect(() => {
    if (!inside || (!member && why === 'pw')) return;
    const id = authMe()?.id ?? '';
    try { if (localStorage.getItem('lm.hqPwOk') === id) { setHasPw(true); return; } } catch { /* */ }
    void loginInfo().then((x) => { if (x?.pwAt) { try { localStorage.setItem('lm.hqPwOk', id); } catch { /* */ } } setHasPw(!x || Boolean(x.pwAt)); }); // no network: the work is not blocked
  }, [inside, member, why]);
  // No answer from the server is not «Нет доступа»: the page says so and keeps asking by itself (a laptop that has just woken up).
  const [lost, setLost] = useState(0);
  const asking = useRef(0);
  const load = () => {
    if (!authMe()) { setLost(0); setMe(null); return; }
    const my = ++asking.current;
    void teamMe().then((m) => {
      if (my !== asking.current) return;
      if (m === 'net') { setLost((n) => n + 1); return; } // who is already inside stays inside
      setLost(0); setMe(m);
      if (m === null) rememberTeam(false); else if (m !== 'nosql' && m.role && m.role !== 'super') rememberTeam(true);
    });
  };
  useEffect(() => {
    if (!lost) return undefined;
    const again = () => { if (document.visibilityState === 'visible') load(); };
    const t = setTimeout(load, Math.min(1000 * 2 ** (lost - 1), 20000));
    window.addEventListener('online', again); document.addEventListener('visibilitychange', again);
    return () => { clearTimeout(t); window.removeEventListener('online', again); document.removeEventListener('visibilitychange', again); };
  }, [lost]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { document.title = 'Штаб · Living Muslim'; load(); }, []);
  const go = (v: SView) => { setView(v); window.scrollTo(0, 0); const u = new URL(location.href); if (v === 'hq') u.searchParams.delete('v'); else u.searchParams.set('v', v); u.searchParams.delete('st'); history.replaceState(null, '', u.toString()); };
  const out = async () => { await signOut(); setMe(null); };

  if (me === undefined && lost > 1) return <div className="hqx"><div className="hqx-login"><div className="hqx-logo">☪</div><h1>Нет связи с сервером</h1><p className="tiny">Твой доступ на месте{authMe()?.email ? ` (${authMe()!.email})` : ''}. Штаб откроется сам, как только появится связь.</p>
    <button type="button" className="hqx-btn" onClick={load}>Повторить сейчас</button><a className="link-btn" href="/app/">Открыть приложение</a></div></div>;
  if (me === undefined) return <div className="hqx"><p className="tiny hqx-pad">Загружаю Штаб…</p></div>;
  if (me === 'nosql') return <div className="hqx"><div className="hqx-login"><h1>Штаб готовится</h1><p className="tiny">Нужно один раз запустить team.sql в Supabase. До этого Штаб открывается в приложении, как раньше: Профиль → «Для владельца».</p><a className="hqx-btn" href="/app/?go=hq">Открыть в приложении</a></div></div>;
  if (!authMe() || (me && me.fresh === false && !me.move)) return <div className="hqx"><Login onIn={onIn} note={authMe() && me?.fresh === false ? 'Для Штаба нужен вход кодом из письма (раз в 30 дней на этом устройстве).' : undefined} /></div>;
  if (me && me.move === true) {
    if (!me.fresh) return <div className="hqx"><Login onIn={onIn} note="Подтверди новую почту супер-админа кодом из письма." /></div>;
    return <div className="hqx"><div className="hqx-login"><div className="hqx-logo">👑</div><h1>Принять роль супер-админа</h1><p className="tiny">На эту почту ({authMe()?.email}) переносится роль супер-админа Living Muslim. Старая почта останется супер-админом ещё 24 часа.</p>
      <button type="button" className="hqx-btn g" onClick={async () => { await moveAccept().catch(() => null); load(); }}>Принять роль</button></div></div>;
  }
  if (!me) return <div className="hqx"><div className="hqx-login"><div className="hqx-logo">☪</div><h1>Нет доступа</h1><p className="tiny">Почта {authMe()?.email} не в команде Штаба, или доступ выключен.</p><button type="button" className="hqx-btn o" onClick={out}>Войти с другой почты</button><a className="link-btn" href="/app/">Открыть приложение</a></div></div>;

  if (why === 'forgot' || hasPw === false) return <div className="hqx"><NewPassword why={why === 'forgot' ? 'forgot' : 'first'} later={!member} onDone={pwDone} /></div>;
  if (member && hasPw === null) return <div className="hqx"><p className="tiny hqx-pad">Загружаю Штаб…</p></div>;

  const sup = me.role === 'super';
  const tabs: [string, string][] = sup ? [['hq', 'Помощники'], ['strategy', 'Стратегия'], ['stats', 'Аналитика'], ['users', 'Пользователи'], ['people', 'Команда'], ...(grow.n !== null ? [['grow', 'Рост Никаха'] as [string, string]] : []), ['log', 'Журнал'], ['set', 'Настройки']]
    : memberTabs(me, Boolean(news.n), grow.n !== null);
  const cur = sup ? view : tabs.some(([v]) => v === mtab) ? mtab : 'day';
  // the people themselves stand in the menu right under «Команда», with the number of new messages
  const mates = sup ? (team.list ?? []).filter((m) => m.role !== 'super' && m.active && !(m.until && Date.parse(m.until) < Date.now())) : [];
  const room = sup && view === 'people' && mates.some((m) => m.email === team.open) ? team.open : '';
  // the chat of the open room is being read; its new ideas still count
  const fresh1 = (m: Member) => (room === m.email ? 0 : team.ib?.unread[m.email] ?? 0) + (news.n?.[m.email] ?? 0);
  const myIdeas = member ? Object.values(news.n ?? {})[0] ?? 0 : 0;
  const fresh = mates.reduce((n, m) => n + fresh1(m), 0); // on a phone the row of tabs is cut on the right, so «Команда» carries the number too
  const pick = (v: string) => { if (sup) { team.setOpen(''); if (v === 'strategy') setStratN((n) => n + 1); go(v as SView); } else { setMtab(v as MTab); window.scrollTo(0, 0); } };
  // Phone: header + tabs on top. Laptop and tablet (≥ 760px): the same header and tabs become a menu on the left,
  // the work takes the rest of the screen (styles .hqx-shell in styles.css).
  return (
    <div className={`hqx hqx-shell${sup && view === 'hq' ? ' on-hq' : ''}`}>
      <aside className="hqx-side">
        <header className="hqx-top">
          <Av name={me.name || me.email || '?'} role={me.role!} />
          <div className="hqx-who"><b>{me.name || me.email}</b><span><Badge role={me.role!} /> {sup ? 'видишь всё' : me.countries?.length ? me.countries.map(flag).join(' ') : ''}</span></div>
          <a className="hqx-toapp" href="/app/?go=me" title="Вернуться в приложение">В приложение</a>
          <button type="button" className="hqx-ic" title="Выйти" onClick={out}>⎋</button>
        </header>
        <nav className="hqx-tabs">{tabs.map(([v, l]) => <Fragment key={v}>
          <button type="button" className={cur === v && !(v === 'people' && room) ? 'on' : ''} onClick={() => pick(v)}><TabIcon v={v} />{l}{v === 'chat' && <Dot h={here?.owner} />}{v === 'chat' && (desk.d?.unread ?? 0) > 0 && <em className="dsk-n">{desk.d!.unread}</em>}{v === 'ideas' && myIdeas > 0 && <em className="dsk-n">{myIdeas}</em>}{v === 'grow' && (grow.n ?? 0) > 0 && <em className="dsk-n">{grow.n}</em>}{v === 'people' && fresh > 0 && <em className="dsk-n hqx-sum">{fresh}</em>}</button>
          {v === 'people' && mates.map((m) => {
            const n = fresh1(m);
            const h = m.joined_at ? here?.people?.[m.email] : undefined;
            return <button type="button" key={m.email} className={`hqx-mate${room === m.email ? ' on' : ''}${n ? ' new' : ''}`} onClick={() => { team.setOpen(m.email); go('people'); }}><Av name={m.name || m.email} role={m.role} size={26} here={h} /><span>{m.name || m.email}{h && <small className={`hq-st ${h.st}`}>{h.st === 'on' ? `в Штабе${secName(h) ? ` · ${secName(h)}` : ''}` : h.st === 'idle' ? 'не у экрана' : hereText(h)}</small>}</span>{n > 0 && <em className="dsk-n" aria-label={`Нового: ${n}`}>{n}</em>}</button>;
          })}
        </Fragment>)}</nav>
        <div className="hqx-side-foot">
          <a href="/app/?go=me">← В приложение</a>
          <button type="button" onClick={out}>⎋ Выйти из Штаба</button>
          <small>Штаб Living Muslim · {me.email}</small>
        </div>
      </aside>
      <main className="hqx-main">
        {sup ? <>
          {view === 'hq' && <Suspense fallback={<p className="tiny hqx-pad">Загружаю…</p>}><AdminPage /></Suspense>}
          {(view === 'stats' || view === 'users') && <Suspense fallback={<p className="tiny hqx-pad">Загружаю…</p>}>{view === 'stats' ? <HqStats sup /> : <HqUsers />}</Suspense>}
          {view === 'strategy' && <Suspense fallback={<p className="tiny hqx-pad">Загружаю…</p>}><HqStrategy key={stratN} openRoom={(id) => { try { sessionStorage.setItem('lm.admTab', id); } catch { /* */ } go('hq'); }} /></Suspense>}
          {view === 'people' && <People team={team} here={here} news={news} />}
          {view === 'grow' && <Suspense fallback={<p className="tiny hqx-pad">Загружаю…</p>}><NkGrow member={false} name={me.name ?? ''} onChange={grow.load} post={(t) => { postText(t); try { sessionStorage.setItem('lm.admTab', 'safir'); } catch { /* */ } go('hq'); }} write={(email) => { team.setOpen(email); go('people'); }} /></Suspense>}
          {view === 'log' && <Journal />}
          {view === 'set' && <Settings me={me} reload={load} />}
        </> : <MemberHq me={me} tab={cur as MTab} desk={desk} go={pick} owner={here?.owner} news={news} onGrow={grow.load} />}
      </main>
    </div>
  );
}
