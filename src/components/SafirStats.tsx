// «Статистика» of Сафир (26.12.2026, mockup /mnt/project-files/safir-own-post, screens 5 and 6): all networks in one place, the
// same for Ильгиз and Карина. Numbers: statsTick in api/_safir.js once an hour (pub[p].stats, st.an), clicks: visits by the
// links of the posts. Views are counted by the day a post went out; stories stand apart.
import { useEffect, useState } from 'react';
import { PLAT_ICON, errText, toLocal, when } from './SafirPost';
import { byOf } from './SafirOwn';
import { SF_NET_NAME, safirOp, safirStats, sfConn, type SafirState, type SfItem, type SfPlat, type SfStats } from '../safir';

const DAY = 86400000;
const NETS: SfPlat[] = ['ig', 'fb', 'yt', 'th', 'tg'];
const nf = (n: number) => Math.round(n).toLocaleString('ru-RU');
type K = 'views' | 'likes' | 'comments' | 'shares';
const at = (x: SfItem) => Date.parse(x.at || '');
const val = (x: SfItem, p: SfPlat | 'igs', k: K) => x.pub?.[p]?.stats?.[k];
const sum = (l: SfItem[], p: SfPlat, k: K) => l.reduce((n, x) => n + (val(x, p, k) || 0), 0);
const all = (l: SfItem[], k: K) => NETS.reduce((n, p) => n + sum(l, p, k), 0);
const views = (x: SfItem) => NETS.reduce((n, p) => n + (val(x, p, 'views') || 0), 0);
/** The network a visitor came from, by the referrer or the mark of the link (public/hit.js). */
const netOf = (r: string): SfPlat | '' => (/(^|\.)(t\.me|telegram)/.test(r) ? 'tg' : /instagram|^ig$/.test(r) ? 'ig' : /threads/.test(r) ? 'th' : /facebook|^fb$/.test(r) ? 'fb' : /youtu/.test(r) ? 'yt' : '');
const pct = (a: number, b: number) => (b > 0 && a !== b ? `${a > b ? '+' : '−'}${Math.abs(Math.round(((a - b) / b) * 100))}%` : '');
const plural = (n: number, a: string, b: string, c: string) => { const m = n % 100; const d = n % 10; return m > 10 && m < 20 ? c : d === 1 ? a : d > 1 && d < 5 ? b : c; };

function follow(an: SfStats['an'], p: SfPlat, days: number) {
  const f = Object.entries(an?.f || {}).filter(([, v]) => v[p] !== undefined).sort(([a], [b]) => (a < b ? -1 : 1));
  if (!f.length) return null;
  const from = toLocal(new Date(Date.now() - days * DAY).toISOString()).slice(0, 10);
  const base = f.find(([d]) => d >= from) || f[0];
  const last = f[f.length - 1];
  return { n: last[1][p]!, plus: base[0] < last[0] ? last[1][p]! - base[1][p]! : null };
}

export function SafirStats({ s }: { s: SafirState }) {
  const [d, setD] = useState<SfStats | null>(null);
  const [err, setErr] = useState('');
  const [days, setDays] = useState(30);
  const [view, setView] = useState<'sum' | 'posts'>('sum');
  const [open, setOpen] = useState<SfPlat | ''>('');
  const [sort, setSort] = useState<'best' | 'new' | 'reel' | 'story'>('best');
  const [by, setBy] = useState('');
  const [busy, setBusy] = useState(false);
  const load = () => safirStats(180).then((x) => { setD(x); setErr(''); }).catch(() => setErr('Нет связи.'));
  useEffect(() => { void load(); }, []);
  const refresh = async () => { setBusy(true); const r = await safirOp({ act: 'stats' }).catch(() => ({ error: 'net' })); await load(); setBusy(false); if (r.error) setErr(errText(r)); };
  if (!d) return <p className="tiny">{err || 'Загружаю…'}</p>;
  const now = Date.now();
  const every = d.items.filter((x) => at(x) <= now && at(x) > now - days * DAY);
  const posts = every.filter((x) => !x.script?.only);
  const prev = d.items.filter((x) => !x.script?.only && at(x) <= now - days * DAY && at(x) > now - 2 * days * DAY);
  const nets = NETS.filter((p) => sfConn(s, p) || posts.some((x) => x.pub?.[p]?.id));
  const click = (x: SfItem, p?: SfPlat) => d.clicks.filter((c) => c.u === `s${x.id}` && (!p || netOf(c.r) === p)).reduce((n, c) => n + c.n, 0);
  const V = all(posts, 'views'); const R = all(posts, 'likes') + all(posts, 'comments') + all(posts, 'shares');
  const pV = all(prev, 'views'); const pR = all(prev, 'likes') + all(prev, 'comments') + all(prev, 'shares');
  const fol = nets.map((p) => [p, follow(d.an, p, days)] as const);
  const F = fol.reduce((n, [, f]) => n + (f?.n || 0), 0);
  const plus = fol.some(([, f]) => f?.plus != null) ? fol.reduce((n, [, f]) => n + (f?.plus || 0), 0) : null;
  const seen = (p: SfPlat) => posts.some((x) => val(x, p, 'views') !== undefined);
  // bars: a day for 7 days, a week for more
  const step = days === 7 ? 1 : 7;
  const bars = Array.from({ length: days === 7 ? 7 : days === 30 ? 4 : 13 }, (_, k, ) => { const n = days === 7 ? 7 : days === 30 ? 4 : 13; const to = now - (n - 1 - k) * step * DAY; const from = to - step * DAY; return { v: all(posts.filter((x) => at(x) > from && at(x) <= to), 'views'), l: new Date(step === 1 ? to : from + DAY).toLocaleDateString('ru-RU', step === 1 ? { weekday: 'short', timeZone: 'Europe/Amsterdam' } : { day: 'numeric', month: 'numeric', timeZone: 'Europe/Amsterdam' }) }; });
  const max = Math.max(1, ...bars.map((b) => b.v));
  const stories = every.filter((x) => x.pub?.igs?.id || x.pub?.fbs?.id);
  const sN = stories.reduce((n, x) => n + (x.pub.igs?.id ? 1 : 0) + (x.pub.fbs?.id ? 1 : 0), 0);
  const sSeen = stories.some((x) => val(x, 'igs', 'views') !== undefined);
  const sV = stories.reduce((n, x) => n + (val(x, 'igs', 'views') || 0), 0);
  const need = [d.an?.need?.ig ? 'Instagram' : '', d.an?.need?.fb ? 'Facebook' : ''].filter(Boolean);
  const authors = [...new Set(every.map(byOf))].sort((a, b) => (a.startsWith('✦') ? 1 : 0) - (b.startsWith('✦') ? 1 : 0));
  const chips = <><div className="kt-chips own-kinds">{[7, 30, 90].map((n) => <button key={n} type="button" aria-pressed={days === n} onClick={() => setDays(n)}>{n} дней</button>)}</div>
    <div className="own-seg"><button type="button" aria-pressed={view === 'sum'} onClick={() => setView('sum')}>Сводка</button><button type="button" aria-pressed={view === 'posts'} onClick={() => setView('posts')}>Посты</button></div></>;
  const row = (x: SfItem) => { const v = views(x); const c = click(x); const st = sort === 'story'; return (
    <div key={x.id} className="own-card sfs-p"><div className="h"><b>{x.topic}</b><em>{byOf(x)}</em></div>
      <small>{x.script?.only ? 'сторис' : x.kind === 'reel' ? 'рилс' : 'пост'} · {when(x.at)} · {st ? (val(x, 'igs', 'views') !== undefined ? `${nf(val(x, 'igs', 'views')!)} ${plural(val(x, 'igs', 'views')!, 'просмотр', 'просмотра', 'просмотров')}` : 'просмотров пока нет') : `${nf(v)} ${plural(v, 'просмотр', 'просмотра', 'просмотров')}`}{c ? ` · ${nf(c)} на сайт` : ''}</small>
      <div className="own-chips">{st ? (['igs', 'fbs'] as const).filter((p) => x.pub?.[p]?.id).map((p) => <span key={p} className="own-chip">{PLAT_ICON[p.slice(0, 2) as SfPlat]} сторис</span>)
        : NETS.filter((p) => x.pub?.[p]?.id).map((p) => { const n = val(x, p, 'views'); const t = `${PLAT_ICON[p]} ${n !== undefined ? nf(n) : `♡ ${val(x, p, 'likes') ?? '—'}`}`; const u = x.pub[p]!.url; return u ? <a key={p} className="own-chip" href={u} target="_blank" rel="noopener" aria-label={`Открыть в ${SF_NET_NAME[p]}`}>{t}</a> : <span key={p} className="own-chip">{t}</span>; })}</div></div>); };

  if (view === 'posts') {
    const list = (sort === 'story' ? stories : posts.filter((x) => sort !== 'reel' || x.kind === 'reel')).filter((x) => !by || byOf(x) === by)
      .sort((a, b) => (sort === 'new' || sort === 'story' ? at(b) - at(a) : views(b) - views(a) || at(b) - at(a)));
    // a free hint: only when there is enough to compare
    const reels = posts.filter((x) => x.kind === 'reel'); const plain = posts.filter((x) => x.kind !== 'reel');
    const avg = (l: SfItem[]) => l.reduce((n, x) => n + views(x), 0) / (l.length || 1);
    const [ar, ap] = [avg(reels), avg(plain)];
    const hours: Record<string, SfItem[]> = {}; for (const x of posts) (hours[toLocal(x.at).slice(11, 13)] ||= []).push(x);
    const bestH = Object.entries(hours).filter(([, l]) => l.length >= 2).sort((a, b) => avg(b[1]) - avg(a[1]))[0];
    const k = Math.max(ar, ap) / Math.max(1, Math.min(ar, ap));
    const hint = posts.length >= 6 && V > 0 ? [reels.length >= 3 && plain.length >= 3 && k >= 1.3 ? `${ar > ap ? 'рилсы собирают' : 'посты собирают'} в ${k.toLocaleString('ru-RU', { maximumFractionDigits: 1 })} раза больше просмотров, чем ${ar > ap ? 'посты' : 'рилсы'}` : '', bestH ? `лучшее время около ${bestH[0]}:00` : ''].filter(Boolean).join('; ') : '';
    return <div className="sfo sfs">{chips}
      <div className="kt-chips own-kinds">{([['best', 'Лучшие'], ['new', 'Новые'], ['reel', 'Рилсы'], ['story', 'Сторис']] as const).map(([z, t]) => <button key={z} type="button" aria-pressed={sort === z} onClick={() => setSort(z)}>{t}</button>)}</div>
      {authors.length > 1 && <div className="kt-chips own-kinds"><button type="button" aria-pressed={!by} onClick={() => setBy('')}>Все</button>{authors.map((a) => <button key={a} type="button" aria-pressed={by === a} onClick={() => setBy(a)}>{a}</button>)}</div>}
      {list.slice(0, 60).map(row)}
      {!list.length && <p className="hq-empty">За эти дни здесь пусто.</p>}
      {hint && <p className="own-ok">Подсказка Сафира: {hint}.</p>}
    </div>;
  }
  return <div className="sfo sfs">{chips}
    <div className="sfs-kpi"><div><b>{nf(V)}</b>просмотров<em className={V < pV ? 'dn' : ''}>{pct(V, pV)}</em></div><div><b>{F ? nf(F) : '—'}</b>подписчиков<em className={(plus || 0) < 0 ? 'dn' : ''}>{plus ? `${plus > 0 ? '+' : '−'}${nf(Math.abs(plus))}` : ''}</em></div><div><b>{nf(R)}</b>реакций<em className={R < pR ? 'dn' : ''}>{pct(R, pR)}</em></div></div>
    <div className="own-card"><b>Просмотры по {step === 1 ? 'дням' : 'неделям'}</b>
      <div className="sfs-bars" role="img" aria-label={bars.map((b) => `${b.l}: ${b.v}`).join(', ')}>{bars.map((b, k) => <div key={k} title={`${b.l}: ${nf(b.v)}`}><small>{days === 90 && b.v !== max ? '' : b.v ? nf(b.v) : ''}</small><i className={b.v === max && b.v ? 'top' : ''} style={{ height: `${Math.max(3, (b.v / max) * 76)}px` }} /><span>{days === 90 && k % 3 ? '' : b.l}</span></div>)}</div>
      <small>По дню, когда вышел пост.</small></div>
    <div className="own-card sfs-t"><table><thead><tr><th>Сеть</th><th>Подпис.</th><th>Просм.</th><th>Лайки</th><th>Комм.</th><th>На сайт</th></tr></thead><tbody>
      {fol.map(([p, f]) => { const c = posts.reduce((n, x) => n + click(x, p), 0); return <tr key={p} className={open === p ? 'on' : ''} onClick={() => setOpen(open === p ? '' : p)}>
        <th><button type="button" aria-expanded={open === p}><i className={`p-${p}`}>{PLAT_ICON[p]}</i>{SF_NET_NAME[p]}</button></th><td>{f ? nf(f.n) : '—'}</td><td>{seen(p) ? nf(sum(posts, p, 'views')) : '—'}</td><td>{nf(sum(posts, p, 'likes'))}</td><td>{p === 'tg' ? 'нет' : nf(sum(posts, p, 'comments'))}</td><td>{d.short || (p === 'ig' && !c) ? '—' : nf(c)}</td></tr>; })}</tbody></table>
      {open && (() => { const l = posts.filter((x) => x.pub?.[open]?.id); const f = follow(d.an, open, days); const best = [...l].sort((a, b) => (val(b, open, 'views') || 0) - (val(a, open, 'views') || 0) || (val(b, open, 'likes') || 0) - (val(a, open, 'likes') || 0)).slice(0, 3); return <div className="sfs-net"><b>{SF_NET_NAME[open]}</b>
        <small>{l.length} {plural(l.length, 'пост', 'поста', 'постов')} за {days} дней{seen(open) && l.length ? ` · в среднем ${nf(sum(l, open, 'views') / l.length)} просм.` : ''}{sum(l, open, 'shares') ? ` · поделились ${nf(sum(l, open, 'shares'))}` : ''}{f?.plus ? ` · подписчики ${f.plus > 0 ? '+' : '−'}${nf(Math.abs(f.plus))}` : ''}</small>
        {best.map((x) => <p key={x.id}>{x.pub[open]?.url ? <a href={x.pub[open]!.url} target="_blank" rel="noopener">{x.topic}</a> : x.topic}<em>{val(x, open, 'views') !== undefined ? nf(val(x, open, 'views')!) : `♡ ${val(x, open, 'likes') ?? '—'}`}</em></p>)}</div>; })()}
      {d.short && <small>Всего на сайт по ссылкам постов: {nf(posts.reduce((n, x) => n + click(x), 0))}</small>}</div>
    <div className="own-card row"><div><b>Сторис</b><small>{sN ? `${sN} за ${days} дней` : 'за эти дни не было'}</small></div>{sSeen && <em>{nf(sV)} {plural(sV, 'просмотр', 'просмотра', 'просмотров')}</em>}</div>
    {need.length > 0 && <div className="own-card sfs-need"><b>Просмотры {need.join(' и ')} пока закрыты</b><small>Meta отдаёт их только с новым ключом. Ильгиз: <a href="https://business.facebook.com/latest/settings/system_users?business_id=1496187929335398" target="_blank" rel="noopener">Системные пользователи</a> → Safir → «Сгенерировать маркер», к прежним правам добавь <code>instagram_manage_insights</code>, <code>read_insights</code>, <code>business_management</code>, затем вставь ключ в «Комнате» у Instagram и у Facebook. Лайки и комментарии видны уже сейчас.</small></div>}
    <p className="tiny">{d.an?.at ? `Обновлено ${when(d.an.at)}. ` : ''}Обновляется каждый час. Нажми на сеть, чтобы увидеть её подробно. <button type="button" className="link-btn" disabled={busy} onClick={refresh}>{busy ? 'Обновляю…' : 'Обновить сейчас'}</button></p>
    {err && <p className="tiny" role="status">{err}</p>}
  </div>;
}
