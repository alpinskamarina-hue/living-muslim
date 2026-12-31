import { useEffect, useRef, useState } from 'react';
import { hush, listen, sttAvailable, type Listening } from '../speech';
import { TeamFace } from './TeamFace';
import { AiWork } from './Prog';
import { OwnVoice } from './AdminBashirVoice';
import { BS_PLAT, BS_TOPIC, bashirAct, bashirEdit, bashirOp, bsMine, bsMode, bsNoAi, bsQuiet, bsRdCount, bsRu, bsText, bsTop, type BashirState, type BsItem, type BsPlat } from '../bashir';
export const ago = (iso: string | null) => {
  if (!iso) return '';
  const m = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (m < 60) return `${Math.max(1, m)} мин назад`;
  if (m < 24 * 60) return `${Math.round(m / 60)} ч назад`;
  const d = Math.round(m / 1440);
  return d === 1 ? 'вчера' : `${d} дн назад`;
};
export const nf = (n: number) => Number(n || 0).toLocaleString('ru-RU');
const words = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;

export function PlatSign({ p }: { p: BsPlat }) {
  return <span className={`bs-pl p-${p}`} aria-hidden="true">{BS_PLAT[p]?.[2] ?? '•'}</span>;
}

function useMic(set: (f: (x: string) => string) => void) {
  const mic = useRef<Listening | null>(null);
  const [rec, setRec] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => () => mic.current?.abort(), []);
  const start = (before: string) => {
    if (rec) { mic.current?.stop(); return; }
    setErr(''); hush();
    if (!sttAvailable()) { setErr('Здесь запись голоса не работает. Нажми микрофон на клавиатуре телефона.'); return; }
    const l = listen('ru-RU', (t) => set(() => (before ? `${before} ${t}` : t)), (t0, e) => {
      mic.current = null; setRec(false);
      if (e === 'not-allowed' || e === 'service-not-allowed') { setErr('Нет доступа к микрофону. Разреши его в настройках браузера.'); return; }
      if (t0) set(() => (before ? `${before} ${t0}` : t0).trim());
    });
    if (!l) { setErr('Не получилось включить микрофон.'); return; }
    mic.current = l; setRec(true);
  };
  return { rec, err, start };
}

const FIX_CHIPS = ['Короче', 'Теплее', 'Проще словами', 'По-русски', 'По-английски', 'Без смайликов', 'Добавь дуа', 'Убери ссылку'];

function Fix({ x, onSaved }: { x: BsItem; onSaved: () => void }) {
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [lines, setLines] = useState<{ me: boolean; t: string; mem?: boolean }[]>([]);
  const mic = useMic(setQ);
  const ask = async (text: string) => {
    text = text.trim();
    if (!text || busy) return;
    setLines((l) => [...l, { me: true, t: text }]); setQ(''); setBusy(true);
    const r = await bashirOp<{ item?: unknown; say?: string; remembered?: string }>({ act: 'fix', id: x.id, ask: text });
    setBusy(false);
    if (r.item) {
      setLines((l) => [...l, { me: false, t: r.say || 'Готово.' }, ...(r.remembered ? [{ me: false, t: `Запомнил: «${r.remembered}». Это правило во вкладке «Голос», его можно убрать.`, mem: true }] : [])]);
      onSaved();
    } else setLines((l) => [...l, { me: false, t: r.error === 'model' ? 'Не получилось переписать, попробуй ещё раз.' : 'Не получилось: ответ уже отмечен или нет связи.' }]);
  };
  return (
    <div className="kt-fix">
      {lines.map((l, i) => <p key={i} className={`${l.me ? 'me' : 'her'}${l.mem ? ' bs-mem' : ''}`}>{!l.me && !l.mem && <TeamFace id="bashir" size={20} />}{l.mem ? `✓ ${l.t}` : l.t}</p>)}
      {busy && <AiWork steps={['Получил правку', 'Переписываю']} now={1} typical="обычно до 30 с" />}
      <div className="kt-chips">{FIX_CHIPS.map((c) => <button key={c} type="button" disabled={busy} onClick={() => ask(c)}>{c}</button>)}</div>
      <form className={`hk-input${mic.rec ? ' rec' : ''}`} onSubmit={(e) => { e.preventDefault(); void ask(q); }}>
        <textarea value={q} rows={1} maxLength={600} onChange={(e) => setQ(e.target.value)} placeholder={mic.rec ? 'Говори…' : 'Напиши или скажи, что изменить…'} />
        {q.trim() ? <button type="submit" className="pri-btn" disabled={busy}>➤</button>
          : <button type="button" className={`hk-mic${mic.rec ? ' on' : ''}`} onClick={() => mic.start(q)} aria-label="Сказать голосом">{mic.rec ? <i /> : <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></svg>}</button>}
      </form>
      {mic.err && <p className="tiny hk-warn">{mic.err}</p>}
    </div>
  );
}

const MODES: [BsItem['mode'], string][] = [['none', 'Без ссылки'], ['end', 'Ссылка в конце'], ['profile', 'Только в профиле']];

/** One find as the owner checks it: in «Решить» and in the room. */
export function FindCard({ x, reload, s, full = false }: { x: BsItem; reload: () => void; s?: BashirState | null; full?: boolean }) {
  const quiet = bsQuiet(x, s);
  // His own opinion (31.12.2026). no: the place forbids AI text, so there is no text of Башир, only his words, and no link.
  const mine = bsMine(x, s), no = bsNoAi(x, s);
  const [mode0, setMode] = useState<BsItem['mode']>(() => bsMode(x));
  const mode = quiet || no ? 'none' : mode0;
  const ru = bsRu(x, s);
  const [say, setSay] = useState<'' | 'rec' | 'edit'>('');
  const back = async () => {
    setBusy(true);
    const r = await bashirOp<{ item?: unknown }>({ act: 'voice', id: x.id, back: true });
    setBusy(false);
    if (r.item) reload(); else alert('Не получилось. Попробуй ещё раз.');
  };
  const [ruBusy, setRuBusy] = useState(false);
  const toRu = async () => {
    setRuBusy(true);
    const r = await bashirOp<{ ru?: unknown }>({ act: 'ru', id: x.id });
    setRuBusy(false);
    if (r.ru) reload(); else alert('Не получилось перевести. Попробуй ещё раз.');
  };
  const [fix, setFix] = useState(false);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(full);
  const [copied, setCopied] = useState(false);
  useEffect(() => { setMode(bsMode(x)); }, [x.id, x.mode, x.link_line, x.link_ok]); // eslint-disable-line react-hooks/exhaustive-deps
  const act = async (a: 'done' | 'skip' | 'back') => {
    setBusy(true);
    try { const r = await bashirAct(x.id, a, mode); if (r?.r !== 'ok') alert('Не получилось. Обнови страницу.');
      else if (s && x.plat === 'reddit' && (a === 'done' || (a === 'back' && x.status === 'done'))) await bsRdCount(s, a === 'done' ? 1 : -1); } catch { alert('Нет связи. Попробуй ещё раз.'); }
    setBusy(false); setFix(false); setSay(''); reload();
  };
  const pickMode = async (m: BsItem['mode']) => { setMode(m); if (x.status === 'draft') bashirEdit(x.id, { mode: m }).catch(() => {}); };
  const copyOpen = async () => {
    const text = bsText(x, mode);
    // Start the copy while the page still has focus, then open the post in the same click.
    const cp = navigator.clipboard?.writeText(text);
    window.open(x.url, '_blank', 'noopener');
    try { if (!cp) throw new Error('noclip'); await cp; setCopied(true); setTimeout(() => setCopied(false), 4000); } catch { prompt('Скопируй ответ:', text); }
  };
  const [t1] = BS_TOPIC[x.topic] ?? [''];
  const body = x.title ? `${x.title}${x.body ? `\n${x.body}` : ''}` : x.body;
  const st = [x.stats?.score != null && `▲ ${nf(x.stats.score)}`, x.stats?.likes != null && x.stats.likes > 0 && `♥ ${nf(x.stats.likes)}`, x.stats?.comments != null && `💬 ${nf(x.stats.comments)}`].filter(Boolean).join(' · ');
  return (
    <div className={`kt-dr bs-dr st-${x.status}`}>
      <div className="kt-hd bs-hd">
        <PlatSign p={x.plat} /><b className="bs-place">{x.place || BS_PLAT[x.plat]?.[0]}</b>
        {t1 && <span className="kh-tag bs-t">{t1}</span>}
        <span className="kt-tm">{ago(x.posted || x.created)}</span>
      </div>
      <button type="button" className={`bs-orig${open ? ' open' : ''}`} onClick={() => setOpen((v) => !v)}>
        {x.author && <small>{x.author}{st ? ` · ${st}` : ''}</small>}
        <span>{body}</span>
      </button>
      {ru.post && <p className="bs-ru"><b>По-русски:</b> {ru.post}</p>}
      {x.why && <p className="bs-why">Почему: {x.why}</p>}
      {x.status === 'draft' && <>
        {quiet && <p className="bs-warn"><b>Первые 21 день на Reddit</b> отвечаем без ссылок и не рассказываем о приложении.</p>}
        {!quiet && !no && !x.link_ok && <p className="bs-warn"><b>Правила площадки:</b> {x.rules || 'ссылки здесь удаляют.'} Башир советует ответ <b>без ссылки</b>.</p>}
        {!quiet && !no && <div className="bs-modes" role="group" aria-label="Ссылка">
          {MODES.map(([m, t]) => <button key={m} type="button" aria-pressed={mode === m} disabled={m === 'end' && !x.link_line} onClick={() => pickMode(m)}>{t}</button>)}
        </div>}
      </>}
      {no && !mine && x.status === 'draft' && <p className="bs-warn"><b>Здесь нельзя тексты от ИИ.</b> Поэтому Башир не пишет за тебя, а записывает твои слова.</p>}
      {mine?.tr && <p className="bs-ru"><b>Твои слова:</b> {mine.said}</p>}
      {(mine || !no) && <div className="bs-rep">
        <div className="bs-rh"><span>{mine?.tr ? 'Перевод твоих слов' : mine ? 'Твои слова' : 'Ответ'} · {x.lang === 'en' ? 'EN' : 'RU'}</span><small>{mine ? '' : 'голос Ильгиза · '}{words(bsText(x, mode))} слов</small></div>
        <p>{x.reply}</p>
        {mode === 'end' && x.link_line && <p className="bs-link">{x.link_line}</p>}
      </div>}
      {mine?.tr && no && x.status === 'draft' && <p className="tiny">Последняя строка честно говорит о переводе. Здесь она нужна: в {x.place} запрещены тексты от ИИ.</p>}
      {!mine && !no && x.lang !== 'ru' && (ru.reply ? <p className="bs-ru"><b>Ответ по-русски:</b> {ru.reply}</p>
        : x.status === 'draft' && <button type="button" className="link-btn" disabled={ruBusy} onClick={toRu}>{ruBusy ? 'Перевожу…' : 'Перевести на русский'}</button>)}
      {x.status === 'draft' && mode === 'none' && x.link_line && <p className="tiny">Ответ без ссылки: польза сразу, а кто заглянет в твой профиль, увидит Living Muslim.</p>}
      {x.status === 'draft' && mode === 'profile' && <p className="tiny">Ссылку поставь в описание своего профиля на этой площадке, в ответе её не будет.</p>}
      {x.status === 'draft' && (
        <>
          {say || (no && !mine) ? <OwnVoice key={say} x={x} own={say === 'edit' ? mine : null} onSaved={() => { setSay(''); reload(); }} /> : <button type="button" className="pri-btn big-btn bs-btn" onClick={copyOpen}>{copied ? '✓ Скопировано, вставь в ответ' : 'Скопировать и открыть пост'}</button>}
          <div className="bs-row">
            {no && !mine && <a className="ghost-btn" href={x.url} target="_blank" rel="noopener noreferrer">Открыть пост</a>}
            {say ? <button type="button" className="ghost-btn" onClick={() => setSay('')}>Отмена</button> : mine ? <>
              <button type="button" className="ghost-btn" disabled={busy} onClick={() => setSay('edit')}>Поправить слово</button>
              <button type="button" className="ghost-btn" disabled={busy} onClick={() => setSay('rec')}>Записать заново</button>
              {!no && <button type="button" className="ghost-btn" disabled={busy} onClick={back}>Вернуть ответ Башира</button>}
            </> : !no && <button type="button" className="ghost-btn" disabled={busy} onClick={() => { setFix(false); setSay('rec'); }}>Сказать своё мнение</button>}
          </div>
          {fix && !mine && !say && <Fix x={x} onSaved={reload} />}
          <div className="kt-acts">
            <button type="button" className="p" disabled={busy} onClick={() => act('done')}>Я ответил ✓</button>
            {!no && !mine && !say && <button type="button" disabled={busy} onClick={() => setFix((v) => !v)}>{fix ? 'Готово' : 'Поправить'}</button>}
            <button type="button" disabled={busy} onClick={() => act('skip')}>Не подходит</button>
          </div>
        </>
      )}
      {x.status === 'done' && <div className="kt-done"><span>✓ Ответил {ago(x.done_at)}{x.mode === 'end' ? ` · со ссылкой · переходов ${nf(x.clicks)}` : ''}</span><button type="button" className="link-btn" disabled={busy} onClick={() => act('back')}>Вернуть</button></div>}
      {x.status === 'skipped' && <div className="kt-done"><span>Пропущено</span><button type="button" className="link-btn" disabled={busy} onClick={() => act('back')}>Вернуть</button></div>}
    </div>
  );
}

export interface BsCard { key: string; tag: [string, string]; rank: number; node: JSX.Element }
/** Everything of Башир that waits for the owner, for «Решить». */
export function bashirCards(s: BashirState | null, reload: () => void): BsCard[] {
  return bsTop(s).map((x) => ({ key: `bs${x.id}`, tag: [BS_PLAT[x.plat]?.[0].split(' ')[0] ?? 'ответ', 'q'], rank: 5, node: <FindCard x={x} s={s} reload={reload} /> }));
}
/** What he did by himself, for «Сделали сами». */
export function bashirDone(s: BashirState | null): string[] {
  if (!s?.cfg?.hired || !s.week) return [];
  return s.st?.last && Date.parse(s.st.last) > Date.now() - 86400000 && s.st.read ? [`Башир просмотрел обсуждений: ${s.st.read}`] : [];
}
