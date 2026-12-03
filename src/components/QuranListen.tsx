import { useEffect, useMemo, useState } from 'react';
import { _t, _tj } from '../i18n';
import { RECITERS, canDl, cancelDl, dlBusy, dlList, download, hasSurah, isDl, initials, isWhole, loadMq, removeDl, type DlItem, previewReciter, reciterName, reciterPlace, styleLabel, type Reciter, type Repeat, type Sleep, type PlayerView } from '../quranAudio';
import { surahAyahs } from '../goals';

type Filter = 'all' | 'murattal' | 'mujawwad' | 'teacher' | 'warsh' | 'other' | 'translation';

const mmss = (t: number) => { const s = Math.max(0, Math.round(t)); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60; return (h ? h + ':' + String(m).padStart(2, '0') : String(m)) + ':' + String(x).padStart(2, '0'); };
const subOf = (x: Reciter) => isWhole(x)
  ? `${reciterPlace(x)} · ${x.list ? _t("{0} сур", x.list.length) : _t("весь Коран")}`
  : `${reciterPlace(x)} · ${styleLabel(x.st)}`;

export function ReciterStrip({ rc, onOpen }: { rc: Reciter; onOpen: () => void }) {
  return (
    <button type="button" className="qa-strip" onClick={onOpen}>
      <span className="qa-av">{initials(rc)}</span>
      <span className="qa-who"><b>{reciterName(rc)}</b><small>{isWhole(rc) ? _t("Чтец · целыми сурами") : _tj("Чтец · {0}", styleLabel(rc.st))}</small></span>
      <span className="qa-chg">{_t("Сменить ›")}</span>
    </button>
  );
}

export function ReciterPicker({ cur, fav, onPick, onFav }: { cur: string; fav: string[]; onPick: (rc: Reciter) => void; onFav: (id: string) => void }) {
  const [mq, setMq] = useState<Reciter[] | null>(null);
  const [mqErr, setMqErr] = useState(false);
  useEffect(() => { loadMq().then(setMq, () => setMqErr(true)); }, []);
  const [find, setFind] = useState('');
  const [f, setF] = useState<Filter>('all');
  const [prev, setPrev] = useState('');
  const list = useMemo(() => {
    const q = find.trim().toLowerCase();
    return [...RECITERS, ...(mq ?? [])].filter((x) => {
      if (q && !(x.ru + ' ' + x.en + ' ' + x.c + ' ' + x.ce).toLowerCase().includes(q)) return false;
      if (f === 'warsh' || f === 'other') return x.rw === f;
      if (f !== 'all') return x.st === f && x.rw === 'hafs';
      return true;
    });
  }, [find, f, mq]);
  const favs = list.filter((x) => fav.includes(x.id));
  const top = list.filter((x) => x.top && !fav.includes(x.id));
  const rest = list.filter((x) => !x.top && !isWhole(x) && !fav.includes(x.id));
  const whole = list.filter((x) => isWhole(x) && !fav.includes(x.id));
  const total = RECITERS.length + (mq?.length ?? 0);
  const chips: [Filter, string][] = [['all', _t("Все")], ['murattal', _t("Мураттал")], ['mujawwad', _t("Муджаввад")], ['teacher', _t("Для заучивания")], ['warsh', _t("Варш")], ['other', _t("Другие кирааты")], ['translation', _t("Перевод")]];
  const listen = (x: Reciter) => {
    if (prev === x.id) { previewReciter(null, () => {}); setPrev(''); return; }
    setPrev(x.id);
    previewReciter(x, () => setPrev((p) => (p === x.id ? '' : p)));
  };
  const row = (x: Reciter) => (
    <div className="qa-rrow" key={x.id}>
      <button type="button" className="qa-rpick" onClick={() => { previewReciter(null, () => {}); onPick(x); }}>
        <span className={'qa-av' + (isWhole(x) ? ' whole' : '')}>{initials(x)}</span>
        <span className="qa-who"><b>{reciterName(x)}</b><small>{subOf(x)}</small></span>
      </button>
      <button type="button" className={'qa-star' + (fav.includes(x.id) ? ' on' : '')} aria-pressed={fav.includes(x.id)} aria-label={_t("В избранное")} onClick={() => onFav(x.id)}>{fav.includes(x.id) ? '★' : '☆'}</button>
      {cur === x.id
        ? <span className="qa-pl on" aria-label={_t("Выбран")}>✓</span>
        : <button type="button" className="qa-pl" aria-label={_t("Послушать 10 секунд")} onClick={() => listen(x)}>{prev === x.id ? '❚❚' : '▶'}</button>}
    </div>
  );
  return (
    <div className="q-list qa-pick">
      <input className="q-find" value={find} onChange={(e) => setFind(e.target.value)} placeholder={_t("Имя чтеца, всего {0}", total)} />
      <div className="langs qa-chips" role="group" aria-label={_t("Стиль чтения")}>
        {chips.map(([id, l]) => <button key={id} type="button" aria-pressed={f === id} onClick={() => setF(id)}>{l}</button>)}
      </div>
      {favs.length > 0 && <><h4 className="qa-h">{_t("Избранные")}</h4>{favs.map(row)}</>}
      {top.length > 0 && <><h4 className="qa-h">{_t("Популярные")}</h4>{top.map(row)}</>}
      {rest.length > 0 && <><h4 className="qa-h">{_t("Ещё чтецы по аятам")}</h4>{rest.map(row)}</>}
      {whole.length > 0 && <><h4 className="qa-h">{_t("Целыми сурами · {0}", whole.length)}</h4><p className="qa-hint">{_t("У этих чтецов сура звучит одним файлом: без подсветки аята и повтора.")}</p>{whole.map(row)}</>}
      {!mq && !mqErr && <p className="q-msg">{_t("Загружаю ещё чтецов…")}</p>}
      {mqErr && <p className="q-msg">{_t("Не получилось загрузить список чтецов целыми сурами. Проверь интернет.")}</p>}
      {mq && !list.length && <p className="q-msg">{_t("Никого не нашли")}</p>}
      <p className="q-src">{_t("▶ даёт послушать 10 секунд перед выбором. Аудио: EveryAyah.com и MP3Quran.net, чтецы разрешают бесплатное некоммерческое использование.")}</p>
    </div>
  );
}

export function PlayerBar({ v, rc, rate, name, onOpen, toggle, next, prev, close, onRate, onRepeat, onSleep, note, seek }: {
  v: PlayerView; rc: Reciter; rate: number; name: string; note?: string; seek: (p: number) => void;
  onOpen?: () => void; toggle: () => void; next: () => void; prev: () => void; close: () => void;
  onRate: () => void; onRepeat: () => void; onSleep: () => void;
}) {
  const total = surahAyahs(v.surah);
  const whole = isWhole(rc);
  const pct = whole ? Math.round(v.pos * 1000) / 10 : total ? Math.round((Math.max(0, v.ayah) / total) * 100) : 0;
  return (
    <div className="qa-player" role="region" aria-label={_t("Плеер")}>
      <div className="qa-pt">
        <button type="button" className="qa-title" onClick={onOpen} disabled={!onOpen}>
          {name} · {whole ? (v.dur ? `${mmss(v.pos * v.dur)} / ${mmss(v.dur)}` : _t("вся сура")) : v.ayah === 0 ? _t("басмала") : _t("аят {0} из {1}", v.ayah, total)}
          <small>{reciterName(rc)}{v.repeat ? ' · ' + _t("повтор {0}–{1}", v.repeat.from, v.repeat.to) : ''}</small>
        </button>
        <button type="button" className="qa-x" onClick={close} aria-label={_t("Закрыть плеер")}>✕</button>
      </div>
      {whole
        ? <input type="range" className="qa-seek" min={0} max={1000} value={Math.round(v.pos * 1000)} onChange={(e) => seek(+e.target.value / 1000)} aria-label={_t("Перемотать")} style={{ ['--p' as string]: pct + '%' }} />
        : <div className="qa-bar"><i style={{ width: pct + '%' }} /></div>}
      {v.error && <p className="qa-err">{_t("Не получилось загрузить аудио. Проверь интернет и нажми ▶ ещё раз.")}</p>}
      {note && <p className="qa-note">{note}</p>}
      <div className="qa-ctl">
        {whole
          ? <span className="qa-sm qa-ghost" aria-hidden="true" />
          : <button type="button" className={'qa-sm' + (v.repeat ? ' on' : '')} onClick={onRepeat}>{_t("Повтор")}</button>}
        <button type="button" className="qa-sm" onClick={onRate} aria-label={_t("Скорость")}>{rate}×</button>
        <button type="button" className="qa-ic" onClick={prev} aria-label={whole ? _t("Назад") : _t("Предыдущий аят")}>⏮</button>
        <button type="button" className="qa-big" onClick={toggle} aria-label={v.playing ? _t("Пауза") : _t("Слушать")}>{v.loading && v.playing ? '…' : v.playing ? '❚❚' : '▶'}</button>
        <button type="button" className="qa-ic" onClick={next} aria-label={whole ? _t("Следующая сура") : _t("Следующий аят")}>⏭</button>
        <button type="button" className={'qa-sm' + (v.sleep ? ' on' : '')} onClick={onSleep}>{v.sleep === 'end' ? _t("до конца") : v.sleep ? _t("{0} мин", v.sleep) : _t("Таймер")}</button>
      </div>
    </div>
  );
}

export function RepeatSheet({ surah, name, ayah, cur, canGoal, rate, onRate, onStart, onOff, onClose }: {
  surah: number; name: string; ayah: number; cur: Repeat | null; canGoal: boolean; rate: number;
  onRate: (r: number) => void; onStart: (r: Repeat) => void; onOff: () => void; onClose: () => void;
}) {
  const total = surahAyahs(surah);
  const a0 = Math.max(1, ayah);
  const [rp, setRp] = useState<Repeat>(cur ?? { from: a0, to: Math.min(total, a0 + 4), each: 3, loops: 1, gap: false, goal: canGoal });
  const nums = Array.from({ length: total }, (_, i) => i + 1);
  const seg = <T,>(vals: [T, string][], val: T, put: (x: T) => void) => (
    <div className="adh-seg">{vals.map(([x, l]) => <button key={String(x)} type="button" aria-pressed={val === x} onClick={() => put(x)}>{l}</button>)}</div>
  );
  return (
    <>
      <div className="qa-dim" onClick={onClose} />
      <div className="qa-sheet" role="dialog" aria-label={_t("Повтор для заучивания")}>
        <div className="grab" />
        <b className="qa-sh">{_t("Повтор для заучивания")}</b>
        <small className="qa-sub">{name}</small>
        <div className="qa-opt"><span>{_t("Аяты")}</span>
          <span className="qa-range">
            {_t("с")} <select value={rp.from} onChange={(e) => { const f = +e.target.value; setRp({ ...rp, from: f, to: Math.max(f, rp.to) }); }}>{nums.map((n) => <option key={n}>{n}</option>)}</select>
            {' '}{_t("по")} <select value={rp.to} onChange={(e) => { const t = +e.target.value; setRp({ ...rp, to: t, from: Math.min(t, rp.from) }); }}>{nums.map((n) => <option key={n}>{n}</option>)}</select>
          </span>
        </div>
        <div className="qa-opt"><span>{_t("Каждый аят")}</span>{seg([[1, '1'], [3, '3'], [5, '5'], [10, '10']], rp.each, (x) => setRp({ ...rp, each: x }))}</div>
        <div className="qa-opt"><span>{_t("Весь отрывок")}</span>{seg([[1, '1'], [3, '3'], [0, '∞']], rp.loops, (x) => setRp({ ...rp, loops: x }))}</div>
        <div className="qa-opt"><span>{_t("Скорость")}</span>{seg([[0.75, '0.75'], [1, '1'], [1.25, '1.25']], rate, onRate)}</div>
        <div className="qa-opt"><span>{_t("Пауза, чтобы повторить за чтецом")}</span>{seg([[false, _t("нет")], [true, _t("как аят")]], rp.gap, (x) => setRp({ ...rp, gap: x }))}</div>
        {canGoal && <div className="qa-opt"><span>{_t("Засчитать в цель «Выучить суры»")}</span>{seg([[true, _t("да")], [false, _t("нет")]], rp.goal, (x) => setRp({ ...rp, goal: x }))}</div>}
        {canGoal && rp.goal && rp.loops === 0 && <p className="qa-hint">{_t("С ∞ отрывок не заканчивается, поэтому в цель он не засчитается.")}</p>}
        <button type="button" className="pri-btn qa-go" onClick={() => onStart(rp)}>{_t("Начать")}</button>
        {cur && <button type="button" className="link-btn" onClick={onOff}>{_t("Выключить повтор")}</button>}
      </div>
    </>
  );
}

export function SleepSheet({ cur, onPick, onClose }: { cur: Sleep; onPick: (s: Sleep) => void; onClose: () => void }) {
  const opts: [Sleep, string][] = [[0, _t("Выключен")], [15, _t("Через 15 минут")], [30, _t("Через 30 минут")], [60, _t("Через час")], ['end', _t("В конце суры")]];
  return (
    <>
      <div className="qa-dim" onClick={onClose} />
      <div className="qa-sheet" role="dialog" aria-label={_t("Таймер сна")}>
        <div className="grab" />
        <b className="qa-sh">{_t("Таймер сна")}</b>
        <small className="qa-sub">{_t("Чтение остановится само, можно слушать перед сном.")}</small>
        {opts.map(([s, l]) => (
          <button key={String(s)} type="button" className={'qa-opt qa-optb' + (cur === s ? ' on' : '')} onClick={() => { onPick(s); onClose(); }}>
            <span>{l}</span>{cur === s && <span>✓</span>}
          </button>
        ))}
      </div>
    </>
  );
}

const mb = (b: number) => (b / 1048576 < 10 ? (b / 1048576).toFixed(1) : String(Math.round(b / 1048576)));

/** «Скачать» in the reader: saves the surah with the current reciter for listening without internet. */
export function DlButton({ rc, s, onDone, onManage }: { rc: Reciter; s: number; onDone: () => void; onManage: () => void }) {
  const [p, setP] = useState<number | null>(dlBusy(rc, s) ? 0 : null);
  const [fail, setFail] = useState(false);
  useEffect(() => { setP(dlBusy(rc, s) ? 0 : null); setFail(false); }, [rc.id, s]);
  if (!canDl()) return null;
  if (!hasSurah(rc, s)) return <button type="button" disabled>{_t("Нет у чтеца")}</button>;
  if (p !== null) return <button type="button" className="qa-dl busy" onClick={() => cancelDl(rc, s)} aria-label={_t("Остановить скачивание")}>{Math.round(p * 100)}% ✕</button>;
  if (isDl(rc, s)) return <button type="button" className="qa-dl done" onClick={onManage}>✓ {_t("Офлайн")}</button>;
  return (
    <button type="button" className="qa-dl" onClick={() => {
      setFail(false); setP(0);
      download(rc, s, setP).then((ok) => { setP(null); if (!ok) setFail(true); onDone(); });
    }}>{fail ? _t("Ошибка, ещё раз") : _t("Скачать")}</button>
  );
}

const QUICK = [18, 36, 55, 56, 67];

/** Surahs saved on the phone. */
export function Downloads({ rc, names, tick, onPlay, onChange }: { rc: Reciter; names: (n: number) => string; tick: number; onPlay: (it: DlItem) => void; onChange: () => void }) {
  const [prog, setProg] = useState<Record<number, number>>({});
  const items = useMemo(() => Object.values(dlList()).sort((a, b) => a.s - b.s || a.at - b.at), [tick]); // eslint-disable-line react-hooks/exhaustive-deps
  const total = items.reduce((a, x) => a + x.bytes, 0);
  const get = (n: number) => {
    setProg((m) => ({ ...m, [n]: 0 }));
    download(rc, n, (x) => setProg((m) => ({ ...m, [n]: x }))).then(() => { setProg((m) => { const c = { ...m }; delete c[n]; return c; }); onChange(); });
  };
  return (
    <div className="q-list qa-dls">
      <p className="qa-hint">{_t("Скачанные суры играют без интернета: в самолёте, в метро, на природе.")}</p>
      <h4 className="qa-h">{_t("Скачать быстро · {0}", reciterName(rc))}</h4>
      <div className="langs qa-chips">
        {QUICK.filter((n) => hasSurah(rc, n)).map((n) => (
          <button key={n} type="button" aria-pressed={isDl(rc, n)} disabled={prog[n] !== undefined || isDl(rc, n)} onClick={() => get(n)}>
            {prog[n] !== undefined ? `${Math.round(prog[n] * 100)}%` : (isDl(rc, n) ? '✓ ' : '') + names(n)}
          </button>
        ))}
      </div>
      <h4 className="qa-h">{items.length ? _t("На телефоне · {0} МБ", mb(total)) : _t("Пока ничего не скачано")}</h4>
      {items.map((it) => (
        <div className="qa-rrow" key={it.r + ':' + it.s}>
          <button type="button" className="qa-rpick" onClick={() => onPlay(it)}>
            <span className="q-n">{it.s}</span>
            <span className="qa-who"><b>{names(it.s)}</b><small>{reciterName(it.rc)} · {mb(it.bytes)} {_t("МБ")}</small></span>
          </button>
          <button type="button" className="qa-pl" onClick={() => onPlay(it)} aria-label={_t("Слушать")}>▶</button>
          <button type="button" className="qa-star" onClick={() => { void removeDl(it).then(onChange); }} aria-label={_t("Удалить с телефона")}>✕</button>
        </div>
      ))}
      {!items.length && <p className="q-msg">{_t("Открой суру и нажми «Скачать» сверху, или выбери суру выше.")}</p>}
    </div>
  );
}
