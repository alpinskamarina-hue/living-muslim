// «Смысл аята»: the screen of the one ayah a person chose to study (10.12.2026, approved mockup).
// Only «Понял смысл» ticks the habit and moves on to the next ayah; plain Quran reading never does.
import { useEffect, useMemo, useRef, useState } from 'react';
import type { AppState, Habit, Mark } from '../types';
import { _t, _tj, LANG } from '../i18n';
import { loadQuran, type QLang } from './Quran';
import { surahTr } from '../quranTr';
import { ayahUrl, reciterById } from '../quranAudio';
import { ayahCount, ayahLabel, nextAyah, PRAYER_ORDER, studyOf, type Study } from '../meaning';
import { surahName } from '../goals';

type Surah = [string, string, string, string, [string, string][]];

interface Props {
  state: AppState;
  update: (fn: (s: AppState) => AppState) => void;
  habit?: Habit;
  onExit: () => void;
  onFinish: (m: Mark) => void;
  onAsk?: (q: string) => void;
}

/** Choosing the ayah to study: in the prayer order or any surah and ayah. Used in the habit sheet and on the study screen. */
export function AyahPicker({ value, onChange }: { value: Study; onChange: (st: Study) => void }) {
  const [own, setOwn] = useState(!value.order);
  const pick = (order: boolean) => { setOwn(!order); onChange({ ...value, order, ...(order && !PRAYER_ORDER.includes(value.s) ? { s: 1, a: 1 } : {}) }); };
  return (
    <div className="aym-pick">
      <button type="button" className="aym-opt" aria-pressed={!own} onClick={() => pick(true)}>
        <i /><span><b>{_t("По порядку из намаза")}</b><small>{_t("аль-Фатиха, потом короткие суры, которые читаешь в намазе. Следующий аят сам после «Понял смысл»")}</small></span>
      </button>
      <button type="button" className="aym-opt" aria-pressed={own} onClick={() => pick(false)}>
        <i /><span><b>{_t("Выбрать самому")}</b><small>{_t("любая сура и аят, дальше по порядку")}</small></span>
      </button>
      <div className="aym-sel">
        <label>
          <span>{_t("Сура")}</span>
          <select value={value.s} onChange={(e) => onChange({ ...value, s: Number(e.target.value), a: 1 })}>
            {(own ? Array.from({ length: 114 }, (_, i) => i + 1) : PRAYER_ORDER).map((n) => <option key={n} value={n}>{n}. {surahName(n)}</option>)}
          </select>
        </label>
        <label>
          <span>{_t("Аят")}</span>
          <select value={value.a} onChange={(e) => onChange({ ...value, a: Number(e.target.value) })}>
            {Array.from({ length: ayahCount(value.s) }, (_, i) => i + 1).map((a) => <option key={a} value={a}>{a}</option>)}
          </select>
        </label>
      </div>
    </div>
  );
}

export function Meaning({ state, update, habit, onExit, onFinish, onAsk }: Props) {
  const st = habit ? studyOf(habit) : { s: 1, a: 1, order: true, n: 0 };
  const key = `${st.s}:${st.a}`;
  const lang: QLang = LANG === 'ru' ? 'ru' : 'en';
  const [data, setData] = useState<Surah[] | null>(null);
  const [err, setErr] = useState(false);
  const [note, setNote] = useState(state.ayahNotes?.[key] ?? '');
  const [change, setChange] = useState(false);
  const [done, setDone] = useState<Study | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);

  useEffect(() => { loadQuran(lang).then(setData, () => setErr(true)); }, [lang]);
  useEffect(() => { setNote(state.ayahNotes?.[key] ?? ''); }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { audio.current?.pause(); }, []);

  const ay = data?.[st.s - 1]?.[4]?.[st.a - 1];
  const reading = useMemo(() => (data ? surahTr(st.s, data[st.s - 1][4], LANG === 'ru' ? 'ru' : 'lat')[st.a - 1] : ''), [data, st.s, st.a]);

  const setStudy = (x: Study) => { if (habit) update((s) => ({ ...s, habits: s.habits.map((h) => (h.id === habit.id ? { ...h, study: x } : h)) })); };
  const saveNote = (s: AppState): AppState => {
    const t = note.trim();
    const notes = { ...(s.ayahNotes ?? {}) };
    if (t) notes[key] = t.slice(0, 2000); else delete notes[key];
    return { ...s, ayahNotes: notes };
  };
  const listen = () => {
    if (playing) { audio.current?.pause(); setPlaying(false); return; }
    const a = new Audio(ayahUrl(reciterById(state.quran?.reciter), st.s, st.a));
    a.onended = () => setPlaying(false);
    a.onerror = () => setPlaying(false);
    audio.current?.pause();
    audio.current = a;
    void a.play().then(() => setPlaying(true), () => setPlaying(false));
  };
  const understood = () => {
    if (!habit) return;
    const nx = { ...nextAyah(st), n: (st.n ?? 0) + 1 };
    update((s) => saveNote({ ...s, habits: s.habits.map((h) => (h.id === habit.id ? { ...h, study: nx } : h)) }));
    onFinish('done');
    setDone(nx);
  };
  const minimum = () => { update(saveNote); onFinish('min'); onExit(); };

  return (
    <div className="sess light-sess aym">
      <div className="sess-top">
        <button type="button" className="icon-btn" onClick={() => { update(saveNote); onExit(); }} aria-label={_t("Выйти")}>✕</button>
        <div>
          <b>{_tj("Смысл аята · {0}", key)}</b>
          <small>{_t("{0} · аят на изучении", surahName(st.s))}</small>
        </div>
      </div>

      <div className="aym-body">
        {err && <p className="q-msg">{_t("Не удалось загрузить текст Корана. Проверь интернет и открой ещё раз.")}</p>}
        {!data && !err && <p className="q-msg">{_t("Загружаю текст…")}</p>}
        {ay && (
          <div className="aym-ayah">
            <p className="ayah-ar" lang="ar" dir="rtl">{ay[0]}</p>
            {reading && <p className="ayah-tr">{reading}</p>}
            <p className="aym-tr" lang={lang}>{ay[1]}</p>
          </div>
        )}

        {done ? (
          <div className="aym-done">
            <b>{_t("Засчитано")}</b>
            <p>{_t("Завтра: {0}", ayahLabel(done))}</p>
            <button type="button" className="pri-btn" onClick={onExit}>{_t("Готово")}</button>
          </div>
        ) : change ? (
          <>
            <div className="aym-h">{_t("Какой аят изучаю")}</div>
            <AyahPicker value={st} onChange={setStudy} />
            <button type="button" className="pri-btn" onClick={() => setChange(false)}>{_t("Готово")}</button>
          </>
        ) : (
          <>
            <div className="aym-row">
              <button type="button" className="aym-btn" aria-pressed={playing} onClick={listen}>{playing ? _t("Пауза") : _t("Слушать аят")}</button>
              {onAsk && ay && (
                <button type="button" className="aym-btn" onClick={() => onAsk(_t("Объясни смысл аята {0} ({1}): «{2}». Коротко и просто, с уроком для жизни.", key, surahName(st.s), ay[1]))}>{_t("Спросить помощника")}</button>
              )}
            </div>
            <div className="aym-h">{_t("Что я понял (по желанию)")}</div>
            <textarea className="aym-note" value={note} onChange={(e) => setNote(e.target.value)} rows={3} placeholder={_t("Например: сначала поклонение, потом просьба…")} />
            <div className="aym-sp" />
            <button type="button" className="pri-btn" disabled={!habit || !ay} onClick={understood}>{_t("Понял смысл ✓")}</button>
            <button type="button" className="link-btn" onClick={minimum} disabled={!habit}>{_t("Только прочитал перевод (минимум)")}</button>
            <button type="button" className="link-btn" onClick={() => setChange(true)}>{_t("Поменять аят")}</button>
            <p className="aym-next">{_t("Дальше: {0}", ayahLabel(nextAyah(st)))}</p>
          </>
        )}
      </div>
    </div>
  );
}
