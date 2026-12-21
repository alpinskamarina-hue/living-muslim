// «Штаб» → Сафир → «✦ Сценарист» (14.12.2026, mockup /mnt/project-files/safir-writer approved by Ильгиз).
// 1 тема → 5 идей (Opus), 2 сценарий по секундам, 3 доработка в диалоге с версиями, 4 «В неделю» → пост Сафира.
// Server: api/_safir_writer.js (op 'safir' act wr_*), data: supabase/safir-writer.sql.
import { useEffect, useState } from 'react';
import { AiWork } from './Prog';
import { TimePick } from './SafirTime';
import { errText, fromLocal, usd } from './SafirPost';
import {
  SF_SOUNDS, WR_FEEL, WR_KIND, WR_LIMIT, WR_WHO, safirOp, wrList, wrSet,
  type SafirState, type SfPlat, type WrKind, type WrRow, type WrScript,
} from '../safir';
import { SCREENS, labelOf } from '../safirScenes';

export const QUICK = ['сильнее крючок', 'короче', 'больше эмоций', 'неожиданный поворот', 'для сестёр', 'для новичков', 'проще слова', 'сделай смешнее'];
const TIMES = ['07:30', '08:30', '12:30', '19:00'];
const DAY = 86400000;
const dkey = (t: number) => new Date(t).toLocaleDateString('en-CA', { timeZone: 'Europe/Amsterdam' });
const sndName = (id?: string) => (id && id !== 'none' ? SF_SOUNDS.find((x) => x.id === id)?.name || id : 'тишина');
export const wrErr = (r: { error?: string; lim?: number }) => (r.error === 'limit' ? `На сегодня лимит Сценариста (${r.lim || WR_LIMIT}) закончился. Поднять можно в «Комнате».`
  : r.error === 'noai' ? 'Нет связи с моделью. Попробуй через минуту.' : r.error === 'time' ? 'Это время уже прошло, выбери позже.'
    : r.error === 'noig' ? 'Эта сеть ещё не подключена.' : r.error === 'plats' ? 'Выбери хотя бы одну сеть.' : errText(r as { error?: string }));
export const netsOf = (k: WrKind): SfPlat[] => (k === 'ig' ? ['ig'] : k === 'tg' ? ['tg', 'fb'] : ['ig', 'yt', 'fb', 'tg']);
export const NET: Record<SfPlat, string> = { ig: 'Instagram', yt: 'YouTube Shorts', fb: 'Facebook', tg: 'Telegram' };

export function Script({ k, s }: { k: WrKind; s: WrScript }) {
  return <div className="wr-script">
    <b className="wr-t">«{s.title}»</b>
    {s.logline && <p className="tiny">{s.logline}</p>}
    {(k === 'reel' || k === 'reel30') && (s.beats || []).map((b, i) => <div key={i} className="wr-beat">
      <div className="wr-sec">{b.t}<small>{b.label}</small></div>
      <div className={`wr-fr f${i % 4}`}>{b.onscreen && <i>{b.onscreen}</i>}</div>
      <div><p>{b.shot}</p>{b.onscreen && <p className="wr-os">На экране: «{b.onscreen}»</p>}<p className="wr-snd">Фон: {sndName(b.sound)}{b.fx && b.fx !== 'none' ? ` · ✨ ${sndName(b.fx)}` : ''}</p>{(labelOf(b.name) || (b.screen && b.screen !== 'none')) && <p className="wr-os">{labelOf(b.name) ? `🏷 ${[labelOf(b.name)?.k, labelOf(b.name)?.t].filter(Boolean).join(' · ')}` : ''}{b.screen && b.screen !== 'none' ? `${labelOf(b.name) ? ' · ' : ''}📱 настоящий экран: ${SCREENS.find((z) => z.id === b.screen)?.n || b.screen}` : ''}</p>}</div>
    </div>)}
    {k === 'ig' && (s.slides || []).map((x, i) => <div key={i} className="wr-beat"><div className="wr-sec">{i + 1}<small>слайд</small></div><div className={`wr-fr ig f${i % 4}`} /><div><p>{x.d}</p></div></div>)}
    {k === 'tg' && <div className="wr-tg">
      {s.sura ? <p className="tiny">Аят {s.sura}:{s.ayah} (текст из нашей базы)</p> : null}
      {s.quote && <blockquote>{s.quote}</blockquote>}
      {(s.paras || []).map((p, i) => <p key={i}>{p}</p>)}
      {s.cta && <p className="wr-os">👉 {s.cta}</p>}
    </div>}
    {k !== 'tg' && <><p className="tiny">Подпись и хэштеги</p><div className="wr-cap">{s.caption}<br /><span>{(s.tags || []).map((t) => `#${t}`).join(' ')}</span></div></>}
    {s.check && <p className="wr-ok">✓ Правила Сафира: {s.check}</p>}
  </div>;
}

function Send({ r, s, onDone }: { r: WrRow; s: SafirState; onDone: (t: string) => void }) {
  const days = Array.from({ length: 7 }, (_, i) => dkey(Date.now() + i * DAY));
  const busyDays = new Set(s.items.filter((x) => x.at && x.status !== 'skip').map((x) => dkey(Date.parse(x.at as string))));
  const [day, setDay] = useState(days.find((d, i) => i > 0 && !busyDays.has(d)) || days[1]);
  const [tm, setTm] = useState(r.kind === 'tg' ? '08:30' : r.kind === 'ig' ? '12:30' : '19:00');
  const conn = (p: SfPlat) => (p === 'tg' ? Boolean(s.st?.tg?.ok || s.cfg.tg_chat) : p === 'yt' ? s.conn.yt.ok : p === 'ig' ? s.conn.ig.ok : Boolean(s.conn.fb?.ok));
  const all = netsOf(r.kind).filter(conn);
  const [pl, setPl] = useState<SfPlat[]>(all);
  const [busy, setBusy] = useState(false);
  const [say, setSay] = useState('');
  const at = fromLocal(`${day}T${tm}`);
  const past = Date.parse(at) < Date.now() + 5 * 60e3;
  const go = async () => {
    if (busy || past || !pl.length) return;
    setBusy(true); setSay('');
    const x = await safirOp<{ ok?: boolean; item?: number }>({ act: 'wr_send', id: r.id, v: r.cur, at, plats: pl });
    setBusy(false);
    if (x.error) { setSay(wrErr(x)); return; }
    onDone(`Готово: пост в «Публикациях» на ${new Date(at).toLocaleString('ru-RU', { timeZone: 'Europe/Amsterdam', weekday: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}. Кадры нарисованы по раскадровке${r.kind === 'reel' || r.kind === 'reel30' ? ', дальше «Снимать»' : ', дальше «Опубликовать»'}.`);
  };
  return <div className="kt-dr wr-send">
    <p className="tiny">День</p>
    <div className="wr-days">{days.map((d) => { const t = Date.parse(`${d}T12:00:00Z`); return <button key={d} type="button" aria-pressed={day === d} className={busyDays.has(d) ? 'busy' : ''} onClick={() => setDay(d)}>{new Date(t).toLocaleDateString('ru-RU', { weekday: 'short', timeZone: 'UTC' })}<b>{new Date(t).getUTCDate()}</b></button>; })}</div>
    <p className="tiny">Время (Амстердам)</p>
    <div className="kt-chips">{TIMES.map((t) => <button key={t} type="button" aria-pressed={tm === t} onClick={() => setTm(t)}>{t}</button>)}<TimePick value={tm} on={!TIMES.includes(tm)} onChange={setTm} /></div>
    <p className="tiny">Сети</p>
    <div className="kt-chips">{all.map((p) => <button key={p} type="button" aria-pressed={pl.includes(p)} onClick={() => setPl(pl.includes(p) ? pl.filter((z) => z !== p) : [...pl, p])}>{NET[p]}</button>)}</div>
    {!all.length && <p className="bs-warn">Для этого формата ни одна сеть не подключена.</p>}
    {past && <p className="bs-warn">Это время уже прошло, выбери позже.</p>}
    {busy && <AiWork steps={['Кладу в неделю', 'Рисую кадры по раскадровке']} now={1} typical="обычно до минуты" />}
    {say && <p className="tiny" role="status">{say}</p>}
    <div className="kt-acts"><button type="button" className="p" disabled={busy || past || !pl.length} onClick={go}>Отдать Сафиру</button></div>
    <p className="tiny">Сафир не переписывает текст сценария, только подгоняет подпись под Facebook. Ролик снимается по кнопке «Снимать» (платно).</p>
  </div>;
}

export function SafirWriter({ s, reload }: { s: SafirState; reload: () => void }) {
  const [rows, setRows] = useState<WrRow[] | null>(null);
  const [err, setErr] = useState('');
  const [open, setOpen] = useState<number | null>(null);
  const [kind, setKind] = useState<WrKind>('reel');
  const [topic, setTopic] = useState('');
  const [who, setWho] = useState('all');
  const [feel, setFeel] = useState('');
  const [busy, setBusy] = useState('');
  const [say, setSay] = useState('');
  const [ask, setAsk] = useState('');
  const [send, setSend] = useState(false);
  const [more, setMore] = useState(false);
  const load = (id?: number) => wrList(30).then((x) => { setRows(x || []); setErr(''); if (id) setOpen(id); }).catch((e) => setErr(String((e as Error).message) === 'nosql' ? 'nosql' : 'net'));
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (err === 'nosql') return <p className="tiny hk-warn">Сценаристу нужна своя таблица: запусти supabase/safir-writer.sql в Supabase.</p>;
  if (err) return <p className="tiny">Нет связи. <button type="button" className="link-btn" onClick={() => load()}>Ещё раз</button></p>;
  if (!rows) return <p className="tiny">Загружаю…</p>;
  const r = rows.find((x) => x.id === open) || null;
  const v = r?.vers?.[r.cur];
  const today = dkey(Date.now());
  const month = rows.filter((x) => x.created.slice(0, 7) === today.slice(0, 7)).reduce((n, x) => n + Number(x.cost || 0), 0);
  const used = s.st?.wr;
  const left = (Number(s.cfg.wr_limit) || WR_LIMIT) - (used?.d === today ? used.n : 0);
  const call = async (what: string, body: Record<string, unknown>) => {
    setBusy(what); setSay('');
    const x = await safirOp<{ ok?: boolean; row?: WrRow }>(body);
    setBusy('');
    if (x.error || !x.row) { setSay(wrErr(x)); return; }
    reload();
    await load(x.row.id);
  };
  const ideas = () => call('ideas', { act: 'wr_ideas', kind, topic: topic.trim(), who, feel });
  const fix = (a: string) => { if (r && a.trim()) { setAsk(''); call('fix', { act: 'wr_fix', id: r.id, ask: a.trim(), from: r.cur }); } };
  const vote = async (n: number) => { if (!r) return; await wrSet(r.id, { vote: r.vote === n ? 0 : n }).catch(() => null); load(r.id); };
  const pickV = async (i: number) => { if (!r) return; setRows(rows.map((x) => (x.id === r.id ? { ...x, cur: i } : x))); await wrSet(r.id, { cur: i }).catch(() => null); };
  const isReel = (k: WrKind) => k === 'reel' || k === 'reel30';
  return (
    <div className="wr">
      {!r && <div className="kt-dr">
        <p className="tiny">Что нужно</p>
        <div className="kt-chips">{(Object.keys(WR_KIND) as WrKind[]).map((k) => <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)}>{WR_KIND[k]}</button>)}</div>
        {kind === 'reel30' && <p className="tiny">30 секунд снимает Seedance 2.5 Flash, около $4.5 за ролик (8 с на Veo около $0.25).</p>}
        <p className="tiny">Тема (или пусто, тогда «удиви меня»)</p>
        <textarea rows={2} maxLength={600} value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="Например: Фаджр зимой, когда не хочется вставать" />
        <p className="tiny">Для кого</p>
        <div className="kt-chips">{WR_WHO.map(([k, t]) => <button key={k} type="button" aria-pressed={who === k} onClick={() => setWho(k)}>{t}</button>)}</div>
        <p className="tiny">Какое чувство оставить</p>
        <div className="kt-chips">{WR_FEEL.map(([k, t]) => <button key={k} type="button" aria-pressed={feel === k} onClick={() => setFeel(feel === k ? '' : k)}>{t}</button>)}</div>
        {busy === 'ideas' && <AiWork steps={['Думаю как сценарист', 'Отбрасываю слабое', 'Пишу 5 идей']} now={1} typical="обычно 30–60 с" />}
        {say && !r && <p className="tiny" role="status">{say}</p>}
        <div className="kt-acts"><button type="button" className="p wr-go" disabled={!!busy || left <= 0} onClick={ideas}>✦ Предложи 5 идей</button></div>
        <p className="tiny">Opus 5.5 · сегодня осталось {Math.max(0, left)} из {Number(s.cfg.wr_limit) || WR_LIMIT} · за месяц {usd(month)}</p>
      </div>}

      {r && <div className="kt-dr">
        <div className="kt-hd"><b>{WR_KIND[r.kind]}{r.topic ? ` · ${r.topic}` : ' · удиви меня'}</b><button type="button" className="link-btn" onClick={() => { setOpen(null); setSend(false); setSay(''); }}>← Назад</button></div>
        {v && <button type="button" className="link-btn wr-more" onClick={() => setMore(!more)}>{more ? 'Скрыть идеи' : `Другие идеи (${r.ideas.length - 1})`}</button>}
        {(!v || more) && r.ideas.map((x, i) => (r.pick === i && v ? null : <div key={i} className="wr-idea">
          <span className="sf-k">{WR_KIND[r.kind]}</span>{x.power >= 5 ? <span className="sf-k sf-mine">сильнее всех</span> : null}
          <b>«{x.title}»</b><p>{x.logline}</p><p className="wr-hk">Крючок: {x.hook}</p><p className="tiny">Почему сработает: {x.why}</p>
          <button type="button" className="ghost-btn" disabled={!!busy} onClick={() => call(`s${i}`, { act: 'wr_script', id: r.id, pick: i })}>{busy === `s${i}` ? 'Пишу сценарий, около минуты…' : r.pick === i ? 'Написать заново' : 'Написать сценарий'}</button>
        </div>))}
        {(!v || more) && <div className="kh-run"><button type="button" className="ghost-btn" disabled={!!busy} onClick={() => call('more', { act: 'wr_ideas', id: r.id })}>{busy === 'more' ? 'Придумываю ещё…' : '↻ Ещё 5 идей'}</button></div>}
        {busy.startsWith('s') && <AiWork steps={['Строю драматургию', 'Пишу кадры по секундам', 'Проверяю правила']} now={1} typical="обычно около минуты" />}
        {v && <>
          {r.vers.length > 1 && <div className="wr-ver">{r.vers.map((_, i) => <button key={i} type="button" aria-pressed={r.cur === i} onClick={() => pickV(i)}>v{i + 1}</button>)}<span className="tiny">можно вернуться к любой версии</span></div>}
          <Script k={r.kind} s={v.s} />
          {r.vers.some((x) => x.ask) && <div className="wr-chat">{r.vers.slice(0, r.cur + 1).filter((x) => x.ask).map((x, i) => <div key={i}><p className="wr-me">{x.ask}</p>{x.say && <p className="wr-ai">{x.say}</p>}</div>)}</div>}
          {!r.vers.some((x) => x.ask) && v.say && <p className="wr-ai">{v.say}</p>}
          {busy === 'fix' && <AiWork steps={['Перечитываю сценарий', 'Переписываю']} now={1} typical="обычно около минуты" />}
          <p className="tiny">Быстрые просьбы</p>
          <div className="kt-chips">{QUICK.map((q) => <button key={q} type="button" disabled={!!busy} onClick={() => fix(q)}>{q}</button>)}</div>
          <textarea rows={2} maxLength={800} value={ask} onChange={(e) => setAsk(e.target.value)} placeholder="Напиши, что поменять…" />
          {say && <p className="tiny" role="status">{say}</p>}
          <div className="kt-acts">
            <button type="button" disabled={!!busy || ask.trim().length < 2} onClick={() => fix(ask)}>✎ Доработать</button>
            <button type="button" disabled={!!busy} onClick={() => call('fix', { act: 'wr_fix', id: r.id, ask: '', from: r.cur })}>↻ Другой вариант</button>
            <button type="button" className="p" disabled={!!busy} onClick={() => setSend(!send)}>→ В неделю</button>
          </div>
          <div className="kt-chips"><button type="button" aria-pressed={r.vote > 0} onClick={() => vote(1)}>👍 нравится</button><button type="button" aria-pressed={r.vote < 0} onClick={() => vote(-1)}>👎 не то</button>
            {r.item_id ? <span className="sf-k sf-mine">уже в неделе ✓</span> : null}</div>
          {send && <Send r={r} s={s} onDone={(t) => { setSend(false); setSay(t); reload(); load(r.id); }} />}
          {isReel(r.kind) && <p className="tiny">Ролик снимается одним планом: кадры выше — это моменты одной сцены, а история держится на свете, движении, тексте на экране и звуке.</p>}
        </>}
      </div>}

      {!r && rows.length > 0 && <>
        <p className="tiny wr-h">Мои сценарии</p>
        <div className="wr-list">{rows.map((x) => <button key={x.id} type="button" className="wr-row" onClick={() => { setOpen(x.id); setSend(false); setSay(''); }}>
          <span className="sf-k">{WR_KIND[x.kind]}</span><b>{x.pick != null && x.ideas[x.pick] ? x.ideas[x.pick].title : x.topic || 'удиви меня'}</b>
          <small>{new Date(x.created).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' })} · {x.vers.length ? `версий ${x.vers.length}` : `идей ${x.ideas.length}`}{x.status === 'sent' ? ' · в неделе ✓' : ''}{x.vote > 0 ? ' · 👍' : x.vote < 0 ? ' · 👎' : ''}</small>
        </button>)}</div>
      </>}
      <p className="tiny">Сценарист учится на твоих 👍/👎, на правках и на просмотрах вышедших постов.</p>
    </div>
  );
}
