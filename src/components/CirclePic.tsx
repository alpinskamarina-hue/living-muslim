// The picture of a circle: three ready ones for its name, the whole collection, one's own photo, and drawing for the name
// (28.12.2026, mockup /mnt/project-files/circle-photo/mockup.png). Data: src/circlePic.ts, the collection: src/circlePics.ts.
import { useEffect, useMemo, useRef, useState, type ChangeEvent, type CSSProperties, type PointerEvent as PE } from 'react';
import { createPortal } from 'react-dom';
import { cloudMe, kindOf, signupName, suffixOf, type CircleKind } from '../cloud';
import { drawPics, picSrc, setCirclePic, takenPics, useCirclePic, usePicsReady, type Pic } from '../circlePic';
import { libPic, searchPics, suggestPics, type PicGroup } from '../circlePics';
import { _t, isEn } from '../i18n';
import { useLayer } from '../layer';
import { picUrl } from '../pic';
import { Ic } from './LIcon';

const nameOf = (pic: Pic) => { const p = libPic(pic); return p ? (isEn ? p.en : p.ru) : _t("Своя картинка"); };

/** The round face of a circle wherever circles are shown: its picture, or the icon of its kind. */
export function CircleFace({ code, pic, kind, cls, style, lead }: { code?: string; pic?: Pic; kind?: CircleKind; cls: string; style?: CSSProperties; lead?: string }) {
  const mine = useCirclePic(pic === undefined ? code : undefined);
  const p = pic ?? mine;
  return <span className={`${cls}${p ? ' cpic-has' : ''}`} style={p ? undefined : style}>{p ? <img src={picSrc(p)} alt="" draggable={false} /> : <Ic e={kindOf(kind)?.ic ?? '👥'} cls={lead} />}</span>;
}

/** «Картинка круга» in the form of a new circle. */
export function PicBlock({ kind, title, own, pic, setPic, name }: { kind: CircleKind; title: string; own: string; pic: Pic; setPic: (p: Pic, byHand: boolean) => void; name: string }) {
  const [taken] = useState(takenPics);
  const [hand, setHand] = useState(false);
  const three = useMemo(() => suggestPics(kind, own, taken), [kind, own, taken]);
  const first = three[0];
  // the first one stands by itself, and follows the name until a picture is chosen by hand
  useEffect(() => { if (!hand) setPic(first, false); }, [first, hand]); // eslint-disable-line react-hooks/exhaustive-deps
  const pick = (p: Pic) => { setHand(true); setPic(p, true); };
  const [open, setOpen] = useState<Start | null>(null);
  const file = useRef<HTMLInputElement>(null);
  return (
    <div className="cpic-block">
      <div className="cinv-lbl">{_t("Картинка круга")}</div>
      <div className="cpic-card">
        {pic && <img className="cpic-big" src={picSrc(pic)} alt={nameOf(pic)} />}
        <div className="cpic-three" role="group" aria-label={_t("Картинка круга")}>{three.map((p) => <PicBtn key={p} pic={p} on={p === pic} onClick={() => pick(p)} />)}</div>
      </div>
      <div className="cpic-two">
        <button type="button" onClick={() => file.current?.click()}><Ic e="camera" />{_t("Своё фото")}</button>
        <button type="button" onClick={() => setOpen({ at: 'lib' })}><Ic e="search" />{_t("Ещё картинки")}</button>
      </div>
      <PickFile r={file} onFile={(f) => setOpen({ at: 'photo', file: f })} />
      {open && <PicStudio start={open} kind={kind} title={title} own={own} name={name} now={pic} onClose={() => setOpen(null)} onPick={(p) => { pick(p); setOpen(null); }} />}
    </div>
  );
}

function PicBtn({ pic, on, onClick }: { pic: Pic; on: boolean; onClick: () => void }) {
  return <button type="button" className="cpic-b" aria-pressed={on} aria-label={nameOf(pic)} onClick={onClick}><img src={picSrc(pic)} alt="" loading="lazy" />{on && <i><Ic e="check" /></i>}</button>;
}

function PickFile({ r, onFile }: { r: React.RefObject<HTMLInputElement>; onFile: (f: File) => void }) {
  return <input ref={r} type="file" accept="image/*" hidden onChange={(e: ChangeEvent<HTMLInputElement>) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onFile(f); }} />;
}

/** In «Данные круга»: the big face; for the one who made the circle, a camera on it and a sheet with what can be done. */
export function PicOwner({ code, kind, title, isOwner }: { code: string; kind?: CircleKind; title: string; isOwner: boolean }) {
  const on = usePicsReady();
  const pic = useCirclePic(code);
  const [menu, setMenu] = useState(false);
  const [open, setOpen] = useState<Start | null>(null);
  const [err, setErr] = useState('');
  const file = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!menu) return;
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenu(false); };
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [menu]);
  const face = <CircleFace code={code} kind={kind} cls="wa-bigav" />;
  if (!on || !isOwner) return face;
  const save = async (p: Pic) => {
    setErr('');
    const r = await setCirclePic(code, p);
    if (r !== 'ok') setErr(r === 'auth' ? _t("Картинку меняет только хозяин круга.") : _t("Не получилось сохранить картинку. Проверь интернет и попробуй ещё раз."));
  };
  const go = (s: Start) => { setMenu(false); setOpen(s); };
  const k = kind ?? 'other', own = suffixOf(title, kind);
  return (
    <>
      <button type="button" className="cpic-edit" aria-label={_t("Изменить картинку круга")} onClick={() => setMenu(true)}>{face}<i><Ic e="camera" /></i></button>
      {err && <small className="cpic-err" role="alert">{err}</small>}
      <PickFile r={file} onFile={(f) => go({ at: 'photo', file: f })} />
      {menu && createPortal(
        <>
          <div className="dim nkt-dim" onClick={() => setMenu(false)} />
          <div className="sheet nkt-sheet cpic-menu" role="dialog" aria-modal="true" aria-label={_t("Картинка круга")}>
            <span className="em-grab" aria-hidden="true" />
            <h3>{_t("Картинка круга")}</h3>
            <button type="button" onClick={() => go({ at: 'lib' })}><Ic e="search" />{_t("Выбрать картинку")}</button>
            <button type="button" onClick={() => file.current?.click()}><Ic e="camera" />{_t("Своё фото")}</button>
            <button type="button" onClick={() => go({ at: 'draw' })}><Ic e="edit" />{_t("Нарисовать под название")}</button>
            {pic && <button type="button" className="dimmed" onClick={() => { setMenu(false); void save(''); }}><Ic e={kindOf(kind)?.ic ?? '👥'} />{_t("Вернуть значок")}</button>}
          </div>
        </>, document.body)}
      {open && <PicStudio start={open} kind={k} title={title} own={own} name={cloudMe()?.name ?? ''} now={pic} onClose={() => setOpen(null)} onPick={(p) => { setOpen(null); void save(p); }} />}
    </>
  );
}

// ---------- the full screen: collection, drawing, one's own photo ----------
interface Start { at: 'lib' | 'draw' | 'photo'; file?: File }
const GROUPS: [PicGroup, string][] = [
  ['faith', _t("Вера")], ['home', _t("Дом")], ['sport', _t("Спорт")], ['biz', isEn ? 'Work' : 'Дело'], ['study', _t("Учёба")], ['food', _t("Еда")], ['road', _t("Дорога")], ['nature', _t("Природа")], ['her', _t("Для сестёр")],
];
const DRAW_ERR: Record<string, string> = {
  limit: _t("На сегодня всё: рисовать можно 3 раза в день. Завтра снова."),
  busy: _t("Сегодня уже много рисовали. Попробуй завтра или выбери из готовых."),
  words: _t("Под это название нарисовать не получится. Выбери из готовых."),
  error: _t("Не получилось нарисовать. Проверь интернет и попробуй ещё раз."),
};

function PicStudio({ start, kind, title, own, name, now, onPick, onClose }: { start: Start; kind: CircleKind; title: string; own: string; name: string; now: Pic; onPick: (p: Pic) => void; onClose: () => void }) {
  const [photo, setPhoto] = useState<File | null>(start.file ?? null);
  const [sel, setSel] = useState<Pic>(now);
  const [q, setQ] = useState('');
  const [g, setG] = useState<'' | PicGroup>('');
  const [drawn, setDrawn] = useState<Pic[]>([]);
  const [drawing, setDrawing] = useState(false);
  const [err, setErr] = useState('');
  const file = useRef<HTMLInputElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const word = (own || title).trim();

  useLayer(true, onClose); // the phone's «Back» closes this screen, not the circle
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') history.back(); };
    document.addEventListener('keydown', esc);
    box.current?.focus();
    return () => document.removeEventListener('keydown', esc);
  }, []);

  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const draw = async () => {
    if (drawing) return;
    setDrawing(true); setErr('');
    box.current?.scrollTo({ top: 0, behavior: 'smooth' });
    const r = await drawPics(name.trim() || signupName(), title, kind);
    if (!alive.current) return;
    setDrawing(false);
    if (typeof r === 'string') { setErr(DRAW_ERR[r]); return; }
    setDrawn((d) => [...r, ...d]); setSel(r[0]);
  };
  const asked = useRef(false);
  useEffect(() => { if (start.at === 'draw' && !asked.current) { asked.current = true; void draw(); } }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const list = useMemo(() => {
    if (q.trim()) return searchPics(q).map((p) => `lib:${p.id}`);
    if (g) return searchPics('').filter((p) => p.g === g).map((p) => `lib:${p.id}`);
    return suggestPics(kind, own, [], 200).concat(searchPics('').map((p) => `lib:${p.id}`)).filter((x, i, a) => a.indexOf(x) === i);
  }, [q, g, kind, own]);

  return createPortal(
    <div ref={box} tabIndex={-1} className="cpic-full" role="dialog" aria-modal="true" aria-label={photo ? _t("Своё фото") : _t("Картинка круга")}>
      <div className="cpic-in">
        <div className="wa-ibar"><button type="button" aria-label={_t("Назад")} onClick={() => history.back()}><Ic e="←" /></button><b>{photo ? _t("Своё фото") : _t("Картинка круга")}</b></div>
        <PickFile r={file} onFile={setPhoto} />
        {photo ? <Crop key={`${photo.name}${photo.size}${photo.lastModified}`} file={photo} title={title} onDone={onPick} onOther={() => file.current?.click()} /> : (
          <>
            <label className="cpic-search"><Ic e="search" /><input value={q} type="search" enterKeyHint="search" placeholder={_t("Поиск: машина, чай, книга")} aria-label={_t("Поиск картинки")} onChange={(e) => setQ(e.target.value)} /></label>
            {!q.trim() && (
              <div className="wa-filt cpic-chips">
                <button type="button" aria-pressed={!g} onClick={() => setG('')}>{_t("Под название")}</button>
                {GROUPS.map(([id, l]) => <button key={id} type="button" aria-pressed={g === id} onClick={() => setG(id)}>{l}</button>)}
              </div>
            )}
            {err && <div className="warn" role="alert">{err}</div>}
            {(drawing || drawn.length > 0) && (
              <div className="cpic-new">
                <b role="status">{drawing ? _t("Рисую три картинки, это полминуты…") : _t("Нарисовано для твоего круга")}</b>
                <div className="cpic-grid">
                  {drawing && [0, 1, 2].map((i) => <span key={i} className="cpic-wait" />)}
                  {drawn.map((p) => <PicBtn key={p} pic={p} on={p === sel} onClick={() => setSel(p)} />)}
                </div>
              </div>
            )}
            {!drawing && word.length > 1 && (
              <button type="button" className="cpic-draw" onClick={draw}>
                <i><Ic e="edit" /></i><span><b>{drawn.length ? _t("Нарисовать ещё три") : _t("Нарисовать под «{0}»", word)}</b><small>{_t("3 новые картинки, только для твоего круга")}</small></span>
              </button>
            )}
            {list.length ? <div className="cpic-grid">{list.map((p) => <PicBtn key={p} pic={p} on={p === sel} onClick={() => setSel(p)} />)}</div>
              : <p className="cpic-none">{_t("Такой картинки нет. Попробуй другое слово, своё фото или «Нарисовать».")}</p>}
            <div className="cpic-foot"><button type="button" className="pri-btn big-btn" disabled={!sel} onClick={() => onPick(sel)}>{_t("Выбрать")}</button></div>
          </>
        )}
      </div>
    </div>, document.body);
}

const OUT = 256;
/** The ring's width as a part of the stage. */
const RING = 0.84;
/** Move and zoom a photo under the ring; what is inside the ring becomes the picture. */
function Crop({ file, title, onDone, onOther }: { file: File; title: string; onDone: (p: Pic) => void; onOther: () => void }) {
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [bad, setBad] = useState(false);
  const [v, setV] = useState({ x: 0, y: 0, z: 1 }); // x, y: the photo's centre from the ring's centre, in ring widths; z: 1 = the photo just covers the ring
  const [small, setSmall] = useState('');
  const stage = useRef<HTMLDivElement>(null);
  const pts = useRef(new Map<number, { x: number; y: number }>());

  useEffect(() => {
    const url = URL.createObjectURL(file);
    const i = new Image();
    i.onload = () => setImg(i);
    i.onerror = () => setBad(true);
    i.src = url;
    return () => URL.revokeObjectURL(url);
  }, [file]);

  // the photo's sides in ring widths at zoom 1
  const w = img ? Math.max(1, img.naturalWidth / img.naturalHeight) : 1;
  const h = img ? Math.max(1, img.naturalHeight / img.naturalWidth) : 1;
  const hold = (n: typeof v) => {
    const z = Math.min(6, Math.max(1, n.z)), mx = (w * z - 1) / 2, my = (h * z - 1) / 2;
    return { z, x: Math.min(mx, Math.max(-mx, n.x)), y: Math.min(my, Math.max(-my, n.y)) };
  };
  const zoom = (k: number, cx = 0, cy = 0) => setV((o) => { const z = Math.min(6, Math.max(1, o.z * k)), r = z / o.z; return hold({ z, x: cx - (cx - o.x) * r, y: cy - (cy - o.y) * r }); });

  const ring = () => { const b = stage.current!.getBoundingClientRect(); return { d: b.width * RING, cx: b.left + b.width / 2, cy: b.top + b.height / 2 }; };
  const down = (e: PE) => { e.currentTarget.setPointerCapture(e.pointerId); pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); };
  const move = (e: PE) => {
    const m = pts.current, was = m.get(e.pointerId);
    if (!was) return;
    const { d, cx, cy } = ring();
    const other = [...m].find(([id]) => id !== e.pointerId)?.[1];
    m.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const dx = (e.clientX - was.x) / d, dy = (e.clientY - was.y) / d;
    if (!other) { setV((o) => hold({ ...o, x: o.x + dx, y: o.y + dy })); return; }
    const a = Math.hypot(was.x - other.x, was.y - other.y), b = Math.hypot(e.clientX - other.x, e.clientY - other.y);
    setV((o) => hold({ ...o, x: o.x + dx / 2, y: o.y + dy / 2 }));
    if (a > 10) zoom(b / a, ((e.clientX + other.x) / 2 - cx) / d, ((e.clientY + other.y) / 2 - cy) / d);
  };
  const up = (e: PE) => { pts.current.delete(e.pointerId); };

  const cut = () => {
    const c = document.createElement('canvas');
    c.width = c.height = OUT;
    const x = c.getContext('2d')!;
    x.fillStyle = '#fff'; x.fillRect(0, 0, OUT, OUT); // a logo with a transparent background
    x.imageSmoothingQuality = 'high';
    x.drawImage(img!, (0.5 + v.x - (w * v.z) / 2) * OUT, (0.5 + v.y - (h * v.z) / 2) * OUT, w * v.z * OUT, h * v.z * OUT);
    let d = '';
    for (const q of [0.82, 0.68, 0.5, 0.35]) { d = picUrl(c, q); if (d.length < 80_000) break; }
    return d;
  };
  useEffect(() => { if (!img) return; const t = setTimeout(() => setSmall(cut()), 120); return () => clearTimeout(t); }, [img, v]); // eslint-disable-line react-hooks/exhaustive-deps

  if (bad) return <><div className="warn" role="alert">{_t("Это фото не открывается. Выбери другое.")}</div><div className="cpic-foot"><button type="button" className="pri-btn big-btn" onClick={onOther}>{_t("Выбрать другое фото")}</button></div></>;
  return (
    <>
      <div ref={stage} className="cpic-stage" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onWheel={(e) => zoom(e.deltaY < 0 ? 1.08 : 1 / 1.08)}>
        {img && <img src={img.src} alt="" draggable={false} style={{ width: `${w * v.z * RING * 100}%`, height: `${h * v.z * RING * 100}%`, left: `${(0.5 + (v.x - (w * v.z) / 2) * RING) * 100}%`, top: `${(0.5 + (v.y - (h * v.z) / 2) * RING) * 100}%` }} />}
        <span className="cpic-ring" aria-hidden="true" />
      </div>
      <input className="cpic-zoom" type="range" min={1} max={6} step={0.01} value={v.z} aria-label={_t("Увеличить фото")} onChange={(e) => zoom(Number(e.target.value) / v.z)} />
      <p className="cpic-hint">{_t("Двигай и увеличивай двумя пальцами. В круг попадёт то, что внутри кольца.")}</p>
      <div className="cinv-lbl">{_t("Так увидят в списке")}</div>
      <div className="cpic-row"><span className="wa-av cpic-has">{small && <img src={small} alt="" />}</span><span><b>{title}</b><small>{_t("Сообщений пока нет")}</small></span></div>
      <div className="cpic-foot">
        <button type="button" className="pri-btn big-btn" disabled={!img} onClick={() => onDone(cut())}>{_t("Готово")}</button>
        <button type="button" className="link-btn" onClick={onOther}>{_t("Выбрать другое фото")}</button>
      </div>
    </>
  );
}
