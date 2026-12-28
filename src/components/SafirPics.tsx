// «📷 Своя картинка» in a post and the library «📱 Экраны» of Сафир (15.12.2026, the mockup
// /mnt/project-files/safir-own-pic approved by Ильгиз). A model cannot show how a service really works, so a post about
// the app shows OUR real screenshot: one he uploads (from the phone or the computer, Ctrl+V, drag and drop) or one of the
// library (the built-in screens, his own ones and later the robot's). Each picture: in a phone frame on the green of the
// brand, over the post's AI picture, or as it is, with an optional caption; the order is his. Server: api/_safir.js
// picsAct (pic_up, shots, album, noneed) and api/_safir_pics.js (the cards).
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { TeamFace } from './TeamFace';
import { SF_HOW, SF_SVC, safirOp, sfHidden, sfPicList, sfShots, sfSmallPic, sfSvcName, type SafirState, type SfHow, type SfItem, type SfPic, type SfShot } from '../safir';

const MAX = 10;
const ERR: Record<string, string> = { pic: 'Это не картинка (нужен JPG, PNG или скриншот).', state: 'Пост уже изменился. Обнови страницу.', nosecret: 'На тестовой ссылке Сафир не работает с базой: проверь на сайте после «выложи».', empty: 'В карусели должна остаться хотя бы одна картинка.', owner: 'Только для владельца.', net: 'Нет связи.' };
const errOf = (r: { error?: string; detail?: string }) => ERR[r.error || ''] || `Не получилось: ${r.detail || r.error}`;
const date = (iso?: string) => (iso ? new Date(iso).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' }) : '');
const srcName = (x: SfShot) => (x.src === 'robot' ? `робот${x.at ? ` · ${date(x.at)}` : ''}` : x.src === 'own' ? `ты${x.at ? ` · ${date(x.at)}` : ''}` : 'встроенный');

/** The service a post is about, from the page it leads to («/halal» → halal). */
export function svcOfPost(x: Pick<SfItem, 'link' | 'topic'>): string {
  const seg = String(x.link || '').split(/[/?#]/).filter(Boolean)[0] || '';
  const alias: Record<string, string> = { mosques: 'qibla', adhan: 'prayer', app: 'today', blog: 'news', new: 'goals', sisters: 'circle', m: 'circle' };
  if (SF_SVC.some(([id]) => id === seg)) return seg;
  if (alias[seg]) return alias[seg];
  const t = String(x.topic || '').toLowerCase();
  const by: [RegExp, string][] = [[/коран|сур|аят/, 'quran'], [/азкар|зикр/, 'azkar'], [/халял|штрихкод|состав/, 'halal'], [/закят/, 'zakat'], [/кибл|мечет/, 'qibla'], [/намаз|азан|зухр|фаджр|магриб|иша|аср/, 'prayer'], [/круг|семь|мама|брат|сестр/, 'circle'], [/умр|хадж/, 'umrah'], [/никах/, 'nikah'], [/рамадан|ифтар|сухур|пост /, 'ramadan'], [/книг|чтени/, 'books'], [/арабск/, 'arabic'], [/английск/, 'english'], [/привычк|цел/, 'goals'], [/садак/, 'sadaqa']];
  return by.find(([re]) => re.test(t))?.[1] || '';
}

/** Files from a file input, a drop or a paste → our store, one by one (the library is one list in the base). */
async function upload(files: File[], lib: boolean, onOne: (r: { u: string; shot?: SfShot }, k: number) => void, extra: Record<string, unknown> = {}) {
  let bad = '';
  for (const [k, f] of files.entries()) {
    if (!/^image\//.test(f.type)) { bad = ERR.pic; continue; }
    let data = '';
    try { data = await sfSmallPic(f); } catch { bad = ERR.pic; continue; }
    const r = await safirOp<{ u?: string; shot?: SfShot }>({ act: 'pic_up', data, lib, ...extra });
    if (r.error || !r.u) { bad = errOf(r); continue; }
    onOne({ u: r.u, shot: r.shot }, k);
  }
  return bad;
}

/** A drop zone that also takes Ctrl+V while it is on screen. */
function Drop({ onFiles, busy, hint }: { onFiles: (f: File[]) => void; busy: string; hint: string }) {
  const inp = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  useEffect(() => {
    const p = (e: ClipboardEvent) => { const f = [...(e.clipboardData?.files || [])].filter((z) => /^image\//.test(z.type)); if (f.length) { e.preventDefault(); onFiles(f); } };
    document.addEventListener('paste', p);
    return () => document.removeEventListener('paste', p);
  }, [onFiles]);
  return (
    <div className={`sfpic-drop${over ? ' over' : ''}`} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); onFiles([...e.dataTransfer.files]); }} onClick={() => !busy && inp.current?.click()} role="button" tabIndex={0}>
      <b>{busy || '⬆ Перетащи сюда, вставь (Ctrl+V) или выбери файл'}</b>
      <small>{hint}</small>
      <input ref={inp} type="file" accept="image/*" multiple hidden onChange={(e) => { const f = [...(e.target.files || [])]; e.target.value = ''; if (f.length) onFiles(f); }} />
    </div>
  );
}

// ===== the sheet of a post =====

export function PicSheet({ x, s, onClose, onSaved }: { x: SfItem; s: SafirState; onClose: () => void; onSaved: () => void }) {
  const [list, setList] = useState<SfPic[]>(() => sfPicList(x));
  const [lib, setLib] = useState(true);
  const [busy, setBusy] = useState('');
  const [say, setSay] = useState('');
  const [svc, setSvc] = useState(() => svcOfPost(x));
  const shots = sfShots(s);
  const fit = svcOfPost(x);
  const hasAi = list.some((p) => p.ai);
  const ig = x.script?.fmt === 'ig';
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', k);
    return () => document.removeEventListener('keydown', k);
  }, [onClose]);
  const add = (p: SfPic) => setList((l) => (l.length >= MAX ? l : [...l.filter((z) => !(z.ai && z.u === p.u)), p]));
  const files = async (f: File[]) => {
    if (busy) return;
    const room = MAX - list.length;
    if (room <= 0) { setSay(`Не больше ${MAX} картинок.`); return; }
    const take = f.slice(0, room);
    setSay('');
    setBusy(`Загружаю 1 из ${take.length}…`);
    const bad = await upload(take, lib, (r, k) => {
      setBusy(k + 1 < take.length ? `Загружаю ${k + 2} из ${take.length}…` : 'Готово');
      const photo = r.shot ? r.shot.photo : false;
      add({ u: r.u, how: r.shot && !photo ? 'phone' : 'raw', shot: r.shot?.id, cap: '' });
      if (r.shot?.personal) setSay('На скрине видны личные данные (имя, почта или переписка). Лучше сделать скрин на демо-аккаунте.');
    }, { svc: fit || undefined });
    setBusy('');
    if (bad) setSay(bad);
    else if (lib) onSaved(); // the library got new screens
  };
  const move = (i: number, d: number) => setList((l) => { const n = [...l]; const j = i + d; if (j < 0 || j >= n.length) return l; [n[i], n[j]] = [n[j], n[i]]; return n; });
  const set = (i: number, p: Partial<SfPic>) => setList((l) => l.map((z, k) => (k === i ? { ...z, ...p } : z)));
  const save = async () => {
    if (ig && !list.length) { setSay(ERR.empty); return; }
    setBusy('Собираю картинки, до 20 секунд…'); setSay('');
    const r = await safirOp({ act: 'album', id: x.id, pics: list.map(({ u, how, cap, ai, shot }) => ({ u, how, cap, ai, shot })) });
    setBusy('');
    if (r.error) { setSay(errOf(r)); return; }
    onSaved(); onClose();
  };
  const shown = shots.filter((z) => !svc || z.svc === svc);
  const used = new Set(list.map((p) => p.u));
  return createPortal(
    <div className="sfw-dim" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="sfw-sheet sfpic" role="dialog" aria-modal="true" aria-label="Своя картинка">
        <div className="sfw-top"><div><b>📷 Картинки поста</b><small>{x.topic}</small></div><button type="button" aria-label="Закрыть" onClick={onClose}>✕</button></div>
        <p className="tiny">Пост о том, как работает сервис, показывает <b>настоящий экран</b>. ИИ-картинка только для атмосферы. {ig ? 'В Instagram это карусель' : 'Несколько картинок уйдут альбомом'}, порядок твой.</p>
        {list.length > 0 ? <div className="sfpic-list">{list.map((p, i) => (
          <div key={`${p.u}-${i}`} className="sfpic-row">
            <div className={`sfpic-th h-${p.ai ? 'raw' : p.how}`}><img src={p.ai ? p.u : p.u} alt="" loading="lazy" /><span>{i + 1}{p.ai ? ' · ИИ' : p.shot ? ' · 📱' : ''}</span></div>
            <div className="sfpic-opts">
              {p.ai ? <small>ИИ-картинка поста (атмосфера)</small> : <div className="sfpic-how">{(Object.keys(SF_HOW) as SfHow[]).filter((h) => h !== 'ai' || hasAi).map((h) => <button key={h} type="button" aria-pressed={p.how === h} onClick={() => set(i, { how: h })} title={SF_HOW[h][1]}>{SF_HOW[h][0]}</button>)}</div>}
              {!p.ai && <input value={p.cap || ''} maxLength={90} placeholder="✎ Подпись на картинке (по желанию), например «Наведи камеру на штрихкод»" onChange={(e) => set(i, { cap: e.target.value })} />}
            </div>
            <div className="sfpic-move"><button type="button" aria-label="Выше" disabled={i === 0} onClick={() => move(i, -1)}>↑</button><button type="button" aria-label="Ниже" disabled={i === list.length - 1} onClick={() => move(i, 1)}>↓</button><button type="button" aria-label="Убрать" onClick={() => setList((l) => l.filter((_, k) => k !== i))}>✕</button></div>
          </div>
        ))}</div> : <p className="hq-empty">Картинок нет: пост выйдет только текстом.</p>}
        <Drop onFiles={(f) => void files(f)} busy={busy} hint={`с телефона или компьютера · до ${MAX} картинок · JPG, PNG, скриншот`} />
        <label className="sfpic-lib"><input type="checkbox" checked={lib} onChange={(e) => setLib(e.target.checked)} /> Сохранить в библиотеку «📱 Экраны» (Сафир сам узнает, какой это сервис)</label>
        <div className="hq-sec"><span>Или из библиотеки</span></div>
        <div className="sfpic-chips"><button type="button" aria-pressed={!svc} onClick={() => setSvc('')}>Все {shots.length}</button>
          {SF_SVC.filter(([id]) => shots.some((z) => z.svc === id)).map(([id, n]) => <button key={id} type="button" aria-pressed={svc === id} onClick={() => setSvc(id)}>{n}{id === fit ? ' ✓' : ''}</button>)}</div>
        {shown.length ? <div className="sfpic-grid">{shown.map((z) => (
          <button key={z.id} type="button" className={`sfpic-shot${z.svc === fit ? ' fit' : ''}${used.has(z.u) ? ' on' : ''}`} disabled={used.has(z.u) || list.length >= MAX} onClick={() => add({ u: z.u, how: z.photo ? 'raw' : 'phone', shot: z.id, cap: '' })}>
            {z.svc === fit && <em>подходит</em>}<img src={z.u} alt="" loading="lazy" /><b>{z.n}</b><small>{srcName(z)}</small>
          </button>
        ))}</div> : <p className="hq-empty">Для «{sfSvcName(svc)}» экранов ещё нет. Загрузи скрин выше.</p>}
        {x.script?.need && <p className="bs-warn">Сафир просил экран: «{x.script.need}».</p>}
        {say && <p className="her"><TeamFace id="safir" size={20} />{say}</p>}
        <div className="sfpic-bar"><button type="button" className="ghost-btn" onClick={onClose}>Отмена</button><button type="button" className="pri-btn" disabled={!!busy} onClick={() => void save()}>{busy && busy.startsWith('Собираю') ? busy : 'Сохранить картинки'}</button></div>
      </div>
    </div>,
    document.body,
  );
}

/** «Сафир просит экран»: a post about a part of the app with no screen in the library. */
export function NeedStrip({ x, onOpen, reload }: { x: SfItem; onOpen: () => void; reload: () => void }) {
  const [busy, setBusy] = useState(false);
  if (!x.script?.need) return null;
  return (
    <div className="sfpic-need"><TeamFace id="safir" size={22} /><p><b>Нужен настоящий экран:</b> {x.script.need}. Сделай скрин на телефоне и добавь его, или оставь ИИ-картинку.</p>
      <div><button type="button" className="pri-btn" onClick={onOpen}>📷 Добавить экран</button><button type="button" className="ghost-btn" disabled={busy} onClick={async () => { setBusy(true); await safirOp({ act: 'noneed', id: x.id }); setBusy(false); reload(); }}>Оставить ИИ-картинку</button></div>
    </div>
  );
}

// ===== the library «📱 Экраны» =====

export function ShotsRoom({ s, reload }: { s: SafirState; reload: () => void }) {
  const [f, setF] = useState<'all' | 'need' | 'hidden'>('all');
  const [busy, setBusy] = useState('');
  const [say, setSay] = useState('');
  const [open, setOpen] = useState('');
  const [svcUp, setSvcUp] = useState('');
  const [edit, setEdit] = useState<{ n: string; svc: string }>({ n: '', svc: '' });
  const shots = sfShots(s);
  const hidden = sfHidden(s);
  const need = useMemo(() => s.items.filter((x) => x.script?.need && !['out', 'skip'].includes(x.status)), [s.items]);
  const [needFor, setNeedFor] = useState<SfItem | null>(null);
  const files = async (fl: File[], extra: Record<string, unknown> = {}) => {
    if (busy) return;
    setSay(''); setBusy(`Загружаю 1 из ${fl.length}…`);
    let personal = 0;
    let n = 0;
    const bad = await upload(fl, true, (r, k) => { n++; if (r.shot?.personal) personal++; setBusy(k + 1 < fl.length ? `Загружаю ${k + 2} из ${fl.length}, Сафир подписывает…` : 'Готово'); }, { ...(svcUp ? { svc: svcUp } : {}), ...extra });
    setBusy('');
    setSay([n ? `Добавил ${n}. Сафир сам подписал, что за сервис: проверь и поправь, если ошибся.` : '', personal ? `На ${personal} видны личные данные: лучше переснять на демо-аккаунте.` : '', bad].filter(Boolean).join(' '));
    reload();
  };
  const act = async (body: Record<string, unknown>, ok: string) => {
    setBusy('Сохраняю…');
    const r = await safirOp({ act: 'shots', ...body });
    setBusy('');
    setSay(r.error ? errOf(r) : ok);
    setOpen('');
    reload();
  };
  const robot = async () => {
    setSay(''); setBusy('Забираю экраны робота…');
    const r = await safirOp<{ done?: number; left?: number }>({ act: 'robot' });
    setBusy('');
    setSay(r.error ? `Робот пока не снимал: ${r.error}` : r.done ? `Взял ${r.done} новых экранов.${r.left ? ` Осталось ${r.left}, нажми ещё раз.` : ''}` : 'Все экраны робота уже здесь, новых нет.');
    reload();
  };
  const groups = SF_SVC.filter(([id]) => shots.some((z) => z.svc === id));
  return (
    <div className="bs-res sfpic-room">
      <p className="tiny">Настоящие экраны приложения. Сафир и Сценарист сами берут нужный, когда пост или ролик показывает, как работает сервис: ИИ никогда не рисует телефон или приложение. Экраны без личных данных: лучше снимать на демо-аккаунте.</p>
      <div className="sfpic-chips">
        <button type="button" aria-pressed={f === 'all'} onClick={() => setF('all')}>Все {shots.length}</button>
        <button type="button" aria-pressed={f === 'need'} onClick={() => setF('need')}>Нужны экраны · {need.length}</button>
        {hidden.length > 0 && <button type="button" aria-pressed={f === 'hidden'} onClick={() => setF('hidden')}>Скрытые · {hidden.length}</button>}
      </div>
      {f !== 'hidden' && <>
        <Drop onFiles={(fl) => void files(fl)} busy={busy} hint="Загрузи пачкой скриншоты с телефона: Сафир сам узнает сервис и подпишет." />
        <div className="sfpic-robot"><span>🤖 Робот сам снимает все сервисы сайта после каждой выкладки и по понедельникам, Сафир забирает новые каждое утро.{s.st.robot_at ? ` Последний снимок: ${date(s.st.robot_at)}.` : ''}</span><button type="button" className="ghost-btn" disabled={Boolean(busy)} onClick={robot}>Обновить сейчас</button></div>
        <label className="sfpic-lib">Сервис для новых: <select value={svcUp} onChange={(e) => setSvcUp(e.target.value)}><option value="">Сафир определит сам</option>{SF_SVC.map(([id, n]) => <option key={id} value={id}>{n}</option>)}</select></label>
      </>}
      {say && <p className="her"><TeamFace id="safir" size={20} />{say}</p>}
      {f === 'need' && (need.length ? need.map((x) => (
        <div key={x.id} className="sfpic-need"><TeamFace id="safir" size={22} /><p><b>{x.topic}</b><br />Нужен экран: {x.script?.need}</p>
          <div><button type="button" className="pri-btn" onClick={() => setNeedFor(x)}>📷 Добавить в пост</button><button type="button" className="ghost-btn" onClick={async () => { await safirOp({ act: 'noneed', id: x.id }); reload(); }}>Оставить ИИ-картинку</button></div></div>
      )) : <p className="hq-empty">Сейчас всем постам хватает экранов.</p>)}
      {f === 'all' && groups.map(([id, n]) => (
        <div key={id} className="sfpic-grp"><div className="hq-sec"><span>{n}</span><small>{shots.filter((z) => z.svc === id).length}</small></div>
          <div className="sfpic-grid">{shots.filter((z) => z.svc === id).map((z) => (
            <div key={z.id} className={`sfpic-shot${open === z.id ? ' on' : ''}`}>
              <button type="button" className="sfpic-open" onClick={() => { setOpen(open === z.id ? '' : z.id); setEdit({ n: z.n, svc: z.svc }); }}><img src={z.u} alt="" loading="lazy" /><b>{z.n}</b><small>{srcName(z)}{z.personal ? ' · ⚠ личные данные' : ''}</small></button>
              {open === z.id && <div className="sfpic-edit">
                <input value={edit.n} maxLength={60} onChange={(e) => setEdit({ ...edit, n: e.target.value })} aria-label="Название" />
                <select value={edit.svc} onChange={(e) => setEdit({ ...edit, svc: e.target.value })} aria-label="Сервис">{SF_SVC.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select>
                <div><button type="button" className="pri-btn" onClick={() => void act({ op: 'edit', id: z.id, n: edit.n, svc: edit.svc }, 'Сохранил.')}>Сохранить</button>
                  <button type="button" className="ghost-btn" onClick={() => { if (confirm(z.src === 'base' ? 'Скрыть встроенный экран? Его можно вернуть.' : z.src === 'robot' ? 'Удалить экран робота? Робот больше не будет его приносить. В готовых постах он останется.' : 'Удалить экран из библиотеки? В уже готовых постах он останется.')) void act({ op: 'del', id: z.id }, z.src === 'base' ? 'Скрыл.' : 'Удалил.'); }}>{z.src === 'base' ? 'Скрыть' : 'Удалить'}</button></div>
              </div>}
            </div>
          ))}</div></div>
      ))}
      {f === 'hidden' && <div className="sfpic-grid">{hidden.map((z) => <div key={z.id} className="sfpic-shot"><img src={z.u} alt="" loading="lazy" /><b>{z.n}</b><button type="button" className="ghost-btn" onClick={() => void act({ op: 'back', id: z.id }, 'Вернул.')}>Вернуть</button></div>)}</div>}
      {needFor && <PicSheet x={needFor} s={s} onClose={() => setNeedFor(null)} onSaved={reload} />}
    </div>
  );
}
