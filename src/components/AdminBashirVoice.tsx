// Башир: the owner says his own opinion and it becomes the reply (31.12.2026, mockup /mnt/project-files/reddit/voice approved).
// The server only removes stumbles and translates (api/_bashir_voice.js); he posts it himself.
import { useState } from 'react';
import { bashirOp, type BsItem, type BsMine } from '../bashir';
import { hush } from '../speech';
import { mmss, useRec } from '../voiceRec';
import { AiWork } from './Prog';

const MAX_SEC = 120;
const HINTS = ['Было ли такое у тебя самого?', 'Что тебе тогда помогло?', 'Что пожелаешь этому человеку?'];
const ERR: Record<string, string> = {
  short: 'Слишком коротко. Скажи хотя бы пару предложений.', long: 'Получилось слишком длинно. Скажи короче, до минуты.', unusable: 'Не расслышал. Попробуй ещё раз, ближе к микрофону.',
  stt_off: 'Расшифровка голоса сейчас не работает. Напиши текстом.', stt: 'Не получилось расшифровать. Попробуй ещё раз или напиши текстом.', none: 'Этот вопрос уже отмечен. Обнови страницу.',
};

/** Record or type. own: he corrects the words that are there already. */
export function OwnVoice({ x, own, onSaved }: { x: BsItem; own?: BsMine | null; onSaved: () => void }) {
  const [type, setType] = useState(Boolean(own));
  const [text, setText] = useState(own?.said ?? '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const send = async (body: Record<string, unknown>) => {
    setBusy(true); setErr('');
    const r = await bashirOp<{ item?: unknown }>({ act: 'voice', id: x.id, ...body }).catch(() => ({ error: 'net', item: undefined }));
    setBusy(false);
    if (r.item) onSaved(); else setErr(ERR[r.error ?? ''] ?? 'Не получилось. Проверь интернет и попробуй ещё раз.');
  };
  const rec = useRec(MAX_SEC, (audio, mime) => void send({ audio, mime }));
  const start = () => { hush(); setErr(''); void rec.start(); };
  const hints = x.stats?.hints?.length ? x.stats.hints : HINTS;
  if (busy) return <div className="bs-own"><AiWork steps={['Получил твои слова', 'Убираю запинки и перевожу']} now={1} typical="обычно до 30 с" /></div>;
  return (
    <div className="bs-own">
      {!own && <><p className="av-h">О чём можно сказать</p><ol className="av-hints">{hints.map((h) => <li key={h}>{h}</li>)}</ol></>}
      {type ? <>
        <textarea className="av-ta" rows={5} maxLength={3000} aria-label="Твои слова" value={text} onChange={(e) => setText(e.target.value)} placeholder="Напиши своими словами, как другу…" />
        <div className="av-row">
          {!own && <button type="button" className="ghost-btn" onClick={() => setType(false)}>Голосом</button>}
          <button type="button" className="pri-btn bs-btn" disabled={text.trim().length < 10 || text.trim() === own?.said} onClick={() => send({ text: text.trim() })}>Готово</button>
        </div>
      </> : <>
        <button type="button" className={`av-mic${rec.on ? ' on' : ''}`} onClick={rec.on ? rec.stop : start} aria-label={rec.on ? 'Закончить запись' : 'Сказать своё мнение'}>
          {rec.on ? <span className="av-stop" /> : <svg viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></svg>}
        </button>
        <p className="av-cap" role="status">{rec.on ? `Говори, я записываю · ${mmss(rec.sec)}` : 'Сказать своё мнение'}</p>
        <p className="tiny av-c">{rec.on ? 'Говори как другу. Запинки уберу сам.' : 'По-русски, 30–60 секунд'}</p>
        {rec.on ? <div className="av-row"><button type="button" className="ghost-btn" onClick={rec.drop}>Отменить</button><button type="button" className="pri-btn bs-btn" onClick={rec.stop}>Готово</button></div>
          : <button type="button" className="link-btn av-c" onClick={() => setType(true)}>Написать текстом</button>}
      </>}
      {(err || rec.err) && <p className="tiny av-err" role="alert">{err || rec.err}</p>}
    </div>
  );
}
