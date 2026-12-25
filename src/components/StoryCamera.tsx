// Story camera (06.12, Ильгиз): «＋» on my face opens it. Tap: a photo. Hold (or tap in «Видео»): a video up to 30 s.
// Below: «Текст» and «Достижение» go to the usual «Новая сторис» form; the gallery picks a photo or a short video.
// Without a camera (no permission, a desktop) the same buttons are shown with the gallery first.
import { useEffect, useRef, useState } from 'react';
import { Ic } from './LIcon';
import { _t } from '../i18n';
import { picBlob } from '../pic';
import { frameThumb, shrinkStoryPhoto, storyVideoFile, VIDEO_SEC, type StoryMedia } from '../stories';
import { useSec } from '../usage';

export type { StoryMedia };
export type CameraPick = { kind?: 'ach' | 'text'; media?: StoryMedia };

const HOLD_MS = 350;

function recMime(): string {
  const MR = (window as unknown as { MediaRecorder?: typeof MediaRecorder }).MediaRecorder;
  if (!MR) return '';
  for (const m of ['video/mp4;codecs=avc1,mp4a', 'video/mp4', 'video/webm;codecs=vp8,opus', 'video/webm']) if (MR.isTypeSupported?.(m)) return m;
  return '';
}

export function StoryCamera({ onClose, onPick }: { onClose: () => void; onPick: (x: CameraPick) => void }) {
  useSec('stories');
  const vRef = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const rec = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const downAt = useRef(0);
  const holdT = useRef<number | undefined>(undefined);
  const stopT = useRef<number | undefined>(undefined);
  const fileRef = useRef<HTMLInputElement>(null);
  const [mode, setMode] = useState<'photo' | 'video'>('photo');
  const [front, setFront] = useState(false);
  const [state, setState] = useState<'wait' | 'on' | 'none'>('wait');
  const [recording, setRecording] = useState(false);
  const [sec, setSec] = useState(0);
  const [err, setErr] = useState('');
  const [opening, setBusy] = useState(false);
  const picked = useRef(false);
  const [prep, setPrep] = useState<number | null>(null);
  const busy = opening || prep != null;
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  // back button closes
  const cb = useRef(onClose); cb.current = onClose;
  useEffect(() => {
    history.pushState({ lmCam: 1 }, '');
    const f = (e: Event) => { e.stopImmediatePropagation(); cb.current(); };
    window.addEventListener('popstate', f, true);
    return () => window.removeEventListener('popstate', f, true);
  }, []);
  const close = () => history.back();
  // leave the camera, then hand over what was made (the form opens over the list)
  const pick = (x: CameraPick) => { if (picked.current) return; picked.current = true; stopAll(); history.back(); setTimeout(() => onPick(x), 60); };

  const stopAll = () => { stream.current?.getTracks().forEach((t) => t.stop()); stream.current = null; };
  useEffect(() => {
    let alive = true;
    setState('wait');
    stopAll();
    const md = navigator.mediaDevices;
    if (!md?.getUserMedia) { setState('none'); return; }
    const video = { facingMode: front ? 'user' : 'environment', width: { ideal: 720 }, height: { ideal: 1280 } };
    md.getUserMedia({ video, audio: true }).catch(() => md.getUserMedia({ video, audio: false }))
      .then((s) => {
        if (!alive) { s.getTracks().forEach((t) => t.stop()); return; }
        stream.current = s;
        const v = vRef.current; if (v) { v.srcObject = s; v.play().catch(() => {}); }
        setState('on');
      }, () => { if (alive) setState('none'); });
    return () => { alive = false; };
  }, [front]);
  useEffect(() => () => { clearTimeout(holdT.current); clearTimeout(stopT.current); try { rec.current?.state === 'recording' && rec.current.stop(); } catch { /* */ } stopAll(); }, []);

  const snap = async () => {
    const v = vRef.current; if (!v || !v.videoWidth) return;
    const k = Math.min(1, 1280 / Math.max(v.videoWidth, v.videoHeight));
    const c = document.createElement('canvas');
    c.width = Math.round(v.videoWidth * k); c.height = Math.round(v.videoHeight * k);
    const g = c.getContext('2d')!;
    if (front) { g.translate(c.width, 0); g.scale(-1, 1); }
    g.drawImage(v, 0, 0, c.width, c.height);
    const blob = await picBlob(c, 0.8).catch(() => null);
    if (!blob) { setErr(_t('Не получилось сделать фото.')); return; }
    pick({ media: { kind: 'photo', blob, mime: blob.type, url: URL.createObjectURL(blob), w: c.width, h: c.height, thumb: frameThumb(v) } });
  };

  const startRec = () => {
    const s = stream.current, v = vRef.current;
    const mime = recMime();
    if (!s || !v || !mime) { setErr(_t('Этот телефон не умеет снимать видео здесь. Выбери видео из галереи.')); return; }
    try {
      const r = new MediaRecorder(s, { mimeType: mime, videoBitsPerSecond: 900_000, audioBitsPerSecond: 64_000 });
      chunks.current = [];
      const thumb = frameThumb(v), w = v.videoWidth, h = v.videoHeight, t0 = Date.now();
      r.ondataavailable = (e) => { if (e.data.size) chunks.current.push(e.data); };
      r.onstop = () => {
        setRecording(false);
        const len = Math.min(VIDEO_SEC, Math.round((Date.now() - t0) / 1000));
        const blob = new Blob(chunks.current, { type: mime.split(';')[0] });
        if (len < 1 || blob.size < 1000) { setErr(_t('Слишком коротко. Держи кнопку подольше.')); return; }
        // as from the gallery: MP4 that every phone plays and that starts before it is whole
        setPrep(0);
        void storyVideoFile(new File([blob], 'story', { type: blob.type }), setPrep).catch(() => 'bad' as const).then((s) => {
          setPrep(null);
          if (alive.current) pick({ media: typeof s !== 'string' ? { ...s, sec: Math.min(VIDEO_SEC, s.sec || len) } : { kind: 'video', blob, mime: mime.split(';')[0], url: URL.createObjectURL(blob), w, h, thumb, sec: Math.max(1, len) } });
        });
      };
      r.start(500);
      rec.current = r;
      setRecording(true); setSec(0); setErr('');
      stopT.current = window.setTimeout(() => stopRec(), VIDEO_SEC * 1000);
    } catch { setErr(_t('Не получилось начать запись.')); }
  };
  const stopRec = () => { clearTimeout(stopT.current); try { if (rec.current?.state === 'recording') rec.current.stop(); } catch { /* */ } };
  useEffect(() => {
    if (!recording) return;
    const t0 = Date.now();
    const id = window.setInterval(() => setSec(Math.min(VIDEO_SEC, Math.floor((Date.now() - t0) / 1000))), 250);
    return () => clearInterval(id);
  }, [recording]);

  // the shutter: tap = photo (or start/stop in «Видео»), hold = video while held
  const down = () => {
    if (state !== 'on' || busy) return;
    if (recording) return;
    downAt.current = Date.now();
    if (mode === 'photo') holdT.current = window.setTimeout(() => { holdT.current = undefined; startRec(); }, HOLD_MS);
  };
  const up = () => {
    if (state !== 'on' || busy) return;
    if (mode === 'photo') {
      if (holdT.current !== undefined) { clearTimeout(holdT.current); holdT.current = undefined; snap(); }
      else if (recording) stopRec();
      return;
    }
    if (recording) stopRec(); else startRec();
  };

  const gallery = async (f: File) => {
    setBusy(true); setErr('');
    try {
      if (f.type.startsWith('video/')) {
        setPrep(0);
        const r = await storyVideoFile(f, setPrep).finally(() => setPrep(null));
        if (!alive.current) return;
        if (r === 'long') setErr(_t('Видео длиннее 30 секунд. Сними короткое прямо здесь.'));
        else if (r === 'big') setErr(_t('Этот телефон не смог уменьшить видео. Сними короткое прямо здесь.'));
        else if (r === 'bad') setErr(_t('Не получилось открыть видео.'));
        else pick({ media: r });
      } else pick({ media: await shrinkStoryPhoto(f) });
    } catch { setErr(_t('Не получилось открыть файл.')); }
    setBusy(false);
  };

  const left = VIDEO_SEC - sec;
  return (
    <div className="sc-cam" role="dialog" aria-label={_t('Камера для сторис')}>
      <video ref={vRef} className={`sc-v${front ? ' mirror' : ''}`} playsInline muted autoPlay />
      {state !== 'on' && (
        <div className="sc-none">
          {state === 'wait' ? <p>{_t('Включаю камеру…')}</p> : <>
            <span><Ic e="camera" /></span>
            <p>{_t('Камера недоступна. Разреши её в настройках браузера или выбери фото и видео из галереи.')}</p>
            <button type="button" className="pri-btn" onClick={() => fileRef.current?.click()}>{_t('Выбрать из галереи')}</button>
          </>}
        </div>
      )}
      <div className="sc-top">
        <button type="button" aria-label={_t('Закрыть')} onClick={close}><Ic e="✕" /></button>
        {recording ? <span className="sc-timer">● 0:{String(sec).padStart(2, '0')} / 0:{VIDEO_SEC}</span> : <span className="sc-hint">{mode === 'photo' ? _t('Нажми: фото · держи: видео') : _tVideo()}</span>}
        <span />
      </div>
      <div className="sc-bot">
        {err && <p className="sc-err">{err}</p>}
        {prep != null && <p className="sc-left" role="status">{_t('Готовлю видео… {0}%', Math.round(prep * 100))}</p>}
        {recording && left <= 5 && <p className="sc-left">{_t('Осталось {0} с', left)}</p>}
        <div className="sc-shut">
          <button type="button" className="sc-gal" aria-label={_t('Из галереи')} disabled={busy || recording} onClick={() => fileRef.current?.click()}><Ic e="gallery" /></button>
          <button type="button" className={`sc-btn${recording ? ' rec' : ''}${mode === 'video' ? ' vid' : ''}`} aria-label={recording ? _t('Остановить') : mode === 'photo' ? _t('Сделать фото') : _t('Снять видео')}
            disabled={state !== 'on' || busy}
            onPointerDown={down} onPointerUp={up} onPointerCancel={() => { clearTimeout(holdT.current); holdT.current = undefined; if (recording) stopRec(); }}
            onContextMenu={(e) => e.preventDefault()}
            style={{ ['--p' as string]: `${(sec / VIDEO_SEC) * 360}deg` }}>
            <i />
          </button>
          <button type="button" className="sc-flip" aria-label={_t('Сменить камеру')} disabled={recording || state === 'none'} onClick={() => setFront((x) => !x)}>⟲</button>
        </div>
        <div className="sc-modes" role="tablist">
          <button type="button" role="tab" onClick={() => pick({ kind: 'text' })}>{_t('Текст')}</button>
          <button type="button" role="tab" aria-selected={mode === 'photo'} disabled={recording} onClick={() => setMode('photo')}>{_t('Фото')}</button>
          <button type="button" role="tab" aria-selected={mode === 'video'} disabled={recording} onClick={() => setMode('video')}>{_t('Видео')}</button>
          <button type="button" role="tab" onClick={() => pick({ kind: 'ach' })}>{_t('Достижение')}</button>
        </div>
        <p className="sc-foot">{_t('Видео до 30 секунд · видят только твои круги 24 часа')}</p>
      </div>
      <input ref={fileRef} type="file" accept="image/*,video/*" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) gallery(f); }} />
    </div>
  );
}

const _tVideo = () => _t('Нажми, чтобы начать и остановить');
