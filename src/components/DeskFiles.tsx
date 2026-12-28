import { useEffect, useRef, useState } from 'react';
import { deskBlob, deskKey, type DeskMsg } from '../desk';
import { playVoice, unlock } from '../voicePlay';
import { Ic } from './LIcon';
import { mb } from './Prog';
import { clockOf } from './recorder';

// Voice messages, photos and documents in the chat of Ильгиз and a person of the team (26.12.2026, supabase/desk-files.sql).

type AttMsg = Pick<DeskMsg, 'id' | 'idea' | 'att'>;

/** The speed is the same for all voice messages until the page is closed. */
let speed = 1;

export function DeskVoice({ m }: { m: AttMsg }) {
  const [st, setSt] = useState<'idle' | 'load' | 'play'>('idle');
  const [pos, setPos] = useState(0);
  const [bad, setBad] = useState('');
  const [rate, setRate] = useState(speed);
  const a = useRef<HTMLAudioElement | null>(null);
  const total = m.att?.sec || 1;
  const bars = m.att?.bars?.length ? m.att.bars : Array.from({ length: 28 }, (_, i) => 3 + ((m.id * 7 + i * 13) % 6));
  useEffect(() => () => { const el = a.current; a.current = null; el?.pause(); }, []);
  useEffect(() => {
    // only one plays at a time
    const stop = (e: Event) => { if ((e as CustomEvent).detail !== `desk${deskKey(m)}` && a.current && !a.current.paused) { a.current.pause(); setSt('idle'); } };
    window.addEventListener('lm-voice', stop);
    return () => window.removeEventListener('lm-voice', stop);
  }, [m.id]);
  const toggle = async () => {
    if (st === 'load') return;
    if (st === 'play') { a.current?.pause(); setSt('idle'); return; }
    setBad('');
    window.dispatchEvent(new CustomEvent('lm-voice', { detail: `desk${deskKey(m)}` }));
    if (a.current) { try { await a.current.play(); setSt('play'); } catch { a.current = null; setSt('idle'); } return; }
    setSt('load');
    const el = new Audio();
    a.current = el;
    unlock(el); // inside the tap, before anything is awaited
    const alive = () => a.current === el;
    const blob = await deskBlob(m);
    if (!alive()) return;
    const ok = blob ? await playVoice(el, blob, alive) : false;
    if (!alive()) return;
    if (!ok) { a.current = null; el.pause(); setSt('idle'); setBad(blob ? 'Это устройство не смогло проиграть запись.' : 'Не загрузилось. Нажми ещё раз.'); return; }
    el.playbackRate = speed;
    const at = () => setPos(Math.min(1, el.currentTime / (el.duration && isFinite(el.duration) ? el.duration : total)));
    el.ontimeupdate = at;
    el.onended = () => { setSt('idle'); setPos(0); };
    if (el.ended) { setSt('idle'); setPos(0); return; }
    at(); setSt(el.paused ? 'idle' : 'play');
  };
  const seek = (e: React.MouseEvent<HTMLElement>) => {
    const el = a.current;
    if (!el || st === 'load') return;
    const b = e.currentTarget.getBoundingClientRect(), f = Math.max(0, Math.min(0.99, (e.clientX - b.left) / b.width));
    el.currentTime = f * (el.duration && isFinite(el.duration) ? el.duration : total); setPos(f);
  };
  const faster = () => { speed = speed === 1 ? 1.5 : speed === 1.5 ? 2 : 1; setRate(speed); if (a.current) a.current.playbackRate = speed; };
  return (
    <>
      <span className="dsk-voice">
        <button type="button" className="dsk-play" onClick={toggle} aria-label={st === 'play' ? 'Пауза' : 'Слушать'}>{st === 'play' ? '❚❚' : st === 'load' ? '…' : '▶'}</button>
        <span className="dsk-wave" aria-hidden="true" onClick={seek}>{bars.map((b, i) => <i key={i} className={i / bars.length < pos ? 'on' : ''} style={{ height: `${4 + b * 2.2}px` }} />)}</span>
        <small>{clockOf(pos > 0 ? pos * total : total)}</small>
        {st === 'play' && <button type="button" className="dsk-rate" onClick={faster} aria-label="Скорость">{String(rate).replace('.', ',')}×</button>}
      </span>
      {bad && <small role="status">{bad}</small>}
    </>
  );
}

function save(url: string, name: string) {
  const l = document.createElement('a');
  l.href = url; l.download = name; l.rel = 'noopener';
  document.body.appendChild(l); l.click(); l.remove();
}

export function DeskPhoto({ m }: { m: AttMsg }) {
  const f = m.att!;
  const [url, setUrl] = useState('');
  const [bad, setBad] = useState(false);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLButtonElement>(null);
  const made = useRef('');
  const load = () => { setBad(false); void deskBlob(m).then((b) => { if (!b) { setBad(true); return; } if (!made.current) made.current = URL.createObjectURL(b); setUrl(made.current); }); };
  useEffect(() => {
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); load(); } }, { rootMargin: '300px' });
    if (box.current) io.observe(box.current);
    return () => { io.disconnect(); if (made.current) { URL.revokeObjectURL(made.current); made.current = ''; } };
  }, [m.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!open) return undefined;
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [open]);
  return (
    <>
      <button type="button" ref={box} className="dsk-photo" aria-label="Открыть фото" style={{ aspectRatio: f.w && f.h ? `${f.w} / ${f.h}` : '4 / 3', backgroundImage: f.thumb ? `url(${f.thumb})` : undefined }} onClick={() => (url ? setOpen(true) : load())}>
        {url && <img src={url} alt={f.cap || 'Фото'} />}{bad && <small>Не загрузилось, нажми ещё раз</small>}
      </button>
      {open && <div className="dsk-view" role="dialog" aria-modal="true" aria-label="Фото" onClick={() => setOpen(false)}>
        <img src={url} alt={f.cap || 'Фото'} />
        <span><button type="button" className="dsk-btn" onClick={(e) => { e.stopPropagation(); save(url, f.name || 'photo.jpg'); }}>Скачать</button><button type="button" className="dsk-btn">Закрыть</button></span>
      </div>}
    </>
  );
}

const kindOf = (n: string) => (/\.([a-z0-9]{1,5})$/i.exec(n)?.[1] ?? 'файл').toUpperCase();
export function DeskDoc({ m }: { m: AttMsg }) {
  const f = m.att!;
  const [got, setGot] = useState<number | null>(null);
  const [bad, setBad] = useState(false);
  const open = async () => {
    if (got !== null) return;
    setGot(0); setBad(false);
    const b = await deskBlob(m, { down: setGot, expect: f.size * 1.35 });
    setGot(null);
    if (!b) { setBad(true); return; }
    const url = URL.createObjectURL(b);
    save(url, f.name || 'file');
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  };
  return (
    <button type="button" className="dsk-doc" onClick={open}>
      <i aria-hidden="true">{kindOf(f.name)}</i>
      <span><b>{f.name || 'Файл'}</b><small>{bad ? 'Не загрузилось, нажми ещё раз' : got !== null ? `скачиваю, ${Math.round(Math.min(1, got) * 100)}%` : `${mb(f.size)} · скачать`}</small></span>
    </button>
  );
}

/** Files chosen but not sent yet. */
export function Picked({ files, drop }: { files: File[]; drop: (i: number) => void }) {
  return <div className="dsk-picked">{files.map((f, i) => <span key={`${f.name}${i}`}><Ic e="clip" /><b>{f.name}</b><small>{mb(f.size)}</small><button type="button" aria-label={`Убрать ${f.name}`} onClick={() => drop(i)}>✕</button></span>)}</div>;
}
