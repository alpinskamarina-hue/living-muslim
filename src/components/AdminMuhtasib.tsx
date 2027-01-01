import { useState } from 'react';
import { TeamFace } from './TeamFace';
import { docPhotos, teacherDecide, TEACH_RU, type MhFresh, MH_ACT, MH_LABEL, MH_WHERE, mhActs, mhAppealAnswer, mhDecide, mhWaiting, type MhItem, type MhState } from '../muhtasib';

export const TZ = 'Europe/Amsterdam';
const hm = (iso: string) => new Date(iso).toLocaleTimeString('ru-RU', { timeZone: TZ, hour: '2-digit', minute: '2-digit' });
export const when = (iso: string) => {
  const m = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (m < 60) return `${Math.max(1, m)} мин назад`;
  if (m < 24 * 60) return `в ${hm(iso)}`;
  return `${new Date(iso).toLocaleDateString('ru-RU', { timeZone: TZ, day: 'numeric', month: 'short' })}, ${hm(iso)}`;
};
export const dm = (iso: string) => new Date(iso).toLocaleDateString('ru-RU', { timeZone: TZ, day: 'numeric', month: 'long' });
const G = (g?: string) => (g === 'f' ? 'сестра' : g === 'm' ? 'брат' : '');
const W: Record<string, string> = { author: 'автор', reporter: 'пожаловался', other: 'участник' };
export const DID: Record<string, string> = { approved: 'одобрил анкету', hidden: 'скрыл до твоего решения', passed: 'пропустил', held: 'не показываю, вернул на правку', released: 'снова показывает', closed: 'закрыл как ложную', confirmed: 'подтвердил' };
const NEEDS_NOTE = new Set(['fix', 'ask']);
const HARD = new Set(['ban', 'ban_del', 'fake', 'reject']);

/** «Показать документ»: the ijazah, diploma or licence. */
export function DocPhotos({ src, uid }: { src: string; uid: string }) {
  const [p, setP] = useState<string[] | null>(null);
  const [st, setSt] = useState('');
  if (p) return p.length ? <div className="mh-doc">{p.map((x, i) => <img key={i} src={x} alt={`Документ ${i + 1}`} />)}</div> : <p className="tiny">Фото документа нет.</p>;
  return <button type="button" className="link-btn" disabled={st === '…'} onClick={() => { setSt('…'); docPhotos(src, uid).then(setP).catch(() => setSt('Нет связи. Ещё раз')); }}>{st || 'Показать документ'}</button>;
}

/** An application of the last minutes: Мухтасиб has not read the document yet, but it is already in «Решить». */
export function FreshCard({ x, reload }: { x: MhFresh; reload: () => void }) {
  const [busy, setBusy] = useState(false);
  const set = async (ok: boolean) => {
    if (!ok && !confirm('Отказать? Человек увидит, что проверка не пройдена, и сможет отправить заново.')) return;
    setBusy(true);
    try { await teacherDecide(x.uid, ok); } catch { alert('Нет связи. Попробуй ещё раз.'); }
    setBusy(false); reload();
  };
  return (
    <div className="mh-card">
      <div className="mh-hd"><span className="hq-tag look">новая</span><b>{MH_WHERE[x.src]}</b><span className="mh-tm">{when(x.created)}</span></div>
      <p className="mh-who">Кто: <b>{x.name || (x.nick ? `@${x.nick}` : 'без имени')}</b>{G(x.g ?? '') ? ` · ${G(x.g ?? '')}` : ''}</p>
      <p className="tiny">{[x.subjects.length ? `Предметы: ${x.subjects.map((s) => TEACH_RU[s] ?? s).join(', ')}` : '', x.has_ref ? 'рекомендация указана' : 'рекомендации нет'].filter(Boolean).join(' · ')}</p>
      <DocPhotos src={x.src} uid={x.uid} />
      <div className="mh-think"><TeamFace id="muhtasib" size={20} /><span><b>Мухтасиб:</b> читаю документ, через 5 минут напишу, что в нём. Можно подождать{x.src === 'teach' ? ' или решить самому' : ''}.</span></div>
      {x.src === 'teach' && <div className="mh-acts">
        <button type="button" className="p" disabled={busy} onClick={() => set(true)}>{MH_ACT.verify}</button>
        <button type="button" className="r" disabled={busy} onClick={() => set(false)}>{MH_ACT.reject}</button>
      </div>}
    </div>
  );
}

/** One case as the owner decides it: in the room and in «Решить». */
export function MhCard({ x, reload, short = false }: { x: MhItem; reload: () => void; short?: boolean }) {
  const [busy, setBusy] = useState('');
  const [note, setNote] = useState<{ act: string; t: string } | null>(null);
  const [more, setMore] = useState(!short);
  const lab = MH_LABEL[x.label] ?? [x.label, 'look'];
  const acts = mhActs(x);
  const main = acts.includes(x.propose) ? x.propose : acts[0];
  const order = [main, ...acts.filter((a) => a !== main)];
  const go = async (act: string, t = '') => {
    if (HARD.has(act) && !confirm(`${MH_ACT[act]}? Человек получит объяснение и сможет нажать «Не согласен».`)) return;
    setBusy(act);
    try {
      const r = await mhDecide(x.id, act, t);
      if (r?.error) alert(r.error === 'gone' ? 'Этот случай уже решён.' : 'Не получилось. Обнови страницу.');
    } catch { alert('Нет связи. Попробуй ещё раз.'); }
    setBusy(''); setNote(null); reload();
  };
  const press = (act: string) => (NEEDS_NOTE.has(act) ? setNote({ act, t: x.fix || '' }) : go(act));
  const c = x.ctx || {};
  return (
    <div className={`mh-card${x.sev === 'urgent' ? ' urg' : ''}`}>
      <div className="mh-hd">
        {x.sev === 'urgent' && <span className="hq-tag bug">срочно</span>}
        <span className={`hq-tag ${lab[1]}`}>{lab[0]}</span>
        <b>{MH_WHERE[x.src]}{c.circle ? ` «${c.circle}»` : ''}</b>
        <span className="mh-tm">{when(x.created)}</span>
      </div>
      {x.who && (x.src !== 'halal') && (
        <p className="mh-who">
          {x.src === 'nikah' || x.src === 'guide' || x.src === 'teach' ? 'Кто: ' : 'На кого: '}
          <b>{c.name || (x.who_nick ? `@${x.who_nick}` : 'без ника')}</b>{G(x.who_g) ? ` · ${G(x.who_g)}` : ''}
          {(x.reports ?? 0) > 1 ? ` · жалоб за месяц: ${x.reports}` : ''}
          {x.muted ? ` · сейчас не может писать до ${dm(x.muted)}` : ''}
        </p>
      )}
      {x.did && DID[x.did] && <p className="mh-did">Мухтасиб уже: {DID[x.did]}</p>}
      {c.around && c.around.length > 0 && more && (
        <div className="mh-ctx">
          <small>Переписка вокруг (имена скрыты от модели)</small>
          {c.around.map((m, i) => <p key={i} className={m.me ? 'bad' : ''}><b>{W[m.w] ?? 'участник'}{G(m.g) ? `, ${G(m.g)}` : ''}:</b> {m.t || '…'}</p>)}
        </div>
      )}
      {(!c.around || !c.around.length) && c.t && <p className="mh-t">«{c.t}»</p>}
      {c.reason && <p className="tiny">Причина жалобы: «{c.reason}»{(c.n ?? 0) > 1 ? ` · жалоб: ${c.n}` : ''}</p>}
      {c.links && c.links.length > 0 && <p className="tiny">Ссылки: {c.links.join(', ')}</p>}
      {x.src === 'nikah' && (
        <div className="mh-nk">
          {x.pic && <img src={x.pic} alt="" className={x.who_g === 'f' || c.g === 'f' ? 'blur' : ''} />}
          <span>{[c.data?.age ? `${c.data.age}` : '', c.data?.city || '', c.data?.country || ''].filter(Boolean).join(', ')}{(x.who_g === 'f' || c.g === 'f') && x.pic ? <small>Фото сестры показываю только размытым</small> : null}</span>
        </div>
      )}
      {x.src === 'halal' && <p className="mh-who"><b>{c.name || x.ref}</b> · штрихкод {x.ref}{c.signs ? ` · отметили ${c.signs}` : ''}{c.body ? ` · знак ${c.body}` : ''}</p>}
      {(x.src === 'guide' || x.src === 'teach') && (c.until || c.subjects?.length || c.ref_person) && (
        <p className="tiny">{[c.subjects?.length ? `Предметы: ${c.subjects.map((s) => TEACH_RU[s] ?? s).join(', ')}` : '', c.until ? `Документ до ${c.until}` : '', c.ref_person ? `Рекомендует: ${c.ref_person}` : ''].filter(Boolean).join(' · ')}</p>
      )}
      {(x.src === 'guide' || x.src === 'teach') && x.who && <DocPhotos src={x.src} uid={x.who} />}
      {c.checks && c.checks.length > 0 && (
        <ul className="mh-chk">
          {c.checks.map((k, i) => <li key={i} className={k.ok}><i>{k.ok === 'yes' ? '✓' : k.ok === 'no' ? '!' : '?'}</i>{k.t}</li>)}
        </ul>
      )}
      {c.bad && c.bad.length > 0 && <p className="tiny hk-warn">В составе: {c.bad.join(', ')}</p>}
      {x.note && <div className="mh-think"><TeamFace id="muhtasib" size={20} /><span><b>Мухтасиб:</b> {x.note}</span></div>}
      {short && c.around && c.around.length > 0 && !more && <button type="button" className="link-btn" onClick={() => setMore(true)}>Показать переписку</button>}
      {note ? (
        <form className="mh-note" onSubmit={(e) => { e.preventDefault(); void go(note.act, note.t.trim()); }}>
          <small>{note.act === 'fix' ? 'Что поправить (уйдёт человеку):' : 'Какой документ нужен (уйдёт человеку):'}</small>
          <textarea rows={2} maxLength={400} value={note.t} onChange={(e) => setNote({ ...note, t: e.target.value })} placeholder={note.act === 'fix' ? 'убери из текста телефон, вали получит его после «да»' : 'чёткое фото лицензии, где видно имя'} />
          <div><button type="submit" className="pri-btn" disabled={!!busy}>Отправить</button><button type="button" className="link-btn" onClick={() => setNote(null)}>Отмена</button></div>
        </form>
      ) : (
        <div className="mh-acts">
          {order.map((a, i) => (
            <button key={a} type="button" disabled={!!busy} className={i === 0 ? 'p' : HARD.has(a) ? 'r' : ''} onClick={() => press(a)}>{busy === a ? '…' : MH_ACT[a] ?? a}</button>
          ))}
          <button type="button" className="n" disabled={!!busy} onClick={() => go('later')}>Потом</button>
        </div>
      )}
      {!short && (x.src !== 'halal' && x.src !== 'guide' && x.src !== 'teach') && <p className="tiny">Человек получит вежливое объяснение и кнопку «Не согласен».{x.by_uid ? ' Тот, кто жаловался, получит ответ, что жалобу разобрали.' : ''}</p>}
    </div>
  );
}

export interface MhCardItem { key: string; tag: [string, string]; rank: number; node: JSX.Element }
/** Everything of Мухтасиб that waits for the owner, for «Решить». */
export function muhtasibCards(s: MhState | null, reload: () => void): MhCardItem[] {
  const out: MhCardItem[] = mhWaiting(s).map((x) => ({
    key: x.src === 'guide' || x.src === 'teach' ? `mhdoc${x.id}` : `mh${x.id}`, tag: x.sev === 'urgent' ? ['срочно', 'bug'] : (MH_LABEL[x.label] ?? ['проверка', 'look']) as [string, string],
    rank: x.sev === 'urgent' ? 0 : x.src === 'guide' || x.src === 'teach' ? 1 : x.src === 'nikah' ? 4 : 3,
    node: <MhCard x={x} reload={reload} short />,
  }));
  for (const x of s?.fresh ?? []) out.push({ key: `mhdoc-${x.src}-${x.uid}`, tag: ['новая анкета', 'look'], rank: 1, node: <FreshCard x={x} reload={reload} /> });
  for (const a of s?.cfg?.hired ? s.appeals || [] : []) {
    out.push({ key: `mha${a.id}`, tag: ['не согласен', 'q'], rank: 3, node: <AppealCard a={a} reload={reload} /> });
  }
  return out;
}
/** What he did by himself in the last day, for «Сделали сами». */
export function muhtasibDone(s: MhState | null): string[] {
  const d = s?.cfg?.hired ? s.day : null;
  if (!d || !d.seen) return [];
  const parts = [`Мухтасиб проверил ${d.seen}`];
  if (d.auto) parts.push(`сам решил ${d.auto}`);
  if (d.by?.nikah && s?.cfg?.nk_mode !== 'silent') parts.push(`анкет никаха ${d.by.nikah}`);
  if (d.hidden) parts.push(`скрыл ${d.hidden}`);
  return [parts.join(', ')];
}

export function AppealCard({ a, reload }: { a: MhState['appeals'][number]; reload: () => void }) {
  const [busy, setBusy] = useState(false);
  const [t, setT] = useState('');
  const answer = async (ok: boolean) => {
    setBusy(true);
    try { await mhAppealAnswer(a.id, ok, t.trim()); } catch { alert('Нет связи.'); }
    setBusy(false); reload();
  };
  return (
    <div className="mh-card">
      <div className="mh-hd"><span className="hq-tag q">не согласен</span><b>{a.nick ? `@${a.nick}` : 'человек'}{a.src ? ` · ${MH_WHERE[a.src]}` : ''}</b><span className="mh-tm">{when(a.at)}</span></div>
      <p className="tiny">Решение: {a.ru}</p>
      <p className="mh-t">«{a.appeal}»</p>
      <textarea className="mh-ans" rows={2} maxLength={400} value={t} onChange={(e) => setT(e.target.value)} placeholder="Ответ человеку, по желанию" />
      <div className="mh-acts">
        <button type="button" className="p" disabled={busy} onClick={() => answer(true)}>Согласен, отменить решение</button>
        <button type="button" disabled={busy} onClick={() => answer(false)}>Решение остаётся</button>
      </div>
    </div>
  );
}
