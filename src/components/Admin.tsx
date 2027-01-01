import { useEffect, useState } from 'react';
import { Ic } from './LIcon';
import { halalDecide, halalQueue, type QueueItem } from '../halalCloud';
import { guideDecide, guideQueue, guideReportDone, guideReports, type GuideReport, type QueueGuide } from '../guides';
import { adminCall as call, NOTRACK, useIsAdmin } from '../isAdmin';
import { lazyNamed } from '../lazy';
import type { ComponentProps } from 'react';
// opened rarely: downloaded on first use (14.12.2026, faster «Штаб»)
const AdminGa = lazyNamed<ComponentProps<typeof import('./AdminGa').AdminGa> & object>(() => import('./AdminGa').then((m) => m.AdminGa));
const AdminNikah = lazyNamed<ComponentProps<typeof import('./AdminNikah').AdminNikah> & object>(() => import('./AdminNikah').then((m) => m.AdminNikah));
const AdminServices = lazyNamed<ComponentProps<typeof import('./AdminServices').AdminServices> & object>(() => import('./AdminServices').then((m) => m.AdminServices));
const AdminSvcReviews = lazyNamed<ComponentProps<typeof import('./AdminSvcReviews').AdminSvcReviews> & object>(() => import('./AdminSvcReviews').then((m) => m.AdminSvcReviews));
const AdminSections = lazyNamed<ComponentProps<typeof import('./AdminSections').AdminSections> & object>(() => import('./AdminSections').then((m) => m.AdminSections));
const AdminCourses = lazyNamed<ComponentProps<typeof import('./AdminCourses').AdminCourses> & object>(() => import('./AdminCourses').then((m) => m.AdminCourses));
export { useIsAdmin };
import { OwnerHQ } from './OwnerHQ';
import type { HqScreens } from '../hq';

// Owner analytics: who comes, from where, on what, and what they do. Shown only to emails listed in lm_admins.
// The numbers come from lm_admin_stats, which checks the signed-in email on the server.

interface KN { k: string; n: number }
interface Stats {
  from: string; visitors_today: number; visitors: number; visits: number; new_visitors: number; returning: number; app_users: number;
  series: { d: string; v: number; a: number; s: number }[];
  refs: KN[]; utm: KN[]; countries: KN[]; cities: KN[]; devices: KN[]; langs: KN[]; pages: KN[];
  signups_total: number; signups: number; accounts_total: number; accounts: number; profiles_total: number; profiles: number;
  nicks: number; circles: number; circles_real: number; members: number; active_circle_people: number; push: number;
  recent: { name: string; email: string; lang: string; source: string; created: string }[];
  errors?: Record<string, string>;
}

const WHY: Record<string, string> = { robot: '🤖 Роботы (автоматические браузеры)', dc: '🏭 Дата-центры (почти всегда роботы)', test: '🧪 Тестовые ссылки', me: '🙋 Твой телефон', wave: '🌊 Пачки одинаковых заходов', fb: '📘 Серверы Facebook' };
interface Other { why: KN[]; places: KN[] }

const REF: [RegExp, string][] = [
  [/^direct$/, 'Напрямую или мессенджер'], [/instagram/, 'Instagram'], [/(^|\.)t\.me$|telegram/, 'Telegram'], [/whatsapp|wa\.me/, 'WhatsApp'],
  [/google\./, 'Google'], [/yandex\.|ya\.ru/, 'Яндекс'], [/youtube|youtu\.be/, 'YouTube'], [/facebook|fb\./, 'Facebook'], [/tiktok/, 'TikTok'],
  [/vk\.com|vk\.ru/, 'ВКонтакте'], [/bing\./, 'Bing'], [/claude\.ai/, 'Claude'], [/vercel\.app$/, 'Другие ссылки Vercel'],
];
const refName = (k: string) => REF.find(([r]) => r.test(k))?.[1] ?? k;
const PAGE: Record<string, string> = { landing: 'Главная', app: 'Приложение', guide: 'Гид', privacy: 'Конфиденциальность', terms: 'Условия', rules: 'Правила', contacts: 'Контакты',
  blog: 'Блог', services: 'Страница «Сервисы»', investors: 'Инвесторам', news: 'Новости', halal: 'Халяль-сканер', prayer: 'Время намаза', qibla: 'Кибла', mosques: 'Мечети рядом', zakat: 'Закят', quran: 'Коран', azkar: 'Азкары', khutba: 'Перевод хутбы', courses: 'Курсы', course: 'Курс', new: 'Новый путь', food: 'Питание', umrah: 'Умра', basket: 'Корзина', books: 'Книги', ramadan: 'Рамадан', arabic: 'Арабский', english: 'Английский', workout: 'Тренировки', ask: 'Спроси помощника', nikah: 'Никах', dua: 'Дуа', namaz: 'Как совершать намаз', 'test-umrah': 'Тест: умра', 'test-salah': 'Тест: намаз', 'test-hard': 'Тест: что труднее' };
const DEV: Record<string, string> = { mobile: '📱 Телефон', tablet: '📲 Планшет', desktop: '💻 Компьютер', '?': 'Неизвестно' };
const flag = (cc: string) => (/^[A-Z]{2}$/.test(cc) ? String.fromCodePoint(...[...cc].map((c) => 0x1f1a5 + c.charCodeAt(0))) : '🌐');
let regions: Intl.DisplayNames | null = null;
try { regions = new Intl.DisplayNames(['ru'], { type: 'region' }); } catch { /* old browser */ }
const country = (cc: string) => (cc === '?' ? 'Не определено' : `${flag(cc)} ${regions?.of(cc) ?? cc}`);
let langs: Intl.DisplayNames | null = null;
try { langs = new Intl.DisplayNames(['ru'], { type: 'language' }); } catch { /* old browser */ }
const lang = (l: string) => (l === '?' ? 'Неизвестно' : langs?.of(l) ?? l);
const dShort = (d: string) => { const [, m, day] = d.split('-').map(Number); return `${day}.${String(m).padStart(2, '0')}`; };

export function AdminPage() {
  // In «Для владельца» the owner talks to his team: Марьям's round button is hidden here.
  useEffect(() => { document.body.classList.add('lm-owner'); return () => document.body.classList.remove('lm-owner'); }, []);
  return <OwnerHQ screens={SCREENS} />;
}

// The old tabs, now tiles in «Штаб» → «Вручную» (src/hq.ts MANUAL). Nothing removed.
const SCREENS: HqScreens = {
  stats: () => <AdminStats />, sections: () => <AdminSections />, services: () => <AdminServices />, courses: () => <AdminCourses />,
  reports: () => <AdminReports />, halal: () => <AdminHalal />, guides: () => <AdminGuides />, open: () => <AdminOpen />,
  teach: (hide) => <AdminTeachers hide={hide} />, founders: () => <AdminFounders />, sadaqa: () => <AdminSadaqa />, nikah: () => <AdminNikah />,
  blog: () => <AdminBlogComments />, pay: () => <AdminCrypto />, reviews: () => <AdminSvcReviews />,
};

interface Mail { profiles: number; with_email: number; news: number; news_wait: number; moments: { k: string; n: number }[]; list: string[] }
const MOMENT: Record<string, string> = { landing: 'Лендинг', streak: '3 дня подряд', circle: 'Первый круг', install: 'Установка', pay: 'Оплата', profile: 'Профиль', other: 'Другое (ссылки «Войти»)', '?': 'Раньше (до 02.12)' };

/** «Почта в нужный момент»: who left an email, who agreed to the newsletter, which moment worked (supabase/mail.sql). */
function MailBox() {
  const [m, setM] = useState<Mail | null | 'none'>(null);
  const [show, setShow] = useState(false);
  useEffect(() => { call<Mail>('lm_admin_mail', {}).then((x) => setM(x ?? 'none')).catch(() => setM('none')); }, []);
  if (m === null) return null;
  if (m === 'none') return <section className="adm-box"><h3>Почта и рассылка</h3><p className="tiny">Появится после запуска mail.sql в Supabase.</p></section>;
  return (
    <section className="adm-box">
      <h3>Почта и рассылка</h3>
      <div className="adm-grid">
        <Fact n={m.with_email} l={`профилей с почтой (из ${m.profiles})`} />
        <Fact n={m.news} l="согласны на рассылку" />
        {m.news_wait > 0 && <Fact n={m.news_wait} l="согласие при оплате, почта ещё не подтверждена" />}
      </div>
      {m.moments.length > 0 && <>
        <p className="tiny">Какой момент привёл почту:</p>
        {m.moments.map((r) => <div key={r.k} className="fd-arow"><span className="adm-k">{MOMENT[r.k] ?? r.k}</span><b>{r.n}</b></div>)}
      </>}
      {m.list.length > 0 && <>
        <button type="button" className="link-btn" onClick={() => setShow(!show)}>{show ? 'Скрыть список' : `Список для рассылки (${m.list.length})`}</button>
        {show && <>
          <textarea className="adm-list" readOnly rows={Math.min(8, m.list.length + 1)} value={m.list.join('\n')} onFocus={(e) => e.target.select()} />
          <p className="tiny">Только подтверждённые почты с галочкой согласия. Скопируй в Brevo → Contacts → Import.</p>
        </>}
      </>}
    </section>
  );
}

function AdminStats() {
  const [days, setDays] = useState(7);
  const [st, setSt] = useState<Stats | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [other, setOther] = useState<Other | null>(null);
  const [noTrack, setNoTrack] = useState(() => { try { return localStorage.getItem(NOTRACK) === '1'; } catch { return false; } });
  const flipTrack = () => { const v = !noTrack; setNoTrack(v); try { localStorage.setItem(NOTRACK, v ? '1' : '0'); } catch { /* */ } };
  const load = (d = days) => {
    setBusy(true); setErr('');
    call<Other>('lm_admin_other', { p_days: d }).then(setOther).catch(() => setOther(null)); // before visits-clean.sql: no box
    call<Stats>('lm_admin_stats', { p_days: d }).then((x) => { if (x) setSt(x); else setErr('Нет доступа. Войди по почте владельца в Профиль → Аккаунт.'); })
      .catch((e) => setErr(`Не получилось загрузить (${e instanceof Error ? e.message : e}). Проверь интернет и что admin.sql запущен в Supabase.`)).finally(() => setBusy(false));
  };
  useEffect(() => { load(days); }, [days]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="adm">
      <AdminGa />
      <h3 className="ga-own">Наши цифры</h3>
      <div className="seg adm-seg">
        {[[1, 'Сегодня'], [7, '7 дней'], [30, '30 дней'], [90, '90 дней']].map(([d, l]) => (
          <button key={d} type="button" aria-pressed={days === d} onClick={() => setDays(d as number)}>{l}</button>
        ))}
      </div>
      {err && <div className="warn">{err}</div>}
      {!st && !err && <p className="tiny">Загружаю…</p>}
      {st && (
        <div className={busy ? 'adm-busy' : ''}>
          <div className="adm-kpi">
            <Kpi n={st.visitors} l="посетителей" />
            <Kpi n={st.app_users} l="открыли приложение" />
            <Kpi n={st.signups} l="оставили почту" />
            <Kpi n={st.accounts} l="вошли по почте" />
          </div>
          <p className="tiny">Сегодня {st.visitors_today} · новых {st.new_visitors} · вернулись снова {st.returning} · всего заходов {st.visits}</p>

          {(st.series ?? []).length > 1 && (
            <section className="adm-box">
              <h3>По дням</h3>
              <Bars series={st.series} />
              <div className="adm-legend"><span><i className="v" />посетители</span><span><i className="a" />в приложении</span><span><i className="s" />почты</span></div>
            </section>
          )}

          <List title="Откуда пришли" rows={(st.refs ?? []).map((r) => ({ k: refName(r.k), n: r.n }))} />
          {(st.utm ?? []).length > 0 && <List title="Метки ссылок (utm_source, ref)" rows={st.utm} />}
          <List title="Страны" rows={(st.countries ?? []).map((r) => ({ k: country(r.k), n: r.n }))} />
          {(st.cities ?? []).length > 0 && <List title="Города" rows={st.cities} />}
          <List title="Устройства" rows={(st.devices ?? []).map((r) => ({ k: DEV[r.k] ?? r.k, n: r.n }))} />
          <List title="Язык браузера" rows={(st.langs ?? []).map((r) => ({ k: lang(r.k), n: r.n }))} />
          <List title="Страницы" rows={(st.pages ?? []).map((r) => ({ k: PAGE[r.k] ?? r.k, n: r.n }))} />
          {other && (
            <section className="adm-box">
              <h3>Не посчитано как люди</h3>
              {(other.why ?? []).length === 0 && <p className="tiny">За этот период ничего не отсеяно.</p>}
              {(other.why ?? []).map((r) => (
                <div key={r.k} className="fd-arow"><span className="adm-k">{WHY[r.k] ?? r.k}</span><b>{r.n}</b></div>
              ))}
              {(other.places ?? []).length > 0 && <p className="tiny">Откуда роботы: {other.places.map((r) => `${r.k} (${r.n})`).join(', ')}</p>}
              <p className="tiny">Эти заходы не входят в цифры выше. Человек считается, только если страница была на экране 4 секунды или её прокрутили, коснулись.</p>
            </section>
          )}
          <label className="adm-box adm-notrack">
            <input type="checkbox" checked={noTrack} onChange={flipTrack} />
            <span><b>Не считать этот телефон</b><small>Твои заходы с этого устройства не попадут в статистику. Включи на каждом своём телефоне и компьютере.</small></span>
          </label>

          <section className="adm-box">
            <h3>Пользователи за всё время</h3>
            <div className="adm-grid">
              <Fact n={st.signups_total} l="почт с лендинга" />
              <Fact n={st.accounts_total} l="аккаунтов (вход по почте)" />
              <Fact n={st.profiles_total} l="профилей в Круге" />
              <Fact n={st.nicks} l="с ником" />
              <Fact n={st.circles_real} l={`кругов от 2 человек (всего ${st.circles})`} />
              <Fact n={st.members} l="участий в кругах" />
              <Fact n={st.active_circle_people} l="активны в Круге за 7 дней" />
              <Fact n={st.push} l="включили напоминания" />
            </div>
          </section>

          <MailBox />

          {(st.recent ?? []).length > 0 && (
            <section className="adm-box">
              <h3>Последние почты с лендинга</h3>
              <div className="adm-recent">
                {st.recent.map((r) => (
                  <div key={r.email}>
                    <span><b>{r.name || '—'}</b><small>{r.email}</small></span>
                    <small>{new Date(r.created).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' })} · {r.lang.toUpperCase()}</small>
                  </div>
                ))}
              </div>
            </section>
          )}
          {st.errors && Object.keys(st.errors).length > 0 && <p className="tiny">Часть цифр недоступна: {Object.entries(st.errors).map(([k, v]) => `${k} (${v})`).join('; ')}</p>}
          <button type="button" className="link-btn" onClick={() => load()} disabled={busy}>{busy ? 'Обновляю…' : '↻ Обновить'}</button>
          <p className="tiny">Посещения считаются без cookies и без IP: случайный номер браузера, страна и город по сети, источник перехода. Один человек на одной странице считается раз в день. Роботы, тестовые ссылки и твои телефоны считаются отдельно. Данные начали собираться с момента запуска счётчика.</p>
        </div>
      )}
    </div>
  );
}

function Kpi({ n, l }: { n: number | null; l: string }) { return <div><b>{n == null ? '—' : n.toLocaleString('ru-RU')}</b><small>{l}</small></div>; }
function Fact({ n, l }: { n: number | null; l: string }) { return <div><b>{n == null ? '—' : n.toLocaleString('ru-RU')}</b><small>{l}</small></div>; }

function List({ title, rows }: { title: string; rows: KN[] | null }) {
  if (!rows || rows.length === 0) return null;
  const max = Math.max(...rows.map((r) => r.n), 1);
  return (
    <section className="adm-box">
      <h3>{title}</h3>
      {rows.map((r) => (
        <div key={r.k} className="fd-arow">
          <span className="adm-k">{r.k}</span>
          <span className="adm-bar"><i style={{ width: `${(r.n / max) * 100}%` }} /></span>
          <b>{r.n}</b>
        </div>
      ))}
    </section>
  );
}

function Bars({ series }: { series: Stats['series'] }) {
  const max = Math.max(...series.map((x) => Math.max(x.v, x.s)), 1);
  const every = Math.ceil(series.length / 7);
  return (
    <div className="adm-chart" role="img" aria-label="Посетители по дням">
      {series.map((x, i) => (
        <div key={x.d} className="adm-col" title={`${dShort(x.d)}: ${x.v} посетителей, ${x.a} в приложении, ${x.s} почт`}>
          <div className="adm-stack">
            <i className="v" style={{ height: `${(x.v / max) * 100}%` }}><i className="a" style={{ height: x.v ? `${(x.a / x.v) * 100}%` : 0 }} /></i>
            {x.s > 0 && <em className="s" style={{ bottom: `${(x.s / max) * 100}%` }} />}
          </div>
          <small>{i % every === 0 || i === series.length - 1 ? dShort(x.d) : ''}</small>
        </div>
      ))}
    </div>
  );
}

interface BComment { id: number; slug: string; lang: string; name: string; body: string; parent: number | null; status: 'wait' | 'ok' | 'no'; at: string }
/** Comments under blog articles (supabase/blog-comments.sql): new ones wait here until approved. */
function AdminBlogComments() {
  const [l, setL] = useState<BComment[] | null>(null);
  const [err, setErr] = useState('');
  const load = () => call<BComment[]>('lm_blog_comments_admin', {}).then((r) => setL(r ?? [])).catch((e) => setErr(/404/.test(String(e)) ? 'Сначала запусти supabase/blog-comments.sql' : String(e.message || e)));
  useEffect(() => { load(); }, []);
  if (err) return <p className="tiny">{err}</p>;
  if (!l) return <p className="tiny">Загружаю…</p>;
  const set = async (id: number, st: 'ok' | 'no' | 'del') => { if (st === 'del' && !confirm('Удалить комментарий навсегда?')) return; await call('lm_blog_comment_set', { p_id: id, p_status: st }).catch(() => null); load(); };
  const wait = l.filter((x) => x.status === 'wait');
  return (
    <div className="adm-rep">
      <p className="tiny">{wait.length ? `Ждут проверки: ${wait.length}` : 'Новых комментариев нет.'} Одобренные видны всем под статьёй.</p>
      {l.map((x) => (
        <div key={x.id} className="adm-card" style={x.status !== 'wait' ? { opacity: 0.6 } : undefined}>
          <small>{new Date(x.at).toLocaleString('ru-RU')} · <a href={`${x.lang === 'en' ? '/en' : ''}/blog/${x.slug}/#comments`} target="_blank" rel="noopener">{x.lang === 'en' ? 'EN · ' : ''}{x.slug}</a> · <b>{x.name}</b>{x.parent ? ' · ответ' : ''}{x.status === 'ok' ? ' · одобрен' : x.status === 'no' ? ' · скрыт' : ''}</small>
          <p style={{ margin: '6px 0', whiteSpace: 'pre-wrap' }}>{x.body}</p>
          <div className="adm-act">
            {x.status !== 'ok' && <button type="button" className="ghost-btn" onClick={() => set(x.id, 'ok')}>Одобрить</button>}
            {x.status !== 'no' && <button type="button" className="ghost-btn" onClick={() => set(x.id, 'no')}>Скрыть</button>}
            <button type="button" className="link-btn" onClick={() => set(x.id, 'del')}>Удалить</button>
          </div>
        </div>
      ))}
    </div>
  );
}

interface Report { id: number; msg: number; reason: string; body: string; at: string; by: string; author: string; deleted: boolean }
/** Complaints about circle chat messages (supabase/chat.sql). The owner can remove the message for everyone. */
function AdminReports() {
  const [list, setList] = useState<Report[] | null>(null);
  const [err, setErr] = useState('');
  const load = () => call<Report[]>('lm_chat_reports', {}).then((r) => setList(r ?? [])).catch((e) => setErr(/404/.test(String(e)) ? 'Сначала запусти supabase/chat.sql' : String(e.message || e)));
  useEffect(() => { load(); }, []);
  if (err) return <p className="tiny">{err}</p>;
  if (!list) return <p className="tiny">Загружаю…</p>;
  if (!list.length) return <div className="adm-rep"><p className="tiny">Жалоб на сообщения нет, альхамдулиллях.</p><StoryReports /><AdminDm /></div>;
  return (
    <div className="adm-rep">
      {list.map((r) => (
        <div key={r.id} className="adm-card">
          <small>{new Date(r.at).toLocaleString('ru-RU')} · пожаловался {r.by || '?'} на {r.author || '?'}</small>
          <p style={{ margin: '6px 0', whiteSpace: 'pre-wrap' }}>{r.body}</p>
          {r.deleted ? <small>Сообщение уже удалено</small> : (
            <button type="button" className="link-btn" onClick={async () => { if (!confirm('Удалить это сообщение для всех?')) return; await call('lm_chat_admin_delete', { p_id: r.msg }).catch(() => null); load(); }}><Ic e="🗑" cls="lead" />Удалить сообщение</button>
          )}
        </div>
      ))}
      <StoryReports />
      <AdminDm />
    </div>
  );
}

interface ADmReport { id: number; reason: string; msgs: { who: 'by' | 'him'; kind: string; body: string; at: string }[]; done: boolean; at: string; by: string; who: string; who_uid: string; locked: boolean; n: number }
/** Reports about private chats (supabase/dm.sql): the last 20 messages; 3 reports close the person's DMs until a decision here. */
function AdminDm() {
  const [l, setL] = useState<ADmReport[] | null>(null);
  const [open, setOpen] = useState(0);
  const load = () => call<ADmReport[]>('lm_admin_dm_reports', {}).then((r) => setL(r ?? [])).catch(() => setL(null));
  useEffect(() => { load(); }, []);
  if (l === null) return null;
  const act = async (x: ADmReport, a: 'ok' | 'lock') => { await call('lm_admin_dm_report', { p_id: x.id, p_act: a }).catch(() => null); load(); };
  return (
    <>
      <h3>Жалобы на личные сообщения</h3>
      {!l.length && <p className="tiny">Жалоб нет.</p>}
      {l.map((x) => (
        <div key={x.id} className="adm-card" style={x.done ? { opacity: 0.6 } : undefined}>
          <small>{new Date(x.at).toLocaleString('ru-RU')} · {x.by || '?'} пожаловался на <b>{x.who || '?'}</b> · всего жалоб за 30 дней: {x.n}{x.locked ? ' · личка закрыта' : ''}{x.done ? ' · решено' : ''}</small>
          {x.reason && <small>Причина: {x.reason}</small>}
          <button type="button" className="link-btn" onClick={() => setOpen(open === x.id ? 0 : x.id)}>{open === x.id ? 'Скрыть переписку' : `Показать переписку (${x.msgs.length})`}</button>
          {open === x.id && (
            <div className="adm-dm">
              {x.msgs.map((m, i) => <p key={i} style={{ margin: '4px 0', whiteSpace: 'pre-wrap' }}><b>{m.who === 'by' ? x.by : x.who}:</b> {m.body}</p>)}
            </div>
          )}
          {!x.done && (
            <div className="adm-act">
              <button type="button" className="ghost-btn" onClick={() => act(x, 'ok')}>Всё в порядке, открыть личку</button>
              <button type="button" className="ghost-btn" onClick={() => act(x, 'lock')}>Оставить закрытой</button>
            </div>
          )}
        </div>
      ))}
    </>
  );
}

interface SReport { id: number; story: number | null; reason: string; body: string; at: string; by: string; author: string; deleted: boolean }
/** Complaints about stories in circles (supabase/stories.sql). Shown under the chat complaints once that file is run. */
function StoryReports() {
  const [list, setList] = useState<SReport[] | null>(null);
  const load = () => call<SReport[]>('lm_story_reports', {}).then((r) => setList(r ?? [])).catch(() => setList(null));
  useEffect(() => { load(); }, []);
  if (!list?.length) return null;
  return (
    <>
      <h3>Жалобы на сторис: {list.length}</h3>
      {list.map((r) => (
        <div key={r.id} className="adm-card">
          <small>{new Date(r.at).toLocaleString('ru-RU')} · пожаловался {r.by || '?'} на {r.author || '?'}{r.reason ? ` · ${r.reason}` : ''}</small>
          <p style={{ margin: '6px 0', whiteSpace: 'pre-wrap' }}>{r.body}</p>
          {r.deleted || !r.story ? <small>Сторис уже нет</small> : (
            <button type="button" className="link-btn" onClick={async () => { if (!confirm('Удалить эту сторис для всех?')) return; await call('lm_story_admin_delete', { p_id: r.story }).catch(() => null); load(); }}><Ic e="🗑" cls="lead" />Удалить сторис</button>
          )}
        </div>
      ))}
    </>
  );
}

/** «Халяль-сканер», shared base: halal signs people photographed. Approved ones turn green for everyone. */
function AdminHalal() {
  const [list, setList] = useState<QueueItem[] | null>(null);
  const [err, setErr] = useState('');
  const load = () => halalQueue().then((r) => setList(r ?? [])).catch((e) => setErr(/nosql/.test(String(e)) ? 'Сначала запусти supabase/halal.sql в Supabase → SQL Editor.' : 'Не получилось загрузить. Проверь интернет.'));
  useEffect(() => { load(); }, []);
  const decide = async (code: string, ok: boolean) => { await halalDecide(code, ok).catch(() => null); setList((l) => (l ?? []).filter((x) => x.code !== code)); };
  if (err) return <p className="tiny">{err}</p>;
  if (!list) return <p className="tiny">Загружаю…</p>;
  if (!list.length) return <p className="tiny">Новых знаков халяль на проверке нет.</p>;
  return (
    <div className="adm-rep">
      <p className="tiny">Одобряй, только если на фото виден знак халяль на упаковке именно этого товара. По правилу из макета лучше дождаться 3 подтверждений.</p>
      {list.map((x) => (
        <div key={x.code} className="adm-card adm-halal">
          <b>{x.name || 'Без названия'}</b>
          <small>штрихкод {x.code} · подтверждений: {x.signs} · {new Date(x.last).toLocaleDateString('ru-RU')}</small>
          {x.photos?.length ? <div className="adm-ph">{x.photos.map((b, i) => <img key={i} src={`data:image/jpeg;base64,${b}`} alt={`Фото знака ${i + 1}`} />)}</div> : <small>Без фото</small>}
          {x.ingredients && <small className="adm-ing">Состав: {x.ingredients}</small>}
          <div className="adm-act">
            <button type="button" className="pri-btn" onClick={() => decide(x.code, true)}>Одобрить знак</button>
            <button type="button" className="ghost-btn" onClick={() => decide(x.code, false)}>Отклонить</button>
          </div>
        </div>
      ))}
    </div>
  );
}

/** «Гиды» for umrah: applications with the diploma and licence photos. The photos are deleted after the decision. */
function AdminGuides() {
  const [list, setList] = useState<QueueGuide[] | null>(null);
  const [err, setErr] = useState('');
  const [ticks, setTicks] = useState<Record<string, Record<string, boolean>>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const load = () => guideQueue().then((r) => setList(r ?? [])).catch((e) => setErr(/nosql/.test(String(e)) ? 'Сначала запусти supabase/guides.sql в Supabase → SQL Editor.' : 'Не получилось загрузить. Проверь интернет.'));
  useEffect(() => { load(); }, []);
  const tick = (uid: string, k: string) => setTicks((t) => ({ ...t, [uid]: { ...t[uid], [k]: !t[uid]?.[k] } }));
  const decide = async (uid: string, ok: boolean) => {
    await guideDecide(uid, ok, ticks[uid] ?? {}, notes[uid] ?? '').catch(() => null);
    setList((l) => (l ?? []).filter((x) => x.uid !== uid));
  };
  if (err) return <p className="tiny">{err}</p>;
  if (!list) return <p className="tiny">Загружаю…</p>;
  if (!list.length) return <div className="adm-rep"><GuideReportsBox /><p className="tiny">Новых заявок гидов нет.</p></div>;
  return (
    <div className="adm-rep">
      <GuideReportsBox />
      <p className="tiny">Поставь галочки только за то, что действительно проверил. После решения фото документов удаляются, остаются лишь галочки. Одобрить можно с галочкой «диплом», а гида на месте ещё и с галочкой «лицензия КСА».</p>
      {list.map((g) => {
        const t = ticks[g.uid] ?? {};
        return (
          <div key={g.uid} className="adm-card adm-halal">
            <b>{g.name}</b>
            <small>{g.email || 'без почты'} · {g.langs.join(', ')} · {new Date(g.updated).toLocaleDateString('ru-RU')}</small>
            <small><b>Вид:</b> {g.kind === 'mentor' ? 'Наставник онлайн (лицензия не нужна)' : `Гид на месте · лицензия КСА${g.lic_until ? ` до ${g.lic_until}` : ''}`}</small>
            <small><b>Знание:</b> {g.school}{g.field ? `, ${g.field}` : ''}{g.grad ? `, ${g.grad}` : ''} · {g.years} лет · {g.groups} групп</small>
            <small><b>Где:</b> {g.place === 'makkah' ? 'Мекка' : g.place === 'madinah' ? 'Медина' : `готов вылететь${g.city ? ` из ${g.city}` : ''}`}{g.until ? ` до ${g.until}` : ''}{g.sisters ? ' · для сестёр' : ''}</small>
            {g.services.length > 0 && <small><b>Услуги:</b> {g.services.map((s) => s.t).join(' · ')}</small>}
            {g.imam && <small><b>Рекомендует:</b> {g.imam}</small>}
            {g.about && <small className="adm-ing">{g.about}</small>}
            <div className="adm-ph">
              {g.diploma_photo ? <img src={`data:image/jpeg;base64,${g.diploma_photo}`} alt="Диплом" /> : <small>Фото диплома нет (могло быть удалено после прошлой проверки)</small>}
              {g.license_photo && <img src={`data:image/jpeg;base64,${g.license_photo}`} alt="Лицензия" />}
            </div>
            <label className="chk"><input type="checkbox" checked={Boolean(t.diploma)} onChange={() => tick(g.uid, 'diploma')} /> Диплом или иджаза проверены</label>
            {g.license && g.kind !== 'mentor' && <label className="chk"><input type="checkbox" checked={Boolean(t.license)} onChange={() => tick(g.uid, 'license')} /> Лицензия КСА проверена и действует</label>}
            {g.imam && <label className="chk"><input type="checkbox" checked={Boolean(t.imam)} onChange={() => tick(g.uid, 'imam')} /> Рекомендацию подтвердил</label>}
            <input placeholder="Заметка для гида (если отклоняешь)" value={notes[g.uid] ?? ''} onChange={(e) => setNotes((n) => ({ ...n, [g.uid]: e.target.value }))} />
            <div className="adm-act">
              <button type="button" className="pri-btn" disabled={!t.diploma || (g.kind !== 'mentor' && !t.license)} onClick={() => decide(g.uid, true)}>Одобрить</button>
              <button type="button" className="ghost-btn" onClick={() => decide(g.uid, false)}>Отклонить</button>
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** Reports on guides from pilgrims: close, or close and take the guide out of the list. */
function GuideReportsBox() {
  const [list, setList] = useState<GuideReport[] | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});
  useEffect(() => { guideReports().then((r) => setList(r ?? [])).catch(() => setList([])); }, []);
  if (!list?.length) return null;
  const done = async (id: string, hide: boolean) => { await guideReportDone(id, hide, notes[id] ?? '').catch(() => null); setList((l) => (l ?? []).filter((x) => x.id !== id)); };
  return (
    <>
      <h3><Ic e="⚑" cls="lead" />Жалобы на гидов: {list.length}</h3>
      {list.map((r) => (
        <div key={r.id} className="adm-card adm-halal">
          <b>{r.gname}</b>
          <small>от {r.from} · {new Date(r.created).toLocaleDateString('ru-RU')}{r.status === 'no' ? ' · уже скрыт' : ''}</small>
          <small className="adm-ing">{r.text}</small>
          <input placeholder="Причина для гида (если скрываешь)" value={notes[r.id] ?? ''} onChange={(e) => setNotes((n) => ({ ...n, [r.id]: e.target.value }))} />
          <div className="adm-act">
            <button type="button" className="ghost-btn" onClick={() => done(r.id, false)}>Закрыть жалобу</button>
            <button type="button" className="pri-btn" onClick={() => done(r.id, true)}>Скрыть гида</button>
          </div>
        </div>
      ))}
    </>
  );
}

// Open circles (supabase/open-circles.sql): check circles «для всех» (known teacher or mosque), close a bad one,
// and look at anonymous dua requests people complained about.
interface AOpen { code: string; title: string; kind: string; about: string; who: string; wants_all: boolean; verified: boolean; join: string; city: string; lang: string; n: number; owner: string; nick: string | null; opened: string }
interface ADua { id: number; body: string; reports: number; hidden: boolean; created: string }
interface APost { id: number; body: string; reports: number; hidden: boolean; created: string; circle: string; by: string | null }
/** Posts with reports (three hide a post until a decision here). */
function AdminPosts() {
  const [l, setL] = useState<APost[] | null>(null);
  const load = () => call<APost[]>('lm_admin_posts', {}).then((r) => setL(r ?? [])).catch(() => setL(null));
  useEffect(() => { load(); }, []);
  if (l === null) return null;
  const act = async (x: APost, hide: boolean | null) => { if (hide === null && !confirm('Удалить пост совсем?')) return; await call('lm_admin_post', { p_id: x.id, p_hide: hide }).catch(() => null); load(); };
  return (
    <>
      <h3>Жалобы на посты</h3>
      {!l.length && <p className="tiny">Жалоб нет.</p>}
      {l.map((x) => (
        <div key={x.id} className="adm-card">
          <small><b>{x.circle}</b>{x.by ? ` · ${x.by}` : ''}</small>
          <small>«{x.body.length > 300 ? x.body.slice(0, 298) + '…' : x.body}»</small>
          <small>{x.reports} жалоб · {x.hidden ? 'скрыт' : 'виден'} · {new Date(x.created).toLocaleString('ru-RU')}</small>
          <div className="adm-act">
            {x.hidden ? <button type="button" className="ghost-btn" onClick={() => act(x, false)}>Вернуть</button> : <button type="button" className="ghost-btn" onClick={() => act(x, true)}>Скрыть</button>}
            <button type="button" className="ghost-btn" onClick={() => act(x, null)}>Удалить</button>
          </div>
        </div>
      ))}
    </>
  );
}

function AdminOpen() {
  const [d, setD] = useState<{ circles: AOpen[]; dua: ADua[] } | null>(null);
  const [err, setErr] = useState('');
  const load = () => call<{ circles: AOpen[]; dua: ADua[] }>('lm_admin_open', {}).then((r) => setD(r ?? { circles: [], dua: [] })).catch((e) => setErr(/404|Could not find/.test(String(e)) ? 'Сначала запусти supabase/open-circles.sql в Supabase → SQL Editor.' : 'Не получилось загрузить. Проверь интернет.'));
  useEffect(() => { load(); }, []);
  if (err) return <p className="tiny">{err}</p>;
  if (!d) return <p className="tiny">Загружаю…</p>;
  const verify = async (c: AOpen, ok: boolean) => { await call('lm_admin_open_verify', { p_code: c.code, p_ok: ok }).catch(() => null); load(); };
  const close = async (c: AOpen) => { if (!confirm(`Убрать «${c.title}» из «Найти круг»? Участники останутся.`)) return; await call('lm_admin_open_close', { p_code: c.code }).catch(() => null); load(); };
  const dua = async (x: ADua, hide: boolean | null) => { await call('lm_admin_dua', { p_id: x.id, p_hide: hide }).catch(() => null); load(); };
  const WHO: Record<string, string> = { brothers: 'только братья', sisters: 'только сёстры', all: 'для всех' };
  return (
    <div className="adm-rep">
      <p className="tiny">«Для всех» (братья и сёстры вместе) включай только знакомым учителям и мечетям. После проверки круг виден всем и становится только текстовым.</p>
      {!d.circles.length && <p className="tiny">Открытых кругов пока нет.</p>}
      {d.circles.map((c) => (
        <div key={c.code} className="adm-card adm-halal">
          <b>{c.title}</b>
          <small>{c.owner}{c.nick ? ` @${c.nick}` : ''} · {c.n} чел. · {c.city || 'онлайн'} · {c.lang} · {c.join === 'open' ? 'вход сразу' : 'по просьбе'}</small>
          <small><b>Сейчас:</b> {WHO[c.who] ?? c.who}{c.verified ? ' · ✓ проверен' : ''}{c.wants_all && !c.verified ? ' · просит «для всех»' : ''}</small>
          {c.about && <small className="adm-ing">{c.about}</small>}
          <div className="adm-act">
            {c.wants_all && !c.verified && <button type="button" className="pri-btn" onClick={() => verify(c, true)}>Проверен: для всех</button>}
            {!c.wants_all && !c.verified && <button type="button" className="ghost-btn" onClick={() => verify(c, true)}>Отметить «проверено»</button>}
            {c.verified && <button type="button" className="ghost-btn" onClick={() => verify(c, false)}>Снять проверку</button>}
            <button type="button" className="ghost-btn" onClick={() => close(c)}>Убрать из каталога</button>
          </div>
        </div>
      ))}
      <AdminPosts />
      <h3>Жалобы на просьбы о дуа</h3>
      {!d.dua.length && <p className="tiny">Жалоб нет.</p>}
      {d.dua.map((x) => (
        <div key={x.id} className="adm-card">
          <small>«{x.body}»</small>
          <small>{x.reports} жалоб · {x.hidden ? 'скрыта' : 'видна'} · {new Date(x.created).toLocaleString('ru-RU')}</small>
          <div className="adm-act">
            {x.hidden ? <button type="button" className="ghost-btn" onClick={() => dua(x, false)}>Вернуть</button> : <button type="button" className="ghost-btn" onClick={() => dua(x, true)}>Скрыть</button>}
            <button type="button" className="ghost-btn" onClick={() => dua(x, null)}>Удалить</button>
          </div>
        </div>
      ))}
    </div>
  );
}

interface ATeach { uid: string; name: string; nick: string | null; gender: string | null; subjects: string[]; proof: string; ref: string; about: string; status: 'pending' | 'ok' | 'no'; created: string; circles: number }
const SUBJ: Record<string, string> = { tajwid: 'Таджвид', hifz: 'Хифз', arabic: 'Арабский', new: 'Основы для новых', fiqh: 'Фикх для сестёр', kids: 'Для детей' };

/** Teachers who sent their ijazah or diploma: look at the photo, contact the reference, then approve or decline. */
interface AFounder { no: number | null; code: string; tier: string; amount: number; name: string; email: string; country: string; wall: string; status: string; paid: string | null; created: string; session: string | null }
const TIER_RU: Record<string, string> = { f100: 'Основатель', f250: 'Ансар', f500: 'Мухсин', f1000: 'Партнёр' };
function AdminFounders() {
  const [d, setD] = useState<{ sum: number; list: AFounder[]; pending: number } | null>(null);
  const [err, setErr] = useState('');
  useEffect(() => { call<{ sum: number; list: AFounder[]; pending: number }>('lm_admin_founders', {}).then((r) => setD(r)).catch((e) => setErr(/404|Could not find/.test(String(e)) ? 'Сначала запусти supabase/founders.sql в Supabase → SQL Editor.' : 'Не получилось загрузить. Проверь интернет.')); }, []);
  if (err) return <p className="pro-note">{err}</p>;
  if (!d) return <p className="tiny">Загружаю…</p>;
  return (
    <div className="adm-sec">
      <p><b>Собрано: €{(d.sum / 100).toLocaleString('ru-RU')}</b> · записей: {d.list.filter((x) => x.status === 'paid').length} оплаченных, {d.list.filter((x) => x.status === 'test').length} тестовых{d.pending ? `, ${d.pending} незавершённых за сутки` : ''}</p>
      <p className="tiny">Оплата идёт через Stripe (ключи STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET и SUPABASE_SERVICE_KEY в Vercel). Чеки и возвраты: в панели Stripe. Тестовые записи на стене не показываются и в сумму не входят.</p>
      {!d.list.length && <p className="tiny">Пока никого. Тестовую запись можно сделать в Профиль → Круг основателей (кнопка владельца).</p>}
      <div className="fd-alist">
        {d.list.map((x) => (
          <div key={x.code} className="fd-arow">
            <b>{x.no ? `F-${String(x.no).padStart(4, '0')}` : '—'} · {TIER_RU[x.tier] ?? x.tier} · €{(x.amount / 100).toLocaleString('ru-RU')}{x.status === 'test' ? ' · тест' : x.status === 'refunded' ? ' · возврат' : ''}</b>
            <small>{x.name} · {x.email}{x.country ? ` · ${x.country}` : ''} · на стене: {x.wall || 'анонимно'} · {new Date(x.paid || x.created).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</small>
            <small><a href={`/api/invest?op=cert&code=${encodeURIComponent(x.code)}`} target="_blank" rel="noopener">Сертификат</a>{x.session ? ` · Stripe ${x.session.slice(0, 18)}…` : ''}</small>
          </div>
        ))}
      </div>
    </div>
  );
}

// «Оплаты» (06.12.2026): crypto payments through NOWPayments (supabase/crypto-pay.sql, api/_crypto.js).
interface APay { id: string; plan: string; eur: number; status: string; pay_currency: string | null; pay_amount: number | null; actually_paid: number | null; outcome_amount: number | null; outcome_currency: string | null; created: string; paid: string | null; until: string | null; email: string; np_id: string | null; nick: string | null; name: string | null }
interface ACrypto { week_eur: number; week_n: number; all_eur: number; all_n: number; wait_n: number; list: APay[] }
const PAY_PLAN: Record<string, string> = { month: 'Pro месяц', year: 'Pro год', family: 'Family', gift: 'Подари Pro', support: 'Поддержка', f100: 'Основатель', f250: 'Ансар', f500: 'Мухсин', f1000: 'Партнёр' };
const PAY_ST: Record<string, [string, string]> = {
  finished: ['оплачено', 'ok'], waiting: ['ждём перевод', 'w'], confirming: ['ждём сеть', 'w'], confirmed: ['ждём сеть', 'w'], sending: ['отправляем тебе', 'w'],
  partially_paid: ['мало, доплата', 'x'], expired: ['время вышло', 'n'], failed: ['ошибка', 'x'], refunded: ['возврат', 'n'],
};
function AdminCrypto() {
  const [d, setD] = useState<ACrypto | null>(null);
  const [err, setErr] = useState('');
  useEffect(() => { call<ACrypto>('lm_admin_crypto', {}).then((r) => setD(r)).catch((e) => setErr(/404|Could not find/.test(String(e)) ? 'Сначала запусти supabase/crypto-pay.sql в Supabase → SQL Editor.' : 'Не получилось загрузить. Проверь интернет.')); }, []);
  if (err) return <p className="pro-note">{err}</p>;
  if (!d) return <p className="tiny">Загружаю…</p>;
  const dt = (x: string | null) => (x ? new Date(x).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—');
  const csv = () => {
    const head = ['Дата', 'Тариф', 'Цена EUR', 'Статус', 'Монета', 'Сумма', 'Получено', 'Пришло тебе', 'Валюта', 'Pro до', 'Почта', 'Ник', 'NOWPayments ID'];
    const rows = d.list.map((x) => [x.paid || x.created, PAY_PLAN[x.plan] ?? x.plan, x.eur, PAY_ST[x.status]?.[0] ?? x.status, (x.pay_currency || '').toUpperCase(), x.pay_amount ?? '', x.actually_paid ?? '', x.outcome_amount ?? '', (x.outcome_currency || '').toUpperCase(), x.until ?? '', x.email, x.nick ?? '', x.np_id ?? '']);
    const text = [head, ...rows].map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(';')).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\ufeff' + text], { type: 'text/csv;charset=utf-8' }));
    a.download = `living-muslim-oplaty-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
  };
  return (
    <div className="adm-sec">
      <div className="cpa-kp"><div><b>€{Number(d.week_eur).toLocaleString('ru-RU')}</b><small>за 7 дней</small></div><div><b>{d.week_n}</b><small>оплат</small></div><div><b>{d.wait_n}</b><small>ждут</small></div></div>
      <p className="tiny">Всего: €{Number(d.all_eur).toLocaleString('ru-RU')}, оплат: {d.all_n}. Всё уходит на USDT TRC20 (Trust Wallet), комиссия NOWPayments ≈ 0,5%. Подробности каждой оплаты: в панели NOWPayments → Payments history.</p>
      {!d.list.length && <p className="tiny">Пока оплат нет.</p>}
      <div className="fd-alist">
        {d.list.map((x) => {
          const st = PAY_ST[x.status] ?? [x.status, 'n'];
          return (
            <div key={x.id} className="fd-arow">
              <b>{PAY_PLAN[x.plan] ?? x.plan} · €{x.eur} · <span className={`cpa-pill ${st[1]}`}>{st[0]}</span></b>
              <small>{x.actually_paid ?? x.pay_amount ?? '—'} {(x.pay_currency || '').toUpperCase()}{x.outcome_amount ? ` → тебе ${x.outcome_amount} ${(x.outcome_currency || '').toUpperCase()}` : ''} · {dt(x.paid || x.created)}</small>
              <small>{x.nick ? `@${x.nick}` : x.name || 'без ника'}{x.email ? ` · ${x.email}` : ''}{x.until ? ` · Pro до ${new Date(x.until).toLocaleDateString('ru-RU')}` : ''}</small>
            </div>
          );
        })}
      </div>
      {d.list.length > 0 && <button type="button" className="ghost-btn big-btn" onClick={csv}>Выгрузить для бухгалтера (CSV)</button>}
    </div>
  );
}

interface ACharity { id?: number; title: string; org: string; kind: string; url: string; region: string; note: string; jariya: boolean; on: boolean; sort: number }
interface ASadaqa {
  sum: number; pool: number; charities: ACharity[];
  pays: { kind: 'gift' | 'support'; eur: number; mode: string; sign: string; wall: string; status: string; periods: number; paid: string | null; nick: string | null; name: string | null; opened: number }[];
  asks: { status: string; note: string; created: string; got: string | null; months: number; nick: string | null; name: string | null }[];
}
const CH_KIND: Record<string, string> = { water: 'Вода', orphans: 'Сироты', food: 'Еда', mosque: 'Мечети', urgent: 'Срочно', other: 'Другое' };
const EMPTY_CH: ACharity = { title: '', org: '', kind: 'water', url: 'https://', region: '', note: '', jariya: false, on: true, sort: 0 };
function AdminSadaqa() {
  const [d, setD] = useState<ASadaqa | null>(null);
  const [err, setErr] = useState('');
  const [ed, setEd] = useState<ACharity | null>(null);
  const [msg, setMsg] = useState('');
  const load = () => call<ASadaqa>('lm_admin_sadaqa', {}).then((r) => setD(r)).catch((e) => setErr(/404|Could not find/.test(String(e)) ? 'Сначала запусти supabase/sadaqa.sql в Supabase → SQL Editor.' : 'Не получилось загрузить. Проверь интернет.'));
  useEffect(() => { load(); }, []);
  if (err) return <p className="pro-note">{err}</p>;
  if (!d) return <p className="tiny">Загружаю…</p>;
  const dt = (x: string | null) => (x ? new Date(x).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—');
  const save = async () => {
    if (!ed) return;
    const id = await call<number | null>('lm_admin_charity_save', { p: ed }).catch(() => null);
    if (!id) { setMsg('Нужны название и ссылка, начинающаяся с https://'); return; }
    setEd(null); setMsg(''); load();
  };
  const del = async (c: ACharity) => { if (!c.id || !confirm(`Удалить «${c.title}»?`)) return; await call('lm_admin_charity_del', { p_id: c.id }).catch(() => null); load(); };
  const gifts = d.pays.filter((x) => x.kind === 'gift'), sup = d.pays.filter((x) => x.kind === 'support');
  const set = (p: Partial<ACharity>) => setEd((x) => (x ? { ...x, ...p } : x));
  return (
    <div className="adm-sec">
      <p><b>Собрано: €{d.sum.toLocaleString('ru-RU')}</b> · подарков Pro: {gifts.filter((x) => x.status !== 'test').length} · сторонников: {sup.filter((x) => x.status !== 'test').length} · просьб ждёт: {d.asks.filter((x) => x.status === 'wait').length} · месяцев в запасе: {d.pool}</p>
      <p className="tiny">Оплата через Stripe, как у основателей. В вебхук Stripe (адрес /api/invest?op=paid) добавь ещё события invoice.paid и customer.subscription.deleted: они нужны для «каждый месяц». Тестовые записи на стене и в сумме не считаются.</p>

      <h3 className="pf-sub">Куда отдать · фонды</h3>
      <p className="tiny">Этот список видят все в Садака → «Куда отдать». Деньги идут прямо в фонд, мимо нас. «Джария» = колодец, мечеть, Коран: отметка добавит запись в «Джарию».</p>
      {d.charities.map((c) => (
        <div key={c.id} className="adm-card">
          <b>{c.title}{!c.on ? ' · скрыт' : ''}</b>
          <small>{CH_KIND[c.kind] ?? c.kind} · {[c.org, c.note, c.region].filter(Boolean).join(' · ')}{c.jariya ? ' · джария' : ''}</small>
          <small><a href={c.url} target="_blank" rel="noopener noreferrer">{c.url}</a></small>
          <div className="adm-act"><button type="button" className="ghost-btn" onClick={() => setEd(c)}>Изменить</button><button type="button" className="link-btn" onClick={() => del(c)}>Удалить</button></div>
        </div>
      ))}
      {ed ? (
        <div className="adm-card sq-adm-form">
          <input value={ed.title} onChange={(e) => set({ title: e.target.value })} placeholder="Что: Колодец в Чаде" maxLength={80} />
          <input value={ed.org} onChange={(e) => set({ org: e.target.value })} placeholder="Фонд" maxLength={80} />
          <input value={ed.url} onChange={(e) => set({ url: e.target.value })} placeholder="https://…" maxLength={300} />
          <input value={ed.note} onChange={(e) => set({ note: e.target.value })} placeholder="Сумма: от €5, €30/мес" maxLength={40} />
          <input value={ed.region} onChange={(e) => set({ region: e.target.value })} placeholder="Где принимают: Европа, Россия, весь мир" maxLength={40} />
          <div className="choices">{Object.entries(CH_KIND).map(([k, l]) => <button key={k} type="button" aria-pressed={ed.kind === k} onClick={() => set({ kind: k })}>{l}</button>)}</div>
          <label className="check-row"><input type="checkbox" checked={ed.jariya} onChange={(e) => set({ jariya: e.target.checked })} /> Садака джария</label>
          <label className="check-row"><input type="checkbox" checked={ed.on} onChange={(e) => set({ on: e.target.checked })} /> Показывать людям</label>
          <label className="check-row">Порядок <input type="number" value={ed.sort} onChange={(e) => set({ sort: Number(e.target.value) || 0 })} style={{ width: 70 }} /></label>
          <div className="adm-act"><button type="button" className="pri-btn" onClick={save}>Сохранить</button><button type="button" className="link-btn" onClick={() => { setEd(null); setMsg(''); }}>Отмена</button></div>
          {msg && <small>{msg}</small>}
        </div>
      ) : <button type="button" className="ghost-btn" onClick={() => setEd({ ...EMPTY_CH })}>＋ Добавить фонд</button>}

      <h3 className="pf-sub">Просьбы о Pro</h3>
      {!d.asks.length && <p className="tiny">Пока никто не просил.</p>}
      {d.asks.slice(0, 50).map((a, i) => (
        <div key={i} className="fd-arow"><b>{a.name || 'Без имени'}{a.nick ? ` @${a.nick}` : ''} · {a.status === 'wait' ? 'ждёт' : `получил ${a.months} мес.`}</b><small>{a.note || 'без пояснения'} · {dt(a.created)}{a.got ? ` → ${dt(a.got)}` : ''}</small></div>
      ))}

      <h3 className="pf-sub">Оплаты</h3>
      {!d.pays.length && <p className="tiny">Пока ни одной. Тестовую запись можно сделать на экранах «Подари Pro» и «Поддержать» (кнопка владельца).</p>}
      {d.pays.map((p, i) => (
        <div key={i} className="fd-arow">
          <b>{p.kind === 'gift' ? 'Подарок Pro' : 'Сторонник'} · €{p.eur}{p.mode === 'month' ? ` × ${p.periods} мес.` : ''}{p.status === 'test' ? ' · тест' : p.status === 'ended' ? ' · остановлено' : ''}</b>
          <small>{p.name || 'Без имени'}{p.nick ? ` @${p.nick}` : ''} · {p.kind === 'gift' ? `открыто людям: ${p.opened}${p.sign === 'nick' ? ' · от ника' : ' · тайно'}` : `на стене: ${p.wall || 'анонимно'}`} · {dt(p.paid)}</small>
        </div>
      ))}
    </div>
  );
}

/** hide: those whose card stands above this list (the tile «Гиды и учителя» of Мухтасиб). */
function AdminTeachers({ hide }: { hide?: string[] }) {
  const [d, setD] = useState<ATeach[] | null>(null);
  const [err, setErr] = useState('');
  const [big, setBig] = useState('');
  const load = () => call<ATeach[]>('lm_admin_teachers', {}).then((r) => setD(r ?? [])).catch((e) => setErr(/404|Could not find/.test(String(e)) ? 'Сначала запусти supabase/sisters-circles.sql в Supabase → SQL Editor.' : 'Не получилось загрузить. Проверь интернет.'));
  useEffect(() => { load(); }, []);
  if (err) return <p className="tiny">{err}</p>;
  if (!d) return <p className="tiny">Загружаю…</p>;
  const set = async (t: ATeach, ok: boolean) => { await call('lm_admin_teacher_set', { p_uid: t.uid, p_ok: ok }).catch(() => null); load(); };
  const list = d.filter((t) => !hide?.includes(t.uid));
  const ST = { pending: 'ждёт проверки', ok: '✓ проверена', no: 'отказано' };
  return (
    <div className="adm-rep">
      <p className="tiny">Посмотри фото иджазы или диплома и свяжись с тем, кто рекомендовал. После «Проверена» на открытых кругах учительницы появится значок. Фото видят только владельцы.</p>
      {!list.length && <p className="tiny">{hide ? 'Проверенных учителей пока нет.' : 'Заявок пока нет.'}</p>}
      {list.map((t) => (
        <div key={t.uid} className="adm-card adm-halal">
          <b>{t.name || 'Без имени'}{t.nick ? ` @${t.nick}` : ''}</b>
          <small>{t.gender === 'f' ? 'сестра' : t.gender === 'm' ? 'брат' : 'пол не указан'} · {t.subjects.map((x) => SUBJ[x] ?? x).join(', ')} · открытых кругов: {t.circles} · {new Date(t.created).toLocaleDateString('ru-RU')}</small>
          <small><b>Сейчас:</b> {ST[t.status]}</small>
          {t.ref && <small><b>Рекомендация:</b> {t.ref}</small>}
          {t.about && <small className="adm-ing">{t.about}</small>}
          {t.proof ? <img className="adm-proof" src={t.proof} alt="Документ" onClick={() => setBig(big === t.uid ? '' : t.uid)} style={{ maxWidth: big === t.uid ? '100%' : 160 }} /> : <small>Фото документа нет</small>}
          <div className="adm-act">
            {t.status !== 'ok' && <button type="button" className="pri-btn" onClick={() => set(t, true)}>Проверена</button>}
            {t.status !== 'no' && <button type="button" className="ghost-btn" onClick={() => set(t, false)}>{t.status === 'ok' ? 'Снять значок' : 'Отказать'}</button>}
          </div>
        </div>
      ))}
    </div>
  );
}
