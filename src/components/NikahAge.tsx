// Никах «Только 18+»: the card in «Сегодня» and «Мой никах», the consent, the live selfie with two tasks, the result, a call
// instead of a selfie. Mockup /mnt/project-files/nikah-age/mockup.png, screens 1–6.
import { useEffect, useRef, useState } from 'react';
import { _t, _tj, LANG } from '../i18n';
import { track } from '../usage';
import { ageCall, ageSend, ageStart, slotPast, slotText, type AgeRes, type AgeTask, type NkAge } from '../nikahAge';

const TASKS: Record<AgeTask | 'face', () => string> = {
  face: () => _t("Смотри прямо"), left: () => _t("Поверни голову влево"), right: () => _t("Поверни голову вправо"),
  smile: () => _t("Улыбнись"), up: () => _t("Посмотри вверх"), mouth: () => _t("Приоткрой рот"),
};
const STEP_MS = 3500;

/** The camera: straight, then the tasks, each picture is taken by itself. Never from the gallery. */
export function AgeCam({ start, onShots, onClose, onOther }: {
  /** Called when the camera is on; null: no connection. */ start: () => Promise<AgeTask[] | null>;
  onShots: (shots: string[], tasks: AgeTask[]) => void; onClose: () => void; onOther?: () => void;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const [err, setErr] = useState<'' | 'denied' | 'none' | 'net'>('');
  const [tasks, setTasks] = useState<AgeTask[] | null>(null);
  const [i, setI] = useState(0);
  const [again, setAgain] = useState(0);
  const cb = useRef({ start, onShots }); cb.current = { start, onShots };
  useEffect(() => {
    let live = true; let stream: MediaStream | null = null; let timer = 0;
    const stop = () => { stream?.getTracks().forEach((t) => t.stop()); stream = null; };
    const pause = (ms: number) => new Promise<void>((r) => { timer = window.setTimeout(r, ms); });
    const shot = () => {
      const v = video.current!; const s = Math.min(1, 560 / Math.max(v.videoWidth, v.videoHeight));
      const c = document.createElement('canvas'); c.width = Math.round(v.videoWidth * s); c.height = Math.round(v.videoHeight * s);
      c.getContext('2d')!.drawImage(v, 0, 0, c.width, c.height);
      return c.toDataURL('image/jpeg', 0.85).split(',')[1];
    };
    void (async () => {
      if (!navigator.mediaDevices?.getUserMedia) { setErr('none'); return; }
      try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 960 }, height: { ideal: 960 } }, audio: false }); }
      catch (e) { if (live) setErr((e as Error)?.name === 'NotAllowedError' ? 'denied' : 'none'); return; }
      if (!live) { stop(); return; }
      const v = video.current!; v.srcObject = stream; await v.play().catch(() => undefined);
      const ts = await cb.current.start();
      if (!live) return;
      if (!ts) { stop(); setErr('net'); return; }
      setTasks(ts);
      const out: string[] = [];
      for (let k = 0; k < 3; k++) {
        setI(k);
        await pause(STEP_MS);
        if (!live) return;
        if (!v.videoWidth) { stop(); setErr('none'); return; }
        out.push(shot());
        try { navigator.vibrate?.(30); } catch { /* */ }
      }
      stop();
      cb.current.onShots(out, ts);
    })();
    return () => { live = false; window.clearTimeout(timer); stop(); };
  }, [again]);
  const steps: (AgeTask | 'face')[] = tasks ? ['face', ...tasks] : ['face'];
  if (err) return (
    <div className="nka-cam nka-err" role="alert">
      <h3>{err === 'net' ? _t("Нет связи") : err === 'denied' ? _t("Нет доступа к камере") : _t("Камера не открылась")}</h3>
      <p>{err === 'net' ? _t("Проверь интернет и попробуй ещё раз.") : err === 'denied' ? _t("Разреши камеру для этого сайта в настройках браузера или телефона и попробуй ещё раз.") : _t("Закрой другие приложения с камерой или открой Никах в обычном браузере телефона.")}</p>
      <button type="button" className="nko-btn" onClick={() => { setErr(''); setTasks(null); setI(0); setAgain((n) => n + 1); }}>{_t("Попробовать ещё раз")}</button>
      {onOther && <button type="button" className="nka-lnk" onClick={onOther}>{_t("Проверить иначе")}</button>}
      <button type="button" className="nka-lnk" onClick={onClose}>{_t("Закрыть")}</button>
    </div>
  );
  return (
    <div className="nka-cam">
      <button type="button" className="nka-x" onClick={onClose} aria-label={_t("Закрыть")}>✕</button>
      <div className="nka-dots" aria-hidden="true">{[0, 1, 2].map((k) => <i key={k} className={tasks && k < i ? 'd' : k === i ? 'c' : ''} />)}</div>
      <h3 aria-live="assertive">{tasks ? TASKS[steps[i]]() : _t("Включаю камеру…")}</h3>
      <p>{_t("Лицо внутри овала, снимок сделается сам")}</p>
      <div className="nka-oval">
        <video ref={video} playsInline muted />
        {tasks && <svg key={i} viewBox="0 0 220 290" aria-hidden="true"><ellipse cx="110" cy="145" rx="106" ry="141" pathLength="100" style={{ animationDuration: `${STEP_MS}ms` }} /></svg>}
      </div>
      <p className="nka-next">{tasks && i < 2 ? _tj("Дальше: {0}", TASKS[steps[i + 1]]().toLowerCase()) : ' '}</p>
      <small>{_t("Снимок не сохраняется ни на телефоне, ни у нас")}</small>
    </div>
  );
}

const Ck = ({ l }: { l: string[] }) => <ul className="nka-ck">{l.map((t) => <li key={t}>{t}</li>)}</ul>;

/** A line about the check above everything else, until the mark is there. */
export function AgeCard({ a, test, onOpen }: { a: NkAge; test?: boolean; onOpen: () => void }) {
  if (a.ok) return null;
  const hid = !a.due && a.on;
  const [t, s, b] = a.st === 'no' ? [_t("Никах открыт с 18 лет"), _t("Поэтому анкета закрыта. Остальные разделы открыты для тебя."), '']
    : a.st === 'desk_ok' || a.st === 'desk_no' ? [_t("Звонок прошёл"), _t("Решение о возрасте скоро придёт сообщением."), '']
    : a.st === 'call' && a.slot && !slotPast(a.slot) ? [_tj("Звонок: {0}", slotText(a.slot)), _t("Приготовь документ с датой рождения. Время показано по твоему телефону."), _t("Изменить время")]
    : a.st === 'second' || a.st === 'call' ? [_t("Нужна ещё одна проверка"), _t("Выбери время для короткого видеозвонка. Решение принимает человек, а не ИИ."), _t("Выбрать время")]
    : [_t("Подтверди, что тебе есть 18"), a.due ? _tj("Это одна минута. До {0} анкету видят как раньше, потом без отметки она скроется.", new Date(a.due).toLocaleDateString(LANG === 'en' ? 'en-GB' : 'ru-RU', { day: 'numeric', month: 'long' })) : hid ? _t("Это одна минута. Пока отметки нет, анкету никто не видит.") : _t("Это одна минута."), _t("Подтвердить возраст")];
  return (
    <div className="nkm nka-card" role="status">
      <span className="nka-seal" aria-hidden="true">18+</span>
      <b>{t}</b><p>{s}</p>
      {b && <button type="button" className="nko-btn" onClick={onOpen}>{b}</button>}
      {test && <small className="nka-test">{_t("Видишь только ты: для людей проверка ещё не включена.")}</small>}
    </div>
  );
}

export function AgeCheck({ a, g, load, onDone, onPhoto }: { a: NkAge; g: 'm' | 'f'; load: () => Promise<NkAge | null>; onDone: () => void; onPhoto: () => void }) {
  const [v, setV] = useState<'ask' | 'cam' | 'busy' | 'ok' | 'call' | AgeRes>(a.ok ? 'ok' : a.st === 'second' || a.st === 'call' ? 'call' : 'ask');
  const [agree, setAgree] = useState(false);
  const [left, setLeft] = useState(a.left);
  const f = g === 'f';
  const go = async (shots: string[]) => {
    setV('busy');
    const r = await ageSend(shots); track('nikah', `age_${r}`);
    const x = await load();
    if (x) setLeft(x.left);
    setV(r);
  };
  useEffect(() => { window.scrollTo(0, 0); }, [v]);
  if (v === 'cam') return <AgeCam onClose={() => setV('ask')} onOther={() => setV('call')} onShots={go}
    start={async () => { const r = await ageStart(); if (r?.error === 'done') { void load(); setV('call'); } return r?.tasks ?? null; }} />;
  if (v === 'busy') return <div className="nka"><div className="la-card nka-big"><span className="nkm-lamp" aria-hidden="true">✦</span><h3>{_t("Мухтасиб проверяет")}</h3><p>{_t("Обычно это несколько секунд. Не закрывай экран.")}</p><div className="nkm-bar"><i /></div></div></div>;
  if (v === 'ok') return (
    <div className="nka">
      <div className="la-card nka-big"><span className="nka-seal big" aria-hidden="true">18+</span><h3>{_t("Возраст подтверждён")}</h3><p>{_t("Селфи мы не сохранили. В анкете будет только значок")} <em className="nka-bd">18+ ✓</em></p></div>
      <div className="la-card"><b>{_t("Фото в анкете")}</b><p className="tiny">{_t("Это твой выбор. На проверку он не влияет.")}</p>
        <button type="button" className="nko-gh" onClick={onDone}>{_t("Оставить как есть")}</button>
        <button type="button" className="nka-lnk" onClick={onPhoto}>{_t("Открыть анкету и добавить фото")}</button></div>
    </div>
  );
  if (v === 'call') return <AgeCall a={a} g={g} load={load} onDone={onDone} onSelfie={a.st === '' ? () => setV('ask') : undefined} />;
  if (v === 'second') return (
    <div className="nka"><div className="la-card nka-big"><h3>{_t("Нужна ещё одна проверка")}</h3>
      <p>{_t("По селфи не получилось уверенно подтвердить возраст. Так бывает и у взрослых. Селфи мы не сохранили.")}</p>
      <button type="button" className="nko-btn" onClick={() => setV('call')}>{_t("Выбрать время звонка")}</button>
      <p className="tiny">{_t("Решение принимает человек, а не ИИ.")}</p></div></div>
  );
  if (v !== 'ask') return (
    <div className="nka"><div className="la-card nka-big">
      <h3>{v === 'bad' ? _t("Лицо плохо видно") : v === 'signin' ? _t("Сначала войди по почте") : _t("Не получилось проверить")}</h3>
      <p>{v === 'bad' ? _tj("Встань лицом к свету, сними очки и выполни оба задания. Осталось попыток: {0}.", left) : v === 'signin' ? _t("Проверка по селфи работает только после входа. Войди в Профиле и вернись сюда.") : v === 'old' ? _t("Прошло слишком много времени. Сними ещё раз.") : _t("Попытка не потрачена. Попробуй ещё раз через минуту.")}</p>
      {v !== 'signin' && <button type="button" className="nko-btn" onClick={() => setV('cam')}>{_t("Снять ещё раз")}</button>}
      <button type="button" className="nka-lnk" onClick={() => setV('call')}>{_t("Проверить иначе")}</button></div></div>
  );
  return (
    <div className="nka">
      {f ? <>
        <div className="nko-shield nka-shield"><b>{_t("Фото только для проверки возраста")}</b>{_t("Его не увидят ни братья, ни команда Living Muslim. Мы его не сохраняем.")}</div>
        <div className="la-card"><Ck l={[_t("Можно в хиджабе, нужно открытое лицо"), _t("Проверяет ИИ, у ИИ-сервиса фото удаляется в срок до 30 дней"), _t("В анкете фото не появится"), _t("Своё фото можешь добавить потом сама, если захочешь")]} /></div>
      </> : <>
        <div className="la-card"><b>{_t("Зачем селфи")}</b><p className="tiny">{_t("Никах только для взрослых. Проверка занимает меньше минуты, и так проходят все: и братья, и сёстры.")}</p></div>
        <div className="la-card"><b>{_t("Что будет с фото")}</b><Ck l={[_t("Снимаем камерой, из галереи нельзя"), _t("Мухтасиб, наш ИИ-модератор, оценит возраст"), _t("Мы фото не сохраняем, у ИИ-сервиса оно удаляется в срок до 30 дней"), _t("В анкету селфи не попадёт")]} /></div>
      </>}
      <label className="nka-agree"><input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} /><span>{f ? _t("Согласна, чтобы моё селфи один раз проверили на возраст с помощью ИИ-сервиса.") : _t("Согласен, чтобы моё селфи один раз проверили на возраст с помощью ИИ-сервиса.")} <a href="/privacy" target="_blank" rel="noreferrer">{_t("Подробнее")}</a></span></label>
      <button type="button" className="nko-btn" disabled={!agree} onClick={() => { track('nikah', 'age_start'); setV('cam'); }}>{_t("Сделать селфи")}</button>
      <button type="button" className="nka-lnk" onClick={() => setV('call')}>{_t("Не хочу селфи, проверить иначе")}</button>
    </div>
  );
}

function AgeCall({ a, g, load, onDone, onSelfie }: { a: NkAge; g: 'm' | 'f'; load: () => Promise<NkAge | null>; onDone: () => void; onSelfie?: () => void }) {
  const [slot, setSlot] = useState('');
  const [contact, setContact] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [ok, setOk] = useState(false);
  const send = async () => {
    setBusy(true); setMsg('');
    const r = await ageCall(slot, contact.trim()); setBusy(false);
    if (r === 'ok') { track('nikah', 'age_call'); setOk(true); void load(); return; }
    if (r === 'busy') { setSlot(''); void load(); }
    setMsg(r === 'busy' ? _t("Это время уже заняли, выбери другое.") : r === 'contact' ? _t("Напиши телефон или ник, чтобы тебе могли позвонить.") : _t("Не получилось. Проверь связь и попробуй ещё раз."));
  };
  if (ok) return <div className="nka"><div className="la-card nka-big"><h3>{_t("Записали")}</h3><p>{_tj("{0}. Приготовь документ с датой рождения, остальное можно закрыть пальцем.", slotText(slot))}</p><button type="button" className="nko-btn" onClick={onDone}>{_t("Готово")}</button></div></div>;
  return (
    <div className="nka">
      <div className="la-card nka-call"><b>{_t("Видеозвонок, 2 минуты")}</b>
        <p className="tiny">{g === 'f' && a.sis ? _t("Тебе позвонит сестра из нашей команды. Покажешь документ с датой рождения, остальное можно закрыть пальцем. Звонок не записываем.") : _t("Тебе позвонит Ильгиз, основатель Living Muslim. Покажешь документ с датой рождения, остальное можно закрыть пальцем. Звонок не записываем.")}</p>
        <div className="nko-chips nka-slots" role="group" aria-label={_t("Время звонка")}>{a.slots.map((s) => <button key={s} type="button" aria-pressed={slot === s} onClick={() => setSlot(s)}>{slotText(s)}</button>)}</div>
        {!a.slots.length && <p className="tiny">{_t("Свободного времени пока нет, загляни завтра.")}</p>}
        <label className="nka-f"><span>{_t("Куда позвонить: телефон, WhatsApp или Telegram")}</span><input value={contact} maxLength={80} onChange={(e) => setContact(e.target.value)} placeholder="+31…" autoComplete="tel" /></label>
        <p className="tiny">{g === 'f' && a.sis ? _t("Контакт увидит только сестра, которая звонит. После звонка он удаляется.") : _t("Контакт увидит только тот, кто звонит. После звонка он удаляется.")}</p>
      </div>
      {msg && <p className="nko-note" role="alert">{msg}</p>}
      <button type="button" className="nko-btn" disabled={busy || !slot || contact.trim().length < 4} onClick={send}>{busy ? _t("Записываю…") : _t("Записаться на звонок")}</button>
      {onSelfie && <button type="button" className="nka-lnk" onClick={onSelfie}>{_t("Лучше сделаю селфи")}</button>}
      <p className="nka-tip">{_t("Если тебе ещё нет 18, анкету можно создать позже. Мы будем рады тебе в других разделах.")}</p>
    </div>
  );
}
