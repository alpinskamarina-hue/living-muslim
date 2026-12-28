// Rain on Today: drops over the header sky and one line under the countdown with the dua for the weather.
// No new card: the line lives inside the header, the duas open in a sheet.
import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { _t } from '../i18n';
import { duaQuiet, duaRest, type RainWet, type Wet } from '../weather';
import { Ic } from './LIcon';

interface Dua { k: RainWet; chip: string; title: string; ar: string; tr: string; mean: string; src: string }

const DUAS = (): Dua[] => [
  { k: 'rain', chip: _t("Дождь"), title: _t("Дуа во время дождя"), ar: 'اللَّهُمَّ صَيِّبًا نَافِعًا', tr: _t("Аллахумма саййибан нафи‘а"), mean: _t("«О Аллах, пусть это будет дождь полезный»"), src: _t("аль-Бухари, 1032") },
  { k: 'heavy', chip: _t("Сильный дождь"), title: _t("Дуа при сильном дожде"), ar: 'اللَّهُمَّ حَوَالَيْنَا وَلَا عَلَيْنَا', tr: _t("Аллахумма хаваляйна ва ля ‘аляйна"), mean: _t("«О Аллах, вокруг нас, а не на нас»"), src: _t("аль-Бухари, 1013") },
  { k: 'storm', chip: _t("Гром"), title: _t("Зикр при громе"), ar: 'سُبْحَانَ الَّذِي يُسَبِّحُ الرَّعْدُ بِحَمْدِهِ وَالْمَلَائِكَةُ مِنْ خِيفَتِهِ', tr: _t("Субханаллязи юсаббиху-р-ра‘ду би-хамдихи ва-ль-маляикату мин хифатих"), mean: _t("«Пречист Тот, Кого славит гром хвалой, и ангелы из страха перед Ним»"), src: _t("Малик, «Муватта», от Ибн аз-Зубайра") },
  { k: 'after', chip: _t("После дождя"), title: _t("После дождя"), ar: 'مُطِرْنَا بِفَضْلِ اللَّهِ وَرَحْمَتِهِ', tr: _t("Мутирна би-фадли-Ллахи ва рахматих"), mean: _t("«Нам ниспослан дождь по милости и щедрости Аллаха»"), src: _t("аль-Бухари, 846; Муслим, 71") },
];

/** Falling drops (and ripples at the arch) inside the header. Positions are fixed so they do not jump on re-render. */
export function RainDrops({ wet }: { wet: Wet }) {
  if (wet === 'snow') return <SnowFlakes />;
  return <Rain wet={wet} />;
}

/** Snow: slow flakes that drift side to side. No dua line with snow. */
function SnowFlakes() {
  const flakes = useMemo(() => {
    let s = 11;
    const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    return Array.from({ length: 46 }, () => ({ l: r() * 104 - 2, z: 3 + Math.round(r() * 5), o: 0.5 + r() * 0.5, d: 5 + r() * 5, de: r() * 10, w: 4 + r() * 6 }));
  }, []);
  return (
    <div className="wx-drops wx-snow" aria-hidden="true">
      {flakes.map((f, i) => <b key={i} style={{ left: `${f.l}%`, width: f.z, height: f.z, opacity: f.o, animationDuration: `${f.d}s, ${f.w}s`, animationDelay: `-${f.de}s, -${f.de}s` }} />)}
    </div>
  );
}

function Rain({ wet }: { wet: Wet }) {
  const drops = useMemo(() => {
    let s = 7;
    const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const n = wet === 'storm' ? 64 : wet === 'heavy' ? 70 : wet === 'rain' ? 44 : 10;
    return Array.from({ length: n }, () => ({ l: r() * 112 - 4, h: 12 + Math.round(r() * 12), o: 0.4 + r() * 0.6, d: (wet === 'after' ? 1.4 : 0.55) + r() * 0.5, de: r() * 2 }));
  }, [wet]);
  const ripples = useMemo(() => [12, 27, 41, 58, 73, 88].map((l, i) => ({ l, de: i * 0.31 })), []);
  return (
    <div className="wx-drops" aria-hidden="true">
      {wet === 'storm' && <div className="wx-flash" />}
      {drops.map((d, i) => <i key={i} style={{ left: `${d.l}%`, height: d.h, opacity: d.o, animationDuration: `${d.d}s`, animationDelay: `-${d.de}s` }} />)}
      {wet !== 'after' && ripples.map((p, i) => <span key={i} style={{ left: `${p.l}%`, animationDelay: `-${p.de}s` }} />)}
    </div>
  );
}

const LINE: Record<RainWet, () => [string, string, string]> = {
  rain: () => [_t("Идёт дождь"), _t("Время, когда дуа не отвергается"), _t("К дуа")],
  heavy: () => [_t("Сильный дождь"), _t("Попроси Аллаха о пользе и защите"), _t("К дуа")],
  storm: () => [_t("Гром"), _t("Восславь Того, Кого он славит"), _t("Зикр")],
  after: () => [_t("Дождь прошёл"), _t("Поблагодари Аллаха за милость"), _t("К дуа")],
};

/** The line under the countdown + the sheet with the duas. */
export function RainDuaLine({ wet, forced, sister }: { wet: RainWet; forced: boolean; sister: boolean }) {
  const [quiet, setQuiet] = useState(() => !forced && duaQuiet());
  const [done, setDone] = useState(false);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!done) return;
    const id = window.setTimeout(() => { setDone(false); setQuiet(true); }, 60_000);
    return () => clearTimeout(id);
  }, [done]);
  if (quiet && !done) return null;
  const [b, s, go] = LINE[wet]();
  const close = (k: 'done' | 'today' | 'x') => {
    duaRest(k === 'today');
    setOpen(false);
    if (k === 'done') setDone(true); else setQuiet(true);
  };
  return (
    <>
      {done ? (
        <div className="wx-pill done" role="status">
          <Ic e="check" cls="wx-ic" />
          <span className="wx-t"><b>{_t("Аамин. Дуа сделано")}</b><small>{_t("Пусть Аллах примет")}</small></span>
          <button type="button" className="wx-x" aria-label={_t("Скрыть")} onClick={() => { setDone(false); setQuiet(true); }}>✕</button>
        </div>
      ) : (
        <button type="button" className="wx-pill" onClick={() => setOpen(true)}>
          <Ic e={wet === 'storm' ? 'storm' : 'rain'} cls="wx-ic" />
          <span className="wx-t"><b>{b}</b><small>{s}</small></span>
          <span className="wx-go">{go}</span>
        </button>
      )}
      {open && createPortal(<RainDuaSheet wet={wet} sister={sister} onClose={close} />, document.body)}
    </>
  );
}

function RainDuaSheet({ wet, sister, onClose }: { wet: RainWet; sister: boolean; onClose: (k: 'done' | 'today' | 'x') => void }) {
  const all = DUAS();
  const [k, setK] = useState<RainWet>(wet);
  const d = all.find((x) => x.k === k)!;
  return (
    <>
      <div className="dim" onClick={() => onClose('x')} />
      <div className="sheet wx-sheet" role="dialog" aria-modal="true" aria-label={d.title}>
        <div className="grab" />
        <h2 className="wx-h"><Ic e={k === 'storm' ? 'storm' : 'rain'} cls="wx-hic" />{d.title}</h2>
        {k !== 'after' && <p className="wx-why">{_t("Пророк ﷺ сказал: «Две мольбы не отвергаются: во время азана и под дождём». (аль-Хаким; «Сахих аль-джами», 3078)")}</p>}
        <p className="wx-ar" lang="ar" dir="rtl">{d.ar}</p>
        <p className="wx-tr">{d.tr}</p>
        <p className="wx-mean">{d.mean}</p>
        <p className="wx-src">{d.src}</p>
        <div className="wx-chips" role="tablist">
          {all.map((x) => <button key={x.k} type="button" role="tab" aria-selected={x.k === k} onClick={() => setK(x.k)}>{x.chip}</button>)}
        </div>
        {k !== 'after' && <p className="tiny">{_t("И попроси о своём: в это время дуа принимается.")}</p>}
        <button type="button" className="pri-btn big-btn" onClick={() => onClose('done')}>{sister ? _t("Сделала дуа · Аамин") : _t("Сделал дуа · Аамин")}</button>
        <button type="button" className="wx-later" onClick={() => onClose('today')}>{_t("Не напоминать сегодня")}</button>
      </div>
    </>
  );
}
