// The voice meeting over the assistant's chat: she says salam, listens, answers aloud, listens again (src/meet.ts).
// The questions and answers go through the usual chat, so everything said stays there as text.
import { useEffect, useRef, useState } from 'react';
import type { Settings } from '../types';
import { AiFace } from '../aiLook';
import { _t, LANG } from '../i18n';
import { hush, speak } from '../speech';
import { type Turn, SILENCE, hearOf, meetOffToday, meetShown, pieces, recordTurn, salam, spoken, voiceOf } from '../meet';
import { logError } from '../errlog';

type At = 'tap' | 'say' | 'listen' | 'think' | 'rest';
interface Props {
  s: Settings; name: string;
  /** Sends what the person said to the assistant; the answer, or what went wrong. */
  ask: (q: string) => Promise<{ text: string } | { err: string }>;
  /** Closes the meeting and the chat. */
  onClose: () => void;
  /** Leaves the voice, the chat stays. */
  onChat: () => void;
}

export function VoiceTalk({ s, name, ask, onClose, onChat }: Props) {
  const [at, setAt] = useState<At>('tap');
  const [me, setMe] = useState('');
  const [her, setHer] = useState(salam());
  const [note, setNote] = useState('');
  const [mute, setMute] = useState(false);
  const ring = useRef<HTMLDivElement>(null);
  const el = useRef<HTMLAudioElement | null>(null);
  const ctx = useRef<AudioContext | null>(null);
  const turn = useRef<Turn | null>(null);
  const run = useRef(0); // every new step takes a number: an older one that comes back late sees it is not its turn
  const cut = useRef<(() => void) | null>(null);
  const quiet = useRef(false);
  const hello = useRef<Promise<string | null> | null>(null);
  const face: Settings = s.me ? s : { ...s, me: 'f' };

  const session = (t: string) => { try { const a = (navigator as unknown as { audioSession?: { type: string } }).audioSession; if (a) a.type = t; } catch { /* only Safari */ } };
  const level = (v: number) => ring.current?.style.setProperty('--lv', v.toFixed(2));
  /** Stops whatever goes on now: her voice, the microphone. */
  const still = () => { run.current++; turn.current?.drop(); turn.current = null; cut.current?.(); cut.current = null; el.current?.pause(); hush(); return run.current; };

  const play = (url: string) => new Promise<boolean>((ok) => {
    const a = el.current!;
    const fin = (r: boolean) => { a.onended = a.onerror = null; cut.current = null; if (url.startsWith('blob:')) URL.revokeObjectURL(url); ok(r); };
    cut.current = () => fin(true);
    a.onended = () => fin(true); a.onerror = () => fin(false);
    a.src = url; a.play().catch(() => fin(false));
  });
  const own = (t: string) => { cut.current = hush; return speak(t, false, LANG === 'en' ? 'en-US' : 'ru-RU', true); };

  /** Says it aloud piece by piece, then listens. */
  const say = async (text: string, ready?: Promise<string | null>) => {
    const n = still();
    setHer(text); setNote(''); setAt('say'); session('playback');
    if (!quiet.current) {
      const list = ready ? [text] : pieces(spoken(text));
      const urls = ready ? [ready] : list.map((x) => voiceOf(x));
      for (let i = 0; i < list.length; i++) {
        const u = await urls[i];
        if (run.current !== n) return;
        if (!u || !(await play(u))) { if (run.current === n) await own(list[i]); }
        if (run.current !== n) return;
      }
    }
    void hear();
  };

  const hear = async () => {
    const n = still();
    setNote(''); setAt('listen'); session('play-and-record');
    try {
      const t = await recordTurn(ctx.current, level, (b) => { if (run.current === n) void heard(b); });
      if (run.current !== n) { t.drop(); return; }
      turn.current = t;
    } catch (e) {
      if (run.current !== n) return;
      setAt('rest');
      const no = (e as Error)?.name === 'NotAllowedError';
      setNote(no ? _t("Нет доступа к микрофону. Разреши его для этого сайта в настройках телефона или браузера.") : _t("Не получилось включить микрофон. Нажми и попробуй ещё раз."));
      if (!no) logError(String((e as Error)?.message || e), 'meet-mic');
    }
  };

  const heard = async (b: Blob | null) => {
    const n = still();
    session('playback');
    if (!b) { setAt('rest'); setNote(_t("Я рядом. Нажми на меня, когда захочешь поговорить.")); return; }
    setAt('think'); setMe('');
    const q = await hearOf(b);
    if (run.current !== n) return;
    if (q === null) { setAt('rest'); setNote(_t("Не расслышала: нет связи. Нажми и скажи ещё раз.")); return; }
    if (!q.trim()) { void hear(); return; }
    setMe(q); setHer('');
    const r = await ask(q);
    if (run.current !== n) return;
    if ('err' in r) { setAt('rest'); setNote(r.err); return; }
    void say(r.text);
  };

  const start = () => {
    const a = el.current!;
    try { ctx.current ??= new AudioContext(); void ctx.current.resume(); } catch { /* «Готово» instead of the levels */ }
    // Inside the tap the player starts with silence: after that it may speak on its own (iPhone).
    a.src = SILENCE; a.play().catch(() => { /* */ });
    void say(salam(), hello.current ?? undefined);
  };

  useEffect(() => {
    meetShown();
    const a = el.current = new Audio(); a.setAttribute('playsinline', '');
    let gone = false;
    hello.current = voiceOf(salam(), true);
    // Where the browser lets a page speak by itself (often an installed app), she does not wait for the tap.
    a.src = SILENCE;
    a.play().then(() => {
      if (gone || run.current) return;
      const c = new AudioContext();
      setTimeout(() => { if (gone || run.current) { void c.close(); return; } if (c.state === 'running') { ctx.current = c; void say(salam(), hello.current ?? undefined); } else void c.close(); }, 120);
    }, () => { /* the tap */ });
    const hid = () => { if (document.hidden && run.current) { still(); setAt('rest'); setNote(_t("Я рядом. Нажми на меня, когда захочешь поговорить.")); } };
    document.addEventListener('visibilitychange', hid);
    return () => { gone = true; document.removeEventListener('visibilitychange', hid); still(); session('auto'); a.removeAttribute('src'); ctx.current?.close().catch(() => {}); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const press = () => {
    if (at === 'tap') start();
    else if (at === 'listen') turn.current?.done();
    else if (at === 'say' || at === 'rest') { void ctx.current?.resume(); void hear(); }
  };
  const label = at === 'tap' ? _t("Коснись, и поговорим") : at === 'say' ? _t("Говорю…") : at === 'listen' ? _t("Слушаю тебя…") : at === 'think' ? _t("Думаю…") : _t("Нажми и говори");
  const hint = at === 'listen' ? _t("Замолчишь, и я отвечу. Или нажми «Готово»") : at === 'say' ? _t("Нажми, чтобы перебить") : '';

  return (
    <div className={`vtalk vtalk-${at}`} role="dialog" aria-label={_t("Разговор голосом")} onClick={at === 'tap' ? start : undefined}>
      <div className="vtalk-top">
        <button type="button" onClick={(e) => { e.stopPropagation(); onClose(); }} aria-label={_t("Закрыть")}>✕</button>
        <b>{name}</b>
        <button type="button" className={mute ? 'on' : ''} aria-pressed={mute} onClick={(e) => { e.stopPropagation(); quiet.current = !mute; setMute(!mute); if (!mute && at === 'say') void hear(); }}>{mute ? _t("Со звуком") : _t("Без звука")}</button>
      </div>
      <div className="vtalk-mid">
        {me && <p className="vtalk-me">{me}</p>}
        <button type="button" className="vtalk-face" onClick={(e) => { e.stopPropagation(); press(); }} aria-label={label}>
          <div ref={ring} className="vtalk-ring"><i /><i /><AiFace s={face} size={148} /></div>
        </button>
        <div className="vtalk-st" aria-live="polite"><b>{label}</b>{hint && <small>{hint}</small>}</div>
        {her && <p className="vtalk-her">{spoken(her)}</p>}
        {note && <p className="vtalk-note">{note}</p>}
      </div>
      <div className="vtalk-bot">
        {at === 'listen' ? <button type="button" className="vtalk-go" onClick={press}>{_t("Готово")}</button>
          : at === 'think' ? null
          : <button type="button" className="vtalk-go" onClick={(e) => { e.stopPropagation(); press(); }}>{at === 'tap' ? _t("Поговорить") : at === 'say' ? _t("Сказать") : _t("Говорить")}</button>}
        <div>
          <button type="button" onClick={(e) => { e.stopPropagation(); onChat(); }}>{_t("Написать в чат")}</button>
          <button type="button" onClick={(e) => { e.stopPropagation(); meetOffToday(); onClose(); }}>{_t("Сегодня не здоровайся")}</button>
        </div>
        <small>{_t("Отвечает ИИ, это не фетва. Запись голоса не хранится.")}</small>
      </div>
    </div>
  );
}
