// «Штаб» → Сафир · соцсети (08.12.2026, mockup /mnt/project-files/safir approved).
// Hire (places, money limit), «План» of the week («Утвердить план», free), «Ролики»: script and storyboard → «Снимать»
// (paid video through Vercel AI Gateway) → video → «Опубликовать» (Instagram Reels, YouTube Shorts, Telegram at the
// planned time), «Вышло» with links, «Комната»: money, places, rhythm, voice rules. Data: src/safir.ts, server: api/_safir.js.
// Nothing goes out without the owner's «Опубликовать» (only ayah posts of the channel if he chose «Аят сам»).
import { hqLoad, hqPeek } from '../hqCache';
import { useContext, useEffect, useState } from 'react';
import { TeamFace } from './TeamFace';
import { AgentAsk } from './AgentAsk';
import { SafirWriter } from './SafirWriter';
import { ShotsRoom } from './SafirPics';
import { NewPost } from './SafirNewPost';
import { byOf } from './SafirOwn';
import { SafirStats } from './SafirStats';
import { SafirGroups, useGroups } from './SafirGroups';
import { SafirComments, useCmCount } from './SafirComments';
import { SafirFind, useFdCount } from './SafirFind';
import { ExtCard, ExtChip, ExtSwitch, useExt } from './SafirExt';
import {
  SF_DEF_VIDEO, SF_FONTS, SF_PLAT, SF_SOUNDS, SF_SUB_STYLES, SF_VIDEO, sfShots, safirAct, safirCfgSet, safirEdit, safirLoad, safirOp, sfEst, sfFitDur, sfHasDraft, sfIsIg, sfNetsOf, sfWaiting,
  type SafirState, type SfCfg, type SfFont, type SfItem, type SfPlat, type SfSubStyle,
} from '../safir';
import { brandOf } from '../safirScenes';
import { sfMissed, safirMiss, SF_NET_NAME, SF_SOUND_GROUP, type SfIdea } from '../safir';
import { SfMember, ItemCard, NetChips, PostRow, dayOf, errText, fromLocal, hm, toLocal, kindLabel, netState, sfClean, usd, useSoundPreview, when } from './SafirPost';

const nf = (n: number) => Number(n || 0).toLocaleString('ru-RU');

export interface SfCard { key: string; tag: [string, string]; rank: number; node: JSX.Element }
/** Everything of Сафир that waits for the owner, for «Решить». */
export function safirCards(s: SafirState | null, reload: () => void): SfCard[] {
  if (!s) return [];
  const w = sfWaiting(s);
  const out: SfCard[] = [];
  if (w.plan.length) out.push({ key: 'sf-plan', tag: ['план', 'q'], rank: 4, node: <PlanBlock s={s} reload={reload} short /> });
  for (const x of [...w.shoot, ...w.go]) out.push({ key: `sf${x.id}`, tag: [x.kind === 'reel' ? 'ролик' : 'пост', 'q'], rank: 5, node: <ItemCard x={x} s={s} reload={reload} /> });
  for (const x of w.fail) out.push({ key: `sf${x.id}`, tag: ['не вышло', 'u'], rank: 2, node: <ItemCard x={x} s={s} reload={reload} /> });
  return out;
}
/** What he did by himself, for «Сделали сами». */
export function safirDone(s: SafirState | null): string[] {
  if (!s?.cfg?.hired) return [];
  const day = s.items.filter((x) => x.status === 'out' && x.at && Date.parse(x.at) > Date.now() - 86400000);
  return day.length ? [`Сафир опубликовал: ${day.map((x) => x.topic).join(', ')}`] : [];
}

// ===== the plan =====

const fmtDay = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const weekName = (w?: string | null) => (w ? `${fmtDay(w)} – ${fmtDay(new Date(Date.parse(`${w}T12:00:00Z`) + 6 * 86400000).toISOString().slice(0, 10))}` : '');

function PlanBlock({ s, reload, short = false }: { s: SafirState; reload: () => void; short?: boolean }) {
  const [busy, setBusy] = useState('');
  const [open, setOpen] = useState<number | null>(null);
  const [redo, setRedo] = useState(false);
  const [wish, setWish] = useState('');
  const [say, setSay] = useState('');
  const plan = s.items.filter((x) => x.status === 'plan').sort((a, b) => Date.parse(a.at || '') - Date.parse(b.at || ''));
  const est = plan.reduce((a, x) => a + Number(x.est || 0), 0);
  const ready = plan.filter(sfHasDraft).length;
  const week = plan[0]?.week || s.st?.plan_week;
  const ok = async () => { setBusy('ok'); try { await safirAct(null, 'plan_ok'); } catch { alert('Нет связи.'); } setBusy(''); reload(); };
  const again = async (act: 'replan' | 'clear') => {
    setBusy(act); setSay('');
    const r = await safirOp<{ r?: string }>({ act, wish: wish.trim() });
    setBusy('');
    if (r.error) setSay(errText(r)); else { setRedo(false); setWish(''); setOpen(null); setSay(act === 'clear' ? 'Убрал весь план.' : 'Новый план готов. Черновики допишу за полчаса.'); }
    reload();
  };
  if (!plan.length) return say ? <p className="tiny" role="status">{say}</p> : null;
  const n = { reel: plan.filter((x) => x.kind === 'reel').length, ig: plan.filter(sfIsIg).length };
  return (
    <div className="kt-dr sf-plan">
      <div className="kt-hd"><TeamFace id="safir" size={22} /><b>План недели{week ? ` · ${weekName(week)}` : ''}</b><span className="kt-tm">≈ {usd(est)} если снять всё</span></div>
      {s.st?.plan_say && <p className="sf-idea">{s.st.plan_say}</p>}
      <p className="tiny">{n.reel} {n.reel === 1 ? 'ролик' : 'ролика'} (Instagram Reels, YouTube Shorts, Telegram) · {n.ig} в Instagram · {plan.length - n.reel - n.ig} в Telegram. {short ? '' : `Нажми на строку, чтобы открыть пост целиком. Черновики готовы: ${ready} из ${plan.length}.`}</p>
      {short ? <div className="sf-days">{plan.map((x) => (
        <div key={x.id} className="sf-row"><span className="d">{hm(x.at)}</span><span className="t">{x.topic}</span><NetChips x={x} /></div>))}</div>
        : <div className="sfp-list">{plan.map((x) => <PostRow key={x.id} x={x} s={s} reload={reload} open={open === x.id} onToggle={() => setOpen(open === x.id ? null : x.id)} />)}</div>}
      <p className="tiny">Утвердить = бесплатно: черновики уже написаны (центы). Платишь за видео только кнопкой «Снимать» у ролика.</p>
      {say && <p className="tiny" role="status">{say}</p>}
      {redo && !short && <div className="sf-redo">
        <textarea value={wish} rows={2} maxLength={600} onChange={(e) => setWish(e.target.value)} placeholder="Что не так? Например: меньше новостей, больше про намаз и азкары, один ролик про умру" />
        <div className="kt-acts">
          <button type="button" className="p" disabled={!!busy} onClick={() => again('replan')}>{busy === 'replan' ? 'Составляю, около минуты…' : 'Убрать всё и составить заново'}</button>
          <button type="button" disabled={!!busy} onClick={() => { if (confirm('Убрать весь план недели? Новый придёт в воскресенье или по кнопке «Составить план сейчас».')) void again('clear'); }}>{busy === 'clear' ? '…' : 'Просто убрать всё'}</button>
          <button type="button" className="link-btn" disabled={!!busy} onClick={() => setRedo(false)}>Отмена</button>
        </div>
      </div>}
      <div className="kt-acts">
        <button type="button" className="p" disabled={!!busy} onClick={ok}>{busy === 'ok' ? '…' : 'Утвердить план'}</button>
        {!short && !redo && <button type="button" disabled={!!busy} onClick={() => setRedo(true)}>Не нравится план</button>}
      </div>
    </div>
  );
}

// ===== his own ideas for the plan (14.12.2026) =====

function IdeasBlock({ s, reload }: { s: SafirState; reload: () => void }) {
  const [t, setT] = useState('');
  const [every, setEvery] = useState(false);
  const [busy, setBusy] = useState(false);
  const [say, setSay] = useState('');
  const list: SfIdea[] = Array.isArray(s.cfg.ideas) ? s.cfg.ideas : [];
  const used = s.st?.ideas_used || {};
  const save = async (next: SfIdea[]) => {
    setBusy(true); setSay('');
    try { await safirCfgSet({ ideas: next.slice(0, 20) }); } catch { setSay('Нет связи, идея не сохранилась.'); setBusy(false); return false; }
    setBusy(false); reload(); return true;
  };
  const add = async () => {
    const v = t.trim();
    if (v.length < 3) return;
    if (await save([...list, { id: `i${Date.now().toString(36)}`, t: v.slice(0, 400), every, at: new Date().toISOString() }])) { setT(''); setEvery(false); setSay('Сохранил. Возьму в следующий план.'); }
  };
  const tag = (x: SfIdea) => {
    if (x.every) return <span className="sf-k sf-mine">каждую неделю</span>;
    const u = used[x.id];
    return u ? <span className="sf-k sf-used">в плане {fmtDay(u.week)} ✓</span> : <span className="sf-k sf-wait">ждёт плана</span>;
  };
  return (
    <div className="kt-dr sf-ideas">
      <div className="kt-hd"><span aria-hidden>💡</span><b>Мои идеи для плана</b><span className="kt-tm">Сафир возьмёт их в следующий план</span></div>
      <textarea value={t} rows={2} maxLength={400} onChange={(e) => setT(e.target.value)} placeholder="Например: ролик про Джуму, как подготовиться к пятнице" />
      <div className="kt-acts">
        <button type="button" className="p" disabled={busy || t.trim().length < 3} onClick={add}>{busy ? '…' : 'Добавить идею'}</button>
        <label className="sf-every"><input type="checkbox" checked={every} onChange={(e) => setEvery(e.target.checked)} /> каждую неделю</label>
      </div>
      {say && <p className="tiny" role="status">{say}</p>}
      {list.length > 0 && <ul className="sf-ilist">{list.map((x) => (
        <li key={x.id} className={!x.every && used[x.id] ? 'used' : ''}>
          <span>{x.t} {tag(x)}</span>
          <button type="button" className="link-btn" aria-label="Убрать идею" disabled={busy} onClick={() => save(list.filter((y) => y.id !== x.id))}>×</button>
        </li>))}</ul>}
    </div>
  );
}

// ===== places =====

/** A person of the team only sees where the posts go. Connecting is the owner's: api/_safir.js and supabase/safir-places.sql refuse it too. */
function PlacesSeen({ s }: { s: SafirState }) {
  const tg = s.st?.tg;
  const list: [SfPlat, string, boolean][] = [
    ['ig', s.conn.ig.ok ? `@${s.conn.ig.name}` : '', s.conn.ig.ok], ['fb', s.conn.fb?.ok ? s.conn.fb.name : '', Boolean(s.conn.fb?.ok)],
    ['th', s.conn.th?.ok ? `@${s.conn.th.name}` : '', Boolean(s.conn.th?.ok)], ['yt', s.conn.yt.ok ? s.conn.yt.name : '', s.conn.yt.ok], ['tg', tg?.ok ? tg.title || '' : '', Boolean(tg?.ok)],
  ];
  return (
    <div className="kh-src sf-seen">
      <div className="hq-sec"><span>Площадки</span><i>подключает Ильгиз</i></div>
      {list.map(([p, sub, ok]) => <div key={p} className={`sf-place${ok ? ' ok' : ''}`}><i className={`p-${p}`}>{SF_PLAT[p][1]}</i><span>{SF_PLAT[p][0]}<small>{sub || 'пока не подключено'}</small></span><b>{ok ? 'готово ✓' : ''}</b></div>)}
      <p className="tiny">Тебе ничего подключать и вводить не нужно: посты уходят отсюда сами.</p>
    </div>
  );
}

/** The browser must not put a saved email and password here: no password field, so nothing to fill in. */
const KEEP_OFF = { autoComplete: 'off', autoCorrect: 'off', autoCapitalize: 'off', spellCheck: false, 'data-1p-ignore': true, 'data-lpignore': 'true', 'data-bwignore': true, 'data-form-type': 'other' } as const;

function Places(p: { s: SafirState; reload: () => void; hire?: boolean }) {
  return useContext(SfMember) ? <PlacesSeen s={p.s} /> : <PlacesSet {...p} />;
}

function PlacesSet({ s, reload, hire = false }: { s: SafirState; reload: () => void; hire?: boolean }) {
  const [open, setOpen] = useState<SfPlat | ''>('');
  const [chat, setChat] = useState(s.cfg.tg_chat || '');
  const [id, setId] = useState('');
  const [sec, setSec] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const tg = s.st?.tg;
  const checkTg = async () => {
    const c = chat.trim().replace(/^https?:\/\/t\.me\//, '').replace(/^@?/, '@');
    if (c.length < 3) return;
    setBusy(true); setMsg('');
    await safirCfgSet({ tg_chat: c }).catch(() => {});
    const r = await safirOp<{ ok?: boolean; title?: string; err?: string }>({ act: 'tg', chat: c });
    setBusy(false);
    setMsg(r.error ? errText(r) : r.ok ? `Готово: «${r.title}», бот может публиковать.` : `Пока нет: ${r.err}`);
    reload();
  };
  const connect = async (p: 'yt' | 'ig' | 'fb' | 'th') => {
    if (id.includes('@') || (p !== 'yt' && id.trim() && !/^\d+$/.test(id.trim()))) { setMsg('В первом поле должны быть только цифры ID, а там похоже на почту. Ничего не сохранил.'); return; }
    // the keys look alike to a person: the wrong one is not saved over the right one
    if (p === 'th' && sec.trim() && !/^[0-9a-f]{32}$/i.test(sec.trim())) { setMsg(errText({ error: 'thsecret' })); return; }
    if ((p === 'ig' || p === 'fb') && sec.trim() && !/^EAA/.test(sec.trim())) { setMsg('Это не ключ Meta: он длинный и начинается с EAA. Ничего не сохранил.'); return; }
    setBusy(true); setMsg('');
    if (id.trim() || sec.trim()) await safirCfgSet({ apps: { [p]: { id: id.trim() || String(s.cfg.apps?.[p]?.id || ''), secret: sec.trim() } } }).catch(() => {});
    const r = await safirOp<{ url?: string; ok?: boolean; name?: string; m?: string }>({ act: 'auth', p });
    setBusy(false);
    if (r.url) window.location.href = r.url;
    else if (r.ok) { setMsg(p === 'fb' ? `Facebook подключён ✓ ${r.name || ''}` : `Instagram подключён ✓ @${r.name || ''}`); setId(''); setSec(''); reload(); }
    else setMsg(r.m ? `${errText(r)} (${r.m})` : errText(r));
  };
  const app = (p: 'yt' | 'ig' | 'fb' | 'th') => s.cfg.apps?.[p];
  const row = (p: SfPlat, sub: string, ok: boolean) => (
    <button type="button" className={`sf-place${ok ? ' ok' : ''}`} onClick={() => { setOpen(open === p ? '' : p); setMsg(''); setId(''); setSec(''); }}>
      <i className={`p-${p}`}>{SF_PLAT[p][1]}</i><span>{SF_PLAT[p][0]}<small>{sub}</small></span><b>{ok ? 'готово ✓' : 'Подключить ›'}</b>
    </button>
  );
  return (
    <div className="kh-src">
      <div className="hq-sec"><span>Площадки</span><i>всё на hello@living-muslim.app</i></div>
      {row('ig', s.conn.ig.ok ? `@${s.conn.ig.name} · Reels` : 'Reels', s.conn.ig.ok)}
      {open === 'ig' && (
        <div className="sf-how">
          <ol>
            <li>Профиль Instagram (профессиональный) добавлен в бизнес-портфолио: <a href="https://business.facebook.com/latest/settings/instagram_account" target="_blank" rel="noopener">Meta Business → Профили Instagram</a>.</li>
            <li>Там же «Системные пользователи» → системный пользователь-админ → «Назначить объекты»: профиль Instagram и приложение.</li>
            <li>«Сгенерировать маркер» → приложение, срок «Никогда», разрешения <code>instagram_basic</code>, <code>instagram_content_publish</code>, для просмотров <code>instagram_manage_insights</code>.</li>
            <li>Впиши сюда ID профиля Instagram (цифры) и вставь маркер, нажми «Подключить». Маркер не истекает.</li>
          </ol>
          <input value={id} onChange={(e) => setId(e.target.value)} placeholder={app('ig')?.id ? `ID: ${app('ig')?.id}` : 'ID профиля Instagram (цифры)'} inputMode="numeric" {...KEEP_OFF} />
          <input value={sec} onChange={(e) => setSec(e.target.value)} placeholder={app('ig')?.secret ? 'маркер сохранён' : 'Маркер доступа (EAA…)'} className="sf-key" {...KEEP_OFF} />
          <div className="kt-acts"><button type="button" className="p" disabled={busy} onClick={() => connect('ig')}>Подключить Instagram</button>{s.conn.ig.ok && <button type="button" onClick={() => safirCfgSet({ disc: 'ig' }).then(reload)}>Отключить</button>}</div>
        </div>
      )}
      {row('fb', s.conn.fb?.ok ? `${s.conn.fb.name} · посты, карусели, Reels` : 'страница Living Muslim', Boolean(s.conn.fb?.ok))}
      {open === 'fb' && (
        <div className="sf-how">
          <ol>
            <li>Из Facebook-аккаунта на hello@ создай страницу «Living Muslim» (категория «Приложение»): <a href="https://www.facebook.com/pages/create" target="_blank" rel="noopener">facebook.com/pages/create</a>.</li>
            <li>Добавь страницу в бизнес-портфолио Living Muslim: <a href="https://business.facebook.com/latest/settings/pages" target="_blank" rel="noopener">Meta Business → Страницы</a>.</li>
            <li>«Системные пользователи» → Safir → «Назначить объекты» → страница, полный доступ: <a href="https://business.facebook.com/latest/settings/system_users" target="_blank" rel="noopener">Системные пользователи</a>.</li>
            <li>«Сгенерировать маркер» (срок «Никогда»): к прежним правам Instagram добавь <code>pages_show_list</code>, <code>pages_read_engagement</code>, <code>pages_manage_posts</code>, для просмотров и сторис <code>read_insights</code> и <code>business_management</code>, для комментариев <code>instagram_manage_comments</code>, <code>ads_read</code>, <code>pages_read_user_content</code> и <code>pages_manage_engagement</code>. Вставь сюда и нажми «Подключить». Этот же маркер подойдёт и для Instagram.</li>
          </ol>
          <input value={id} onChange={(e) => setId(e.target.value)} placeholder={app('fb')?.id ? `ID страницы: ${app('fb')?.id}` : 'ID страницы (можно пусто: найду сам)'} inputMode="numeric" {...KEEP_OFF} />
          <input value={sec} onChange={(e) => setSec(e.target.value)} placeholder={app('fb')?.secret ? 'маркер сохранён' : 'Маркер доступа (EAA…)'} className="sf-key" {...KEEP_OFF} />
          <div className="kt-acts"><button type="button" className="p" disabled={busy} onClick={() => connect('fb')}>Подключить Facebook</button>{s.conn.fb?.ok && <button type="button" onClick={() => safirCfgSet({ disc: 'fb' }).then(reload)}>Отключить</button>}</div>
        </div>
      )}
      {row('th', s.conn.th?.ok ? `@${s.conn.th.name} · посты, карусели, ролики` : 'профиль @livingmuslimapp', Boolean(s.conn.th?.ok))}
      {open === 'th' && (
        <div className="sf-how">
          <ol>
            <li>Войди в Threads через Instagram @livingmuslimapp: <a href="https://www.threads.com/login" target="_blank" rel="noopener">threads.com/login</a>. Профиль должен быть открытым, иначе доступ не продлится.</li>
            <li>Прими приглашение: <a href="https://www.threads.com/settings/account" target="_blank" rel="noopener">настройки Threads</a> → «Разрешения сайта» → «Приглашения» → Living Muslim Safir.</li>
            <li>Открой <a href="https://developers.facebook.com/apps/1028657862999947/use_cases/customize/settings/?use_case_enum=THREADS_API&business_id=1496187929335398" target="_blank" rel="noopener">Meta → Доступ к Threads API → Настройки</a>, скопируй сюда «ID приложения Threads» и «Секрет приложения Threads» (не общий ID приложения).</li>
            <li>Нажми «Подключить Threads» и разреши доступ. Адрес возврата в Meta: <code>https://living-muslim.app/safir/th</code>.</li>
          </ol>
          <input value={id} onChange={(e) => setId(e.target.value)} placeholder={app('th')?.id ? `ID: ${app('th')?.id}` : 'ID приложения Threads (цифры)'} inputMode="numeric" {...KEEP_OFF} />
          <input value={sec} onChange={(e) => setSec(e.target.value)} placeholder={app('th')?.secret ? 'секрет сохранён' : 'Секрет приложения Threads'} className="sf-key" {...KEEP_OFF} />
          {s.conn.th?.ok && s.conn.th.exp && <p className="tiny">Доступ до {new Date(s.conn.th.exp).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' })}, Сафир продлевает его сам.</p>}
          <div className="kt-acts"><button type="button" className="p" disabled={busy} onClick={() => connect('th')}>Подключить Threads</button>{s.conn.th?.ok && <button type="button" onClick={() => safirCfgSet({ disc: 'th' }).then(reload)}>Отключить</button>}</div>
        </div>
      )}
      {row('yt', s.conn.yt.ok ? `${s.conn.yt.name} · Shorts` : 'вертикальные до 60 с', s.conn.yt.ok)}
      {open === 'yt' && (
        <div className="sf-how">
          <ol>
            <li>Войди в Google как hello@living-muslim.app и создай канал на <a href="https://www.youtube.com/create_channel" target="_blank" rel="noopener">youtube.com/create_channel</a> (название Living Muslim).</li>
            <li>В <a href="https://console.cloud.google.com/apis/library/youtube.googleapis.com" target="_blank" rel="noopener">Google Cloud</a> включи «YouTube Data API v3», затем <a href="https://console.cloud.google.com/apis/credentials" target="_blank" rel="noopener">Credentials</a> → «OAuth client ID» → Web application.</li>
            <li>Адрес возврата (Authorized redirect URI): <code>https://living-muslim.app/safir/yt</code>. На экране согласия добавь hello@ в тестовые пользователи.</li>
            <li>Скопируй Client ID и Client secret сюда и нажми «Подключить».</li>
          </ol>
          <input value={id} onChange={(e) => setId(e.target.value)} placeholder={app('yt')?.id ? `ID: ${String(app('yt')?.id).slice(0, 18)}…` : 'Client ID'} {...KEEP_OFF} />
          <input value={sec} onChange={(e) => setSec(e.target.value)} placeholder={app('yt')?.secret ? 'секрет сохранён' : 'Client secret'} className="sf-key" {...KEEP_OFF} />
          <p className="tiny">Пока Google не проверил приложение, YouTube может делать загруженные ролики закрытыми. Тогда открой их вручную в YouTube Studio или пройди проверку.</p>
          <div className="kt-acts"><button type="button" className="p" disabled={busy} onClick={() => connect('yt')}>Подключить YouTube</button>{s.conn.yt.ok && <button type="button" onClick={() => safirCfgSet({ disc: 'yt' }).then(reload)}>Отключить</button>}</div>
        </div>
      )}
      {row('tg', tg?.ok ? `${tg.title} · бот @${tg.bot} админ` : 'наш бот станет админом канала', !!tg?.ok)}
      {open === 'tg' && (
        <div className="sf-how">
          <ol>
            <li>В Telegram создай публичный канал Living Muslim и придумай адрес, например @livingmuslim.</li>
            <li>Канал → Администраторы → Добавить → найди нашего бота Living Muslim → оставь право «Публикация сообщений».</li>
            <li>Впиши адрес канала и нажми «Проверить».</li>
          </ol>
          <form className="bs-add" onSubmit={(e) => { e.preventDefault(); void checkTg(); }}>
            <input value={chat} onChange={(e) => setChat(e.target.value)} placeholder="@канал" maxLength={80} />
            <button type="submit" className="ghost-btn" disabled={busy || !chat.trim()}>{busy ? '…' : 'Проверить'}</button>
          </form>
        </div>
      )}
      {msg && <p className="tiny" role="status">{msg}</p>}
      {hire && <p className="tiny">Можно подключить позже: без площадки Сафир всё равно готовит план, сценарии и ролики.</p>}
    </div>
  );
}

// ===== the room =====

/** «Звуки»: the sounds of the reels, with the source and the licence. */
function Sounds() {
  const pv = useSoundPreview();
  return (
    <div className="sf-lib">
      {SF_SOUNDS.map((z) => (
        <div key={z.id} className="sf-lib-r">
          <button type="button" className="pl" aria-label={`Послушать: ${z.name}`} onClick={() => pv.play(z.id, z.kind === 'adhan' ? 0.6 : 0.5)}>{pv.on === z.id ? '■' : '▶'}</button>
          <span>{z.icon} {z.name}<small>{z.kind === 'adhan' ? 'азан · только по твоей кнопке · ' : z.kind === 'fx' ? `короткий · ${SF_SOUND_GROUP[z.group || ''] || ''} · ` : `фон · ${SF_SOUND_GROUP[z.group || 'nature'] || ''} · `}{z.by}</small></span>
          <em>CC0</em>
          <a href={z.page} target="_blank" rel="noreferrer">источник</a>
        </div>))}
    </div>
  );
}

/** Room → «Бренд» (14.12.2026): the logo in a corner of every reel, the end card of 2 s and the real screens of the app. */
function Brand({ s, reload }: { s: SafirState; reload: () => void }) {
  const b = brandOf(s.cfg);
  const [t, setT] = useState(b.end_t);
  const [say, setSay] = useState('');
  const save = async (p: Partial<typeof b>) => {
    setSay('');
    try { await safirCfgSet({ brand: { ...b, ...p } }); } catch { alert('Не сохранилось.'); return; }
    // the reels not yet out are mixed again with the new brand (free, one a minute)
    const r = await safirOp<{ n?: number }>({ act: 'brand_remix' });
    setSay(r.error ? '' : r.n ? `Сохранил. ${r.n} готовых роликов пересоберу с новым брендом, по одному в минуту.` : 'Сохранил. Будет у новых роликов.');
    reload();
  };
  return (
    <>
      <div className="hq-sec"><span>Бренд в роликах</span></div>
      <div className="hq-rule"><b>Логотип в углу</b><div className="hq-tri">{([['tr', 'справа сверху'], ['tl', 'слева сверху'], ['off', 'нет']] as const).map(([k, n]) => <button key={k} type="button" aria-pressed={b.logo === k} onClick={() => void save({ logo: k })}>{n}</button>)}</div>
        <small>Настоящий логотип Living Muslim накладывается после съёмки, ИИ его не рисует.</small></div>
      <div className="hq-rule"><b>Концовка 2 секунды</b><div className="hq-tri"><button type="button" aria-pressed={b.end} onClick={() => void save({ end: true })}>Логотип + сайт</button><button type="button" aria-pressed={!b.end} onClick={() => void save({ end: false })}>Без концовки</button></div>
        {b.end && <div className="sf-brand-end"><div className="sf-brand-card"><i /><b>Living Muslim</b><small>living-muslim.app</small>{t && <em>{t}</em>}</div>
          <label>Плашка внизу <input value={t} maxLength={30} placeholder="Бесплатно" onChange={(e) => setT(e.target.value)} onBlur={() => { if (t !== b.end_t) void save({ end_t: t }); }} /></label></div>}
        <small>Зелёный экран с логотипом, адресом сайта и плашкой в конце каждого ролика.</small></div>
      <div className="hq-rule"><b>Настоящие экраны приложения</b><small>Сцена «показываем раздел» = наш скриншот в рамке телефона с плавным приближением. Без ИИ и бесплатно. Сценарист и Сафир ставят их сами, у сцены можно выбрать вручную.</small>
        <div className="sf-brand-scr">{sfShots(s).slice(0, 12).map((z) => <figure key={z.id}><img src={z.u} alt="" loading="lazy" /><figcaption>{z.n}</figcaption></figure>)}</div><small>Все экраны и загрузка своих — во вкладке «📱 Экраны».</small></div>
      {say && <p className="tiny" role="status">{say}</p>}
    </>
  );
}

function Room({ s, reload }: { s: SafirState; reload: () => void }) {
  const c = s.cfg;
  const set = async (p: Omit<SfCfg, 'apps'>) => { try { await safirCfgSet(p); reload(); } catch { alert('Не сохранилось.'); } };
  const budget = Number(c.budget) || 40;
  const [v, setV] = useState('');
  const voice = c.voice ?? [];
  const top = Object.entries(s.by || {}).sort((a, b) => b[1] - a[1]).slice(0, 5);
  const byId = new Map(s.items.map((x) => [`s${x.id}`, x.topic]));
  return (
    <div className="bs-res">
      <div className="sf-money"><span>Потрачено в этом месяце</span><b>{usd(s.month.usd)} из ${budget}</b><i style={{ width: `${Math.min(100, (s.month.usd / budget) * 100)}%` }} /><small>видео {usd(s.month.video)} · картинки и тексты в остальном. Тексты пишет Claude, они видны у Хазина.</small></div>
      <div className="kh-kv"><div><b>{nf(s.month.reels)}</b>роликов</div><div><b>{nf(s.month.tg)}</b>постов TG</div><div><b>{nf(s.clicks)}</b>переходов</div></div>
      <div className="kh-kv"><div><b>{nf(s.app)}</b>открыли приложение</div><div><b>{nf(s.month.out)}</b>вышло всего</div><div><b>{usd(s.month.out ? s.month.usd / s.month.out : 0)}</b>за выход</div></div>
      {top.length > 0 && <><div className="hq-sec"><span>Что привело людей (30 дней)</span></div>{top.map(([k, n]) => <div key={k} className="kh-off"><span>{byId.get(k) ?? k}</span><b>{n}</b></div>)}</>}
      <Places s={s} reload={reload} />
      <div className="hq-sec"><span>Ритм и деньги</span></div>
      <div className="hq-rule"><b>Лимит в месяц на картинки и видео</b><div className="hq-tri">{[15, 40, 120].map((n) => <button key={n} type="button" aria-pressed={budget === n} onClick={() => set({ budget: n })}>${n}</button>)}</div><small>У лимита Сафир останавливается и спрашивает. $15 эконом, $40 советую, $120 ролик каждый день.</small></div>
      <div className="hq-rule"><b>Роликов в неделю</b><div className="hq-tri">{[1, 2, 3, 5].map((n) => <button key={n} type="button" aria-pressed={(c.reels ?? 2) === n} onClick={() => set({ reels: n })}>{n}</button>)}</div></div>
      <div className="hq-rule"><b>Постов в Instagram в неделю</b><div className="hq-tri">{[0, 2, 3, 5].map((n) => <button key={n} type="button" aria-pressed={(c.igs ?? 2) === n} onClick={() => set({ igs: n })}>{n}</button>)}</div><small>Карусели из 2–5 картинок с подписью. Ролики и так идут в Instagram Reels.</small></div>
      {s.conn.fb?.ok && <div className="hq-rule"><b>Facebook в плане</b><div className="hq-tri"><button type="button" aria-pressed={c.fb_auto !== false} onClick={() => set({ fb_auto: true })}>Каждый пост</button><button type="button" aria-pressed={c.fb_auto === false} onClick={() => set({ fb_auto: false })}>Только когда включу</button></div><small>Сафир сразу пишет и свой текст для Facebook (≈ $0.005 за пост). В каждом посте Facebook можно выключить.</small></div>}
      {s.conn.th?.ok && <div className="hq-rule"><b>Threads в плане</b><div className="hq-tri"><button type="button" aria-pressed={c.th_auto !== false} onClick={() => set({ th_auto: true })}>Каждый пост</button><button type="button" aria-pressed={c.th_auto === false} onClick={() => set({ th_auto: false })}>Только когда включу</button></div><small>Сафир сразу пишет для Threads свой короткий текст до 500 знаков.</small></div>}
      <div className="hq-rule"><b>Постов в Telegram в неделю</b><div className="hq-tri">{[3, 7, 14].map((n) => <button key={n} type="button" aria-pressed={(c.tgs ?? 7) === n} onClick={() => set({ tgs: n })}>{n}</button>)}</div></div>
      <div className="hq-rule"><b>Модель видео по умолчанию</b><div className="sf-models">{Object.entries(SF_VIDEO).map(([k, m]) => <button key={k} type="button" aria-pressed={(c.model || SF_DEF_VIDEO) === k} onClick={() => set({ model: k, dur: sfFitDur(k, c.dur || 8) })}><span>{m.n}<small>{m.note}</small></span><b>{usd(sfEst(k, c.dur || 8))}</b></button>)}</div></div>
      <Brand s={s} reload={reload} />
      <div className="hq-sec"><span>Звук и титры роликов</span></div>
      <div className="hq-rule"><b>Титры по умолчанию</b><div className="hq-tri"><button type="button" aria-pressed={c.subs_on !== false} onClick={() => set({ subs_on: true })}>Включены</button><button type="button" aria-pressed={c.subs_on === false} onClick={() => set({ subs_on: false })}>Выключены</button></div>
        {c.subs_on !== false && <><div className="hq-tri">{(Object.keys(SF_SUB_STYLES) as SfSubStyle[]).map((k) => <button key={k} type="button" aria-pressed={(c.subs_style || 'box') === k} onClick={() => set({ subs_style: k })}>{SF_SUB_STYLES[k]}</button>)}</div>
        <div className="hq-tri">{(Object.keys(SF_FONTS) as SfFont[]).map((f) => <button key={f} type="button" aria-pressed={(c.subs_font || 'manrope') === f} style={{ fontFamily: SF_FONTS[f][1], fontStyle: f === 'lora' ? 'italic' : 'normal' }} onClick={() => set({ subs_font: f })}>{SF_FONTS[f][0]}</button>)}</div></>}
        <small>Язык титров = язык ролика. В каждом ролике можно поменять стиль, шрифт и строки.</small></div>
      <div className="hq-rule"><b>Звуки</b><small>Тихий звук природы под ролик (≈ 25 % громкости) Сафир выбирает сам по сцене. Азан ставишь только ты: для мечети и времени намаза. Музыки нет. Все записи свободные (CC0), источник по ссылке.</small><Sounds /></div>
      <div className="hq-rule"><b>Аят дня в Telegram</b><div className="hq-tri"><button type="button" aria-pressed={!c.tg_auto} onClick={() => set({ tg_auto: false })}>Спрашивать меня</button><button type="button" aria-pressed={Boolean(c.tg_auto)} onClick={() => set({ tg_auto: true })}>Аят сам</button></div><small>«Аят сам»: пост с аятом выходит в своё время без тебя. Текст аята и перевод берутся из Корана в приложении, ИИ их не пишет. Хадисы и всё остальное только после «Опубликовать».</small></div>
      <div className="hq-rule"><b>Сценарист в день</b><div className="hq-tri">{[10, 20, 40].map((n) => <button key={n} type="button" aria-pressed={(Number(c.wr_limit) || 20) === n} onClick={() => set({ wr_limit: n })}>{n} {n === 20 ? '★' : ''}</button>)}</div><p className="tiny">Каждая просьба к Сценаристу (5 идей, сценарий, правка) стоит 2–6 центов на Opus.</p></div>
      <div className="hq-rule"><b>Новость Хабара</b><div className="hq-tri"><button type="button" aria-pressed={c.news_auto !== false} onClick={() => set({ news_auto: true })}>Сам кладёт пост в план</button><button type="button" aria-pressed={c.news_auto === false} onClick={() => set({ news_auto: false })}>Только задача мне</button></div>
        {c.news_auto !== false && <div className="hq-tri"><button type="button" aria-pressed={(c.news_slot || 'morning') === 'morning'} onClick={() => set({ news_slot: 'morning' })}>Утром следующего дня 08:30</button><button type="button" aria-pressed={c.news_slot === 'next'} onClick={() => set({ news_slot: 'next' })}>В ближайший свободный час</button></div>}
        <small>Когда Хабар публикует важную новость про Рамадан или умру, Сафир сам пишет пост о ней в Telegram{[s.conn.fb?.ok ? 'Facebook' : '', s.conn.th?.ok ? 'Threads' : ''].filter(Boolean).map((z) => ` + ${z}`).join('')} со ссылкой на новость и ставит в план; выходит только после твоего «Опубликовать». Не больше одного такого поста в день. Работает, пока включена связь «Хабар → Сафир» в «Команда» → «Связи».</small></div>
      <div className="hq-rule"><b>План недели</b><div className="hq-tri">{[[0, 'вс 18:00'], [6, 'сб 18:00'], [5, 'пт 15:00']].map(([d, t]) => <button key={d} type="button" aria-pressed={(c.plan_dow ?? 0) === d} onClick={() => set({ plan_dow: d as number, plan_hh: d === 5 ? 15 : 18 })}>{t}</button>)}</div></div>
      <div className="hq-rule"><b>Сафир работает</b><div className="hq-tri"><button type="button" aria-pressed={!c.off} onClick={() => set({ off: false })}>Да</button><button type="button" aria-pressed={Boolean(c.off)} onClick={() => set({ off: true })}>Пауза</button></div><small>На паузе не пишет и не планирует; то, что ты уже отправил кнопкой «Опубликовать», всё равно выйдет.</small></div>
      <div className="hq-sec"><span>Как выглядит пост в Telegram</span></div>
      <div className="bs-rule">Жирный заголовок · пустая строка между абзацами · аят: арабский отдельной строкой, перевод цитатой с сурой · 2–4 коротких абзаца по 1–3 предложения · «Что сделать сегодня» выделено · ссылка словами «👉 Открыть …», без голого адреса · 1–2 эмодзи на пост · длинный пост: картинка крупно над текстом одним сообщением</div>
      <div className="hq-sec"><span>Правила кадра</span></div>
      <div className="bs-rule">Лица крупно, детей и женщин крупным планом ИИ не рисует; люди со спины, руки, природа, мечети · пророков и сахабов никогда · без музыки · арабский текст только из нашей базы, ИИ его не пишет</div>
      <div className="hq-sec"><span>Твои правила</span><i>{voice.length}</i></div>
      {voice.map((x) => <div key={x} className="kh-off"><span>{x}</span><button type="button" className="link-btn" onClick={() => set({ voice: voice.filter((y) => y !== x) })}>Убрать</button></div>)}
      <form className="bs-add" onSubmit={(e) => { e.preventDefault(); const t = v.trim(); if (t && !voice.includes(t)) void set({ voice: [...voice, t].slice(-20) }); setV(''); }}>
        <input value={v} onChange={(e) => setV(e.target.value)} placeholder="Например: в пятницу всегда про сурату Кахф" maxLength={160} />
        <button type="submit" className="ghost-btn" disabled={!v.trim()}>Добавить</button>
      </form>
    </div>
  );
}

function Hire({ s, onDone }: { s: SafirState; onDone: () => void }) {
  const [budget, setBudget] = useState(40);
  const [busy, setBusy] = useState(false);
  return (
    <div className="amn-connect">
      <div className="amn-hire sf-hire">
        <TeamFace id="safir" size={64} />
        <h3>Сафир · соцсети</h3>
        <p>«Посланник». Ролики и посты для Instagram, YouTube Shorts и Telegram. Ничего не выходит без твоего «Опубликовать».</p>
      </div>
      <Places s={s} reload={onDone} hire />
      <div className="hq-rule"><b>Деньги на картинки и видео в месяц (AI Gateway)</b><div className="hq-tri">{[15, 40, 120].map((n) => <button key={n} type="button" aria-pressed={budget === n} onClick={() => setBudget(n)}>${n}</button>)}</div><small>У лимита Сафир остановится и спросит.</small></div>
      <div className="amn-can"><b>✓ Умеет</b>план недели, сценарии, раскадровка, подписи RU/EN, хэштеги · берёт материал у Хабара, блога и сервисов · видео через AI Gateway по твоей кнопке<br /><b className="no">✕ Не делает</b>не публикует без тебя · не отвечает людям (это Башир) · не рисует лица крупно и пророков</div>
      <button type="button" className="pri-btn big-btn sf-btn" disabled={busy} onClick={async () => {
        setBusy(true);
        try { await safirCfgSet({ hired: true, budget, plats: ['ig', 'yt', 'tg'] }); const r = await safirOp({ act: 'plan' }); if (r.error && r.error !== 'nosecret') alert(errText(r)); onDone(); } catch (e) { alert(String((e as Error).message) === 'nosql' ? 'Сначала нужно запустить safir.sql в Supabase.' : 'Не получилось. Проверь интернет.'); }
        setBusy(false);
      }}>{busy ? 'Сафир составляет план…' : 'Нанять Сафира'}</button>
      <p className="tiny">После найма сразу предложит план на следующую неделю. Потом каждое воскресенье в 18:00.</p>
    </div>
  );
}

const CB: Record<string, string> = {
  'yt-ok': 'YouTube подключён ✓', 'ig-ok': 'Instagram подключён ✓', 'fb-ok': 'Facebook подключён ✓', 'th-ok': 'Threads подключён ✓', 'yt-nochannel': 'Вход есть, но у аккаунта нет канала YouTube. Создай канал и подключи ещё раз.',
  'yt-norefresh': 'Google не дал постоянный доступ. Отключи приложение в myaccount.google.com/permissions и подключи ещё раз.',
};
const cbText = (r: string) => CB[r] ?? (r.endsWith('-denied') ? 'Ты отменил разрешение.' : r.endsWith('-state') ? 'Ссылка устарела, нажми «Подключить» ещё раз.' : `Не получилось подключить (${r}).`);


// «Пропущенные площадки» (14.12.2026): a reel went out without YouTube (or Instagram/Facebook after a block).
function MissStrip({ s, reload }: { s: SafirState; reload: () => void }) {
  const list = sfMissed(s);
  const [busy, setBusy] = useState('');
  if (!list.length) return null;
  const act = async (id: number, p: string, what: 'off' | 'now') => { setBusy(`${id}${p}`); await safirMiss(id, p, what).catch(() => null); setBusy(''); reload(); };
  return <div className="sfp-miss">
    {list.map(({ x, p, due }) => <div key={`${x.id}${p}`} className="sfp-miss-row">
      <span>↻ «{x.topic}» вышел без <b>{SF_NET_NAME[p]}</b>. {due && due !== 'ask' ? `Догружу сам ${when(due)}.` : 'Догрузить?'}</span>
      <span className="sfp-miss-b">
        <button type="button" disabled={!!busy} onClick={() => act(x.id, p, 'now')}>Сейчас</button>
        <button type="button" className="ghost" disabled={!!busy} onClick={() => act(x.id, p, 'off')}>Не надо</button>
      </span>
    </div>)}
  </div>;
}

// ===== «+ пост» on a day: the window with the tools of Сафир (17.12.2026) → SafirNewPost.tsx =====

// ===== «Публикации»: the week, one line per post (mockup screen 1) =====

const DAY = 86400000;
const mondayOf = (t: number) => { const d = new Date(new Date(t).toLocaleString('en-US', { timeZone: 'Europe/Amsterdam' })); const k = (d.getDay() + 6) % 7; d.setHours(12, 0, 0, 0); return d.getTime() - k * DAY; };
const dkey = (t: number | string) => new Date(t).toLocaleDateString('en-CA', { timeZone: 'Europe/Amsterdam' });
type Flt = 'all' | 'me' | 'sched' | 'out';
function Week({ s, reload, busy, run }: { s: SafirState; reload: () => void; busy: boolean; run: () => void }) {
  const items = s.items.filter((x) => x.status !== 'skip' && x.status !== 'plan' && x.at);
  const w = sfWaiting(s);
  const mine = new Set([...w.shoot, ...w.go, ...w.fail].map((x) => x.id));
  const [pick, setFlt] = useState<Flt | null>(null);
  const flt: Flt = pick ?? (mine.size ? 'me' : 'all'); // until the owner picks: «Ждут меня» when something waits
  const [mon, setMon] = useState(() => mondayOf(Date.now()));
  const [day, setDay] = useState('');
  const [open, setOpen] = useState<number | null>(null);
  const [going, setGoing] = useState(false);
  const ext = useExt(s); // videos scheduled in YouTube and TikTok themselves, only to look at
  const [openX, setOpenX] = useState('');
  const [drag, setDrag] = useState<number | null>(null);
  const [over, setOver] = useState('');
  // «+ Новый пост» of «Мой день» (components/Desk.tsx): the window of a new post for today, at once
  const [adding, setAdding] = useState(() => { try { const n = sessionStorage.getItem('lm.sfNew'); if (n) { setTimeout(() => sessionStorage.removeItem('lm.sfNew'), 0); return dkey(Date.now()); } } catch { /* */ } return ''; });
  /** A card dropped on another day: the same time on that day (own times of the networks move with it). */
  const moveTo = async (id: number, ymd: string) => {
    const x = items.find((z) => z.id === id);
    if (!x?.at || dkey(x.at) === ymd) return;
    const at = fromLocal(`${ymd}T${toLocal(x.at).slice(11, 16)}`);
    const dt = Date.parse(at) - Date.parse(x.at);
    if (Date.parse(at) < Date.now() + 60e3 && x.status !== 'plan') { alert('Этот день уже прошёл.'); return; }
    const times = Object.fromEntries(Object.entries(x.script?.times || {}).map(([p, t]) => [p, new Date(Date.parse(t as string) + dt).toISOString()]));
    const r = await safirEdit(x.id, { at, times }).catch(() => null);
    if (!r) alert('Не получилось перенести. Обнови страницу.');
    reload();
  };
  const [mode, setModeS] = useState<'list' | 'cal'>(() => { if (adding) return 'cal'; try { return localStorage.getItem('lm.safirView') === 'cal' ? 'cal' : 'list'; } catch { return 'list'; } });
  const setMode = (m: 'list' | 'cal') => { setModeS(m); setDay(''); setOpen(null); try { localStorage.setItem('lm.safirView', m); } catch { /* private mode */ } };
  const days = Array.from({ length: 7 }, (_, k) => mon + k * DAY);
  const inWeek = (x: SfItem) => { const t = Date.parse(x.at || ''); return t >= mon - DAY / 2 && t < mon + 7 * DAY - DAY / 2; };
  const pass = (x: SfItem) => (flt === 'me' ? mine.has(x.id) : flt === 'sched' ? ['sched', 'todo', 'script', 'shoot', 'ready'].includes(x.status) && !mine.has(x.id) : flt === 'out' ? x.status === 'out' : true);
  // «Ждут меня» shows every week (nothing waiting gets lost behind the arrows)
  const list = items.filter((x) => x.id === open || (pass(x) && (flt === 'me' || inWeek(x)) && (!day || dkey(x.at!) === day))).sort((a, b) => (flt === 'out' ? -1 : 1) * (Date.parse(a.at!) - Date.parse(b.at!)));
  const n = (f: Flt) => items.filter((x) => (f === 'all' ? inWeek(x) : (f === 'me' ? true : inWeek(x)) && (f === 'me' ? mine.has(x.id) : f === 'sched' ? ['sched', 'todo', 'script', 'shoot', 'ready'].includes(x.status) && !mine.has(x.id) : x.status === 'out'))).length;
  // the videos of YouTube and TikTok are counted only where they are shown (the calendar)
  const extOf = (f: Flt) => (mode !== 'cal' || !ext.on || f === 'me' ? [] : ext.list.filter((x) => { const k = dkey(x.at); return k >= dkey(mon) && k <= dkey(mon + 6 * DAY) && (f === 'all' || (Date.parse(x.at) < Date.now()) === (f === 'out')); }));
  const nx = (f: Flt) => extOf(f).length;
  const clean = w.go.filter(sfClean);
  // what waits for him in another week («Ждут меня» in the calendar showed «nothing» while 2 reels waited next week)
  const firstMine = items.filter((x) => mine.has(x.id) && x.at).sort((a, b) => Date.parse(a.at!) - Date.parse(b.at!))[0];
  const goAll = async () => {
    setGoing(true);
    for (const x of clean) await safirAct(x.id, 'go').catch(() => {});
    setGoing(false); reload();
  };
  const today = dkey(Date.now());
  const seg = <div className="sfp-seg" role="tablist">{([['list', 'Список'], ['cal', 'Неделя']] as const).map(([k, t]) => <button key={k} type="button" role="tab" aria-selected={mode === k} onClick={() => setMode(k)}>{t}</button>)}</div>;
  const flts = <div className="sfp-flt">
      {([['all', 'Все'], ['me', 'Ждут меня'], ['sched', 'Выйдут'], ['out', 'Вышло']] as [Flt, string][]).map(([k, t]) => <button key={k} type="button" aria-pressed={flt === k} onClick={() => setFlt(k)}>{t}<em className={k === 'me' && n('me') ? 'hot' : ''}>{n(k) + nx(k)}</em></button>)}
    </div>;
  // sticky at the bottom, but not over an open post (it covered its text and buttons)
  const bulk = clean.length > 0 && <div className={`sfp-bulk${open !== null ? ' flat' : ''}`}><span>{clean.length} {clean.length === 1 ? 'пост готов' : 'поста готовы'} и {clean.length === 1 ? 'проверен' : 'проверены'} во всех сетях</span><button type="button" disabled={going} onClick={goAll}>{going ? '…' : 'Выпустить по расписанию'}</button></div>;
  if (mode === 'cal') {
    const cls = (x: SfItem) => (x.status === 'out' ? 'out' : mine.has(x.id) || x.status === 'fail' ? 'me' : 'sc');
    const tag = (x: SfItem) => (x.status === 'out' ? 'вышло ✓' : x.status === 'fail' ? 'ошибка' : x.kind === 'reel' && x.status === 'script' ? `снимать · ${usd(x.est)}` : mine.has(x.id) ? 'ждёт тебя' : x.status === 'sched' ? 'выйдет' : 'готовится');
    const cal = items.filter((x) => pass(x) && inWeek(x));
    const sel = items.find((x) => x.id === open);
    const weekX = extOf(flt);
    const selX = weekX.find((x) => x.id === openX);
    const range = `${new Date(mon).toLocaleDateString('ru-RU', { day: 'numeric', timeZone: 'UTC' })} – ${new Date(mon + 6 * DAY).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', timeZone: 'UTC' })}`;
    return <>
      <MissStrip s={s} reload={reload} />
      <div className="sfp-calbar">{seg}<div className="sfp-wk"><button type="button" aria-label="Прошлая неделя" onClick={() => setMon(mon - 7 * DAY)}>‹</button><b>{range}</b><button type="button" aria-label="Следующая неделя" onClick={() => setMon(mon + 7 * DAY)}>›</button></div></div>
      <div className="sfx-bar">{flts}{ext.list.length > 0 && <ExtSwitch on={ext.on} set={ext.setOn} />}</div>
      <div className="sfp-cal">{days.map((t) => { const k = dkey(t); const its = cal.filter((x) => dkey(x.at!) === k).sort((a, b) => Date.parse(a.at!) - Date.parse(b.at!)); return (
        <div key={k} className={`col${k === today ? ' today' : ''}${k < today ? ' past' : ''}${over === k ? ' drop' : ''}`}
          onDragOver={(e) => { if (drag !== null && k >= today) { e.preventDefault(); setOver(k); } }} onDragLeave={() => setOver('')}
          onDrop={(e) => { e.preventDefault(); setOver(''); if (drag !== null) void moveTo(drag, k); setDrag(null); }}>
          <div className="h">{new Date(t).toLocaleDateString('ru-RU', { weekday: 'short', timeZone: 'UTC' })}<b>{new Date(t).getUTCDate()}</b></div>
          {its.map((x) => <button key={x.id} type="button" className={`sfp-cc ${cls(x)}${open === x.id ? ' on' : ''}`} aria-pressed={open === x.id} data-t={hm(x.at)}
            draggable={!['out', 'shoot'].includes(x.status)} onDragStart={(e) => { e.dataTransfer.setData('text/plain', String(x.id)); e.dataTransfer.effectAllowed = 'move'; setDrag(x.id); }} onDragEnd={() => { setDrag(null); setOver(''); }} onClick={() => { setOpen(open === x.id ? null : x.id); setOpenX(''); setTimeout(() => document.querySelector('.sfp-calsel')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 60); }}>
            <span className="k">{tag(x)}</span><b>{x.topic}</b><small>{hm(x.at)} · {kindLabel(x).replace('▶ ', '').toLowerCase()}{x.kind === 'reel' ? ` ${x.dur} с` : ''}<br /><span className={`sf-by${x.script?.own ? ' me' : ''}`}>{byOf(x)}</span>{x.script?.story?.length && !x.script.only ? ' · + сторис' : ''}</small>
            <span className="d">{sfNetsOf(x).map((p) => <i key={p} className={`p-${p}${netState(x, p).cls === 'off' ? ' off' : ''}`} />)}</span>
          </button>)}
          {weekX.filter((x) => dkey(x.at) === k).map((x) => <ExtChip key={x.id} x={x} open={openX === x.id} onOpen={() => { setOpenX(openX === x.id ? '' : x.id); setOpen(null); setTimeout(() => document.querySelector('.sfp-calsel')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 60); }} />)}
          {k >= today && <button type="button" className={`sfp-add${adding === k ? ' on' : ''}`} onClick={() => { setAdding(adding === k ? '' : k); setOpen(null); setTimeout(() => document.querySelector('.sf-addsheet')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 60); }}>+ пост</button>}
        </div>); })}</div>
      {adding && <NewPost key={adding} ymd={adding} s={s} onClose={() => setAdding('')} onDone={(id) => { setAdding(''); reload(); if (id) setOpen(id); }} />}
      {!cal.length && !weekX.length && <p className="hq-empty">{flt === 'me' ? 'На этой неделе ничего не ждёт тебя.' : 'На этой неделе здесь пусто.'}
        {flt === 'me' && firstMine && <> <button type="button" className="link-btn" onClick={() => { setMon(mondayOf(Date.parse(firstMine.at!))); setDay(''); }}>Ждут тебя: {mine.size} · {dayOf(firstMine.at)} →</button></>}</p>}
      <div className="sfp-legend"><span><i className="out" />вышло</span><span><i className="me" />ждёт тебя</span><span><i className="sc" />выйдет само</span>{weekX.length > 0 && <span><i className="xx" />YouTube и TikTok, только просмотр</span>}<span className="hint">на компьютере карточку можно перетащить на другой день</span></div>
      {selX && <ExtCard x={selX} />}
      {sel && <div className="sfp-list sfp-calsel"><PostRow x={sel} s={s} reload={reload} open onToggle={() => setOpen(null)} /></div>}
      {bulk}
    </>;
  }
  return <>
      <MissStrip s={s} reload={reload} />
    {seg}
    <div className="sfp-week">
      <button type="button" className="nav" onClick={() => { setMon(mon - 7 * DAY); setDay(''); }}>‹</button>
      {days.map((t) => { const k = dkey(t); const its = items.filter((x) => dkey(x.at!) === k); const pl = new Set(its.flatMap((x) => x.plats)); return (
        <button key={k} type="button" aria-pressed={day === k} className={k === today ? 'today' : ''} onClick={() => setDay(day === k ? '' : k)}>
          {new Date(t).toLocaleDateString('ru-RU', { weekday: 'short', timeZone: 'UTC' })}<b>{new Date(t).getUTCDate()}</b>
          <span>{(['tg', 'ig', 'fb', 'th', 'yt'] as SfPlat[]).filter((p) => pl.has(p)).map((p) => <i key={p} className={`p-${p}`} />)}</span>
        </button>); })}
      <button type="button" className="nav" onClick={() => { setMon(mon + 7 * DAY); setDay(''); }}>›</button>
    </div>
    {flts}
    {!list.length && <p className="hq-empty">{flt === 'me' ? 'Сейчас ничего не ждёт тебя.' : 'На этой неделе здесь пусто.'}</p>}
    <div className="sfp-list">{list.map((x) => <PostRow key={x.id} x={x} s={s} reload={reload} open={open === x.id} onToggle={() => setOpen(open === x.id ? null : x.id)} />)}</div>
    {s.items.some((x) => x.status === 'todo') && <div className="kh-run"><button type="button" className="ghost-btn" disabled={busy} onClick={run}>{busy ? 'Работаю…' : '↻ Написать черновики сейчас'}</button></div>}
    {bulk}
  </>;
}

/** member: a person of the team works here, not the owner. */
export function AdminSafir({ onChange, member = false }: { onChange?: () => void; member?: boolean }) {
  return <SfMember.Provider value={member}><SafirRoom onChange={onChange} /></SfMember.Provider>;
}

function SafirRoom({ onChange }: { onChange?: () => void }) {
  const member = useContext(SfMember);
  const [s, setS] = useState<SafirState | null>(() => hqPeek<SafirState>('safir'));
  const [err, setErr] = useState('');
  const [view, setView] = useState<'plan' | 'posts' | 'comments' | 'finds' | 'stats' | 'wr' | 'shots' | 'groups' | 'ask' | 'room'>(() => { try { const t = sessionStorage.getItem('lm.sfTab'); sessionStorage.removeItem('lm.sfTab'); return t === 'groups' || t === 'comments' || t === 'finds' ? t : 'posts'; } catch { return 'posts'; } });
  const grp = useGroups();
  const [cmN, setCmN] = useCmCount();
  const [fdN, setFdN] = useFdCount();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(() => { try { const r = sessionStorage.getItem('lm.safirRes'); sessionStorage.removeItem('lm.safirRes'); return r ? cbText(r) : ''; } catch { return ''; } });
  const reload = (force = true) => { hqLoad('safir', () => safirLoad(14), force).then((x) => { setS(x); setErr(''); }).catch((e) => setErr(String(e.message) === 'nosql' ? 'nosql' : 'net')); onChange?.(); };
  useEffect(() => { reload(false); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { // a video in work: look again every 30 s
    if (!s?.items.some((x) => x.status === 'shoot' || x.status === 'todo' || x.media?.mix === 'todo')) return undefined;
    const t = setInterval(reload, 30000);
    return () => clearInterval(t);
  }, [s]); // eslint-disable-line react-hooks/exhaustive-deps
  if (err === 'nosql') return <p className="tiny hk-warn">Сафиру нужна своя таблица: запусти supabase/safir.sql в Supabase.</p>;
  if (err && !s) return <p className="tiny">Нет связи. <button type="button" className="link-btn" onClick={() => reload()}>Ещё раз</button></p>;
  if (!s) return <p className="tiny">Загружаю…</p>;
  if (!s.cfg?.hired) return <Hire s={s} onDone={reload} />;
  const op = async (act: 'plan' | 'run') => {
    setBusy(true); setMsg('');
    const r = await safirOp<{ r?: string }>({ act });
    setBusy(false);
    setMsg(r.error ? errText(r) : act === 'plan' ? (/planned \d/.test(String(r.r)) ? 'План готов, смотри ниже.' : 'План на следующую неделю уже есть.') : 'Готово.');
    reload();
  };
  const w = sfWaiting(s);
  const waitN = w.shoot.length + w.go.length + w.fail.length;
  return (
    <div className="kh-room sf-room">
      <div className="hk-tabs">
        <button type="button" aria-pressed={view === 'plan'} onClick={() => setView('plan')}>План{w.plan.length ? ` · ${w.plan.length}` : ''}</button>
        <button type="button" aria-pressed={view === 'posts'} onClick={() => setView('posts')}>Публикации{waitN ? ` · ${waitN}` : ''}</button>
        <button type="button" aria-pressed={view === 'comments'} onClick={() => setView('comments')}>💬 Комментарии{cmN ? ` · ${cmN}` : ''}</button>
        <button type="button" aria-pressed={view === 'finds'} onClick={() => setView('finds')}>🔎 Ветки{fdN ? ` · ${fdN}` : ''}</button>
        <button type="button" aria-pressed={view === 'stats'} onClick={() => setView('stats')}>📊 Статистика</button>
        <button type="button" aria-pressed={view === 'wr'} onClick={() => setView('wr')}>✦ Сценарист</button>
        <button type="button" aria-pressed={view === 'shots'} onClick={() => setView('shots')}>📱 Экраны{s.items.some((x) => x.script?.need && !['out', 'skip'].includes(x.status)) ? ' · !' : ''}</button>
        <button type="button" aria-pressed={view === 'groups'} onClick={() => setView('groups')}>👥 Группы{grp.n ? ` · ${grp.n}` : ''}</button>
        <button type="button" aria-pressed={view === 'ask'} onClick={() => setView('ask')}>Спросить</button>
        <button type="button" aria-pressed={view === 'room'} onClick={() => setView('room')}>Комната</button>
      </div>
      {msg && <p className="tiny" role="status">{msg}</p>}
      {!member && !s.conn.ig.ok && !s.conn.yt.ok && !s.st?.tg?.ok && view !== 'room' && view !== 'groups' && <p className="bs-warn">Площадки ещё не подключены: ролики будут готовиться, но выйти им некуда. <button type="button" className="link-btn" onClick={() => setView('room')}>Подключить</button></p>}
      {view === 'plan' && <>
        <p className="tiny">{s.cfg.off ? '⏸ На паузе. ' : ''}{s.st?.plan_at ? `План на неделю с ${s.st.plan_week} составлен ${when(s.st.plan_at)}.` : 'Плана ещё нет.'} Новый план каждое {['воскресенье', 'понедельник', 'вторник', 'среду', 'четверг', 'пятницу', 'субботу'][s.cfg.plan_dow ?? 0]}.</p>
        <IdeasBlock s={s} reload={reload} />
        <div className="kh-run"><button type="button" className="ghost-btn" disabled={busy} onClick={() => op('plan')}>{busy ? 'Составляю, около минуты…' : `↻ Составить план сейчас${(s.cfg.ideas || []).some((x) => x.every || !s.st?.ideas_used?.[x.id]) ? ' (с моими идеями)' : ''}`}</button></div>
        <PlanBlock s={s} reload={reload} />
        {!w.plan.length && <p className="hq-empty">Нового плана нет. Утверждённое — во вкладке «Публикации».</p>}
      </>}
      {view === 'posts' && <Week s={s} reload={reload} busy={busy} run={() => op('run')} />}
      {view === 'comments' && <SafirComments s={s} reload={reload} onCount={setCmN} toRoom={() => setView('room')} />}
      {view === 'finds' && <SafirFind s={s} reload={reload} onCount={setFdN} />}
      {view === 'stats' && <SafirStats s={s} />}
      {view === 'wr' && <SafirWriter s={s} reload={reload} />}
      {view === 'shots' && <ShotsRoom s={s} reload={reload} />}
      {view === 'groups' && <SafirGroups g={grp} />}
      {view === 'ask' && <AgentAsk agent="safir" />}
      {view === 'room' && <Room s={s} reload={reload} />}
    </div>
  );
}
