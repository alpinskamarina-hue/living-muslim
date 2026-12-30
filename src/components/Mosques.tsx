import { useEffect, useMemo, useRef, useState } from 'react';
import { PosterMaker } from './PosterMaker';
import { Ic, IcT } from './LIcon';
import type { Anchor, AppState } from '../types';
import { ANCHORS, ANCHOR_LABEL } from '../types';
import { hhmm } from '../dates';
import { distanceKm, here } from '../safar';
import { qibla as qiblaDeg } from '../safar';
import { Qibla } from './Safar';
import {
  type CardInfo, type MyMosque, type Near, type Pos, FRIDAY_SUNNAH,
  cachedNear, distLabel, findFar, findMosques, hideCard, lastPos, locate, mapsSearchUrl, mosq, mosqueCard,
  mosqueName, routeUrl, setMine, sortNear, toggleFriday, wayLabel, walkMin, driveMin,
} from '../mosques';
import { _t, _tj } from '../i18n';
import { GMap, type MapPt } from './GMap';
import { openState, placePhoto } from '../gmaps';
import { prayerTimes, windowState } from '../prayer';
import { useSec } from '../usage';
import { ShareBtn } from './SvcShare';
import { qiblaSpec } from './SvcSpecs';

type Update = (fn: (s: AppState) => AppState) => void;
export type QiblaTab = 'qibla' | 'mosques';

const Dome = ({ c = 'currentColor' }: { c?: string }) => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M4 21V11a8 8 0 0116 0v10" /><path d="M12 3V1M2 21h20M9 21v-5a3 3 0 016 0v5" />
  </svg>
);

/** The small «Кибла 118°» chip in the Today header. */
export function QiblaChip({ state, today, onOpen }: { state: AppState; today: string; onOpen: () => void }) {
  const h = here(state, today);
  const deg = Math.round(qiblaDeg(h.lat, h.lng));
  return (
    <button type="button" className="safar-chip qibla-chip" onClick={onOpen} aria-label={_t("Кибла {0}°. Открыть компас и мечети рядом", deg)}>
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ transform: `rotate(${deg}deg)` }}>
        <path d="M12 3v18M12 3l-5 6M12 3l5 6" />
      </svg>
      {_t("Кибла {0}°", deg)}
    </button>
  );
}

/** Keeps the position fresh without ever asking: only when the person already allowed location. */
function usePos(auto: boolean) {
  const [pos, setPos] = useState<Pos | null>(() => lastPos());
  useEffect(() => {
    if (!auto) return;
    const p = lastPos();
    if (p && Date.now() - p.at < 20 * 60000) return;
    let off = false;
    locate(true).then(async (np) => {
      if (off || !np) return;
      setPos(np);
      // Search again only for people who searched before, and only when they moved to another area.
      if (!cachedNear(np)) { try { await findMosques(np); if (!off) setPos({ ...np }); } catch { /* offline */ } }
    });
    return () => { off = true; };
  }, [auto]);
  return [pos, setPos] as const;
}

/** The card on Today before a prayer and on Friday before Jumu'ah. */
export function MosqueCard({ state, update, today, now, times, next, onOpen }: {
  state: AppState; update: Update; today: string; now: Date; times: Record<Anchor | 'sunrise', Date>; next: Anchor | null;
  onOpen: (tab: QiblaTab) => void;
}) {
  const ms = mosq(state);
  const used = Boolean(ms.mine) || lastPos() !== null;
  const [kept] = usePos(used && ms.card !== false);
  // The mosques screen may have saved a newer position meanwhile.
  const pos = lastPos() ?? kept;
  const [hidden, setHidden] = useState('');
  const c: CardInfo | null = mosqueCard(state, today, now, times, next, pos);
  if (!c || hidden === c.key) return null;
  const fri = c.kind === 'jumuah';
  const ticks = ms.friday?.[today] ?? [];
  const head = fri
    ? (c.typed ? _t("Джума · хутба в {0}", hhmm(c.at)) : _t("Джума сегодня · Зухр в {0}", hhmm(c.at)))
    : _t("{0} в {1} · рядом", ANCHOR_LABEL[c.anchor].ru, hhmm(c.at));
  const SUN: Record<string, string> = { ghusl: _t("Гусль"), kahf: _t("Сура «Аль-Кахф»"), salawat: _t("Салават на Пророка ﷺ") };
  return (
    <div className={`mq-card${fri ? ' fri' : ''}`}>
      <div className="mq-head">
        <span className="mq-ico"><Dome /></span>
        <span className="mq-txt">
          <small>{head}{c.mine ? _t(" · моя мечеть") : ''}</small>
          <b>{c.mosque ? mosqueName(c.mosque) : _t("Где совершить Джума?")}</b>
          {c.mosque && c.km !== null && <span>{distLabel(c.km)} · {wayLabel(c.km)}</span>}
          {!c.mosque && <span>{_t("Найди мечеть рядом и отметь свою: впишешь время хутбы.")}</span>}
        </span>
        <button type="button" className="mq-x" aria-label={_t("Скрыть до следующего намаза")} onClick={() => { hideCard(c.key); setHidden(c.key); }}><Ic e="✕" /></button>
      </div>
      {c.leave && c.leave > now && <p className="mq-leave">{_t("Выйти в {0}, чтобы успеть{1}", hhmm(c.leave), fri && c.typed ? _t(" к началу хутбы") : '')}</p>}
      <div className="mq-btns">
        {c.mosque
          ? <a className="mq-go" href={routeUrl(c.mosque, c.km ?? undefined)} target="_blank" rel="noopener noreferrer">{_t("Маршрут")}</a>
          : <button type="button" className="mq-go" onClick={() => onOpen('mosques')}>{_t("Найти мечеть")}</button>}
        <button type="button" className="mq-more" onClick={() => onOpen(c.mosque ? 'mosques' : 'qibla')}>{c.mosque ? _t("Другие рядом") : _t("Кибла")}</button>
      </div>
      {fri && (
        <div className="mq-sunnah" role="group" aria-label={_t("Сунна пятницы")}>
          {FRIDAY_SUNNAH.map((k) => (
            <button key={k} type="button" aria-pressed={ticks.includes(k)} onClick={() => update((s) => toggleFriday(s, today, k))}>
              {ticks.includes(k) ? '✓ ' : ''}{SUN[k]}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Full screen: the compass or the mosques nearby, each a service of its own (29.12.2026, Ильгиз: not together). */
export function QiblaScreen({ state, update, today, start, onClose }: { state: AppState; update: Update; today: string; start: QiblaTab; onClose: () => void }) {
  useSec('qibla');
  const tab = start;
  const h = here(state, today);
  return (
    <div className="sess light-sess">
      <div className="sess-top">
        <button type="button" className="icon-btn" onClick={onClose} aria-label={_t("Закрыть")}><Ic e="✕" /></button>
        <div><b>{tab === 'qibla' ? _t("Кибла") : _t("Мечети рядом")}</b><small>{tab === 'qibla' ? h.place : _t("Карта, часы работы и маршрут")}</small></div>
      </div>
      <div className="h-wrap">
        {tab === 'qibla' ? <Qibla lat={h.lat} lng={h.lng} place={h.place} /> : <Mosques state={state} update={update} today={today} />}
        {tab === 'qibla' && <ShareBtn ghost label={_t("Поделиться киблой")} spec={qiblaSpec()} />}
      </div>
    </div>
  );
}

type Status = 'idle' | 'locating' | 'loading' | 'ready' | 'denied' | 'error';

export function Mosques({ state, update, today }: { state: AppState; update: Update; today: string }) {
  const ms = mosq(state);
  const mine = ms.mine ?? null;
  const [pos, setPos] = useState<Pos | null>(() => { const p = lastPos(); return p && Date.now() - p.at < 6 * 3600e3 ? p : null; });
  const [list, setList] = useState<Near[] | null>(() => (pos ? (() => { const c = cachedNear(pos); return c ? sortNear(c, pos) : null; })() : null));
  const [status, setStatus] = useState<Status>(list ? 'ready' : 'idle');
  const [edit, setEdit] = useState(false);
  const [poster, setPoster] = useState(false);
  const [manual, setManual] = useState(false);
  const [city, setCity] = useState(false);
  const [sel, setSel] = useState<string | null>(null);
  const [flt, setFlt] = useState<Flt>('all');
  /** Nothing within 3 km: the nearest ones further away are on the screen; 'wait' while they are looked for. */
  const [far, setFar] = useState<'' | 'wait' | 'yes' | 'none' | 'err'>('');

  const wide = async (p: { lat: number; lng: number }, fresh = false) => {
    setFar('wait');
    try { const l = await findFar(p, fresh); setList(l); setFar(l.length ? 'yes' : 'none'); } catch { setFar('err'); }
  };
  const search = async (p: { lat: number; lng: number }, fresh = false) => {
    setStatus('loading');
    try {
      const l = sortNear(await findMosques(p, fresh), p);
      setList(l);
      setFar('');
      setStatus('ready');
      if (!l.length) await wide(p, fresh);
    } catch { setStatus('error'); }
  };
  const go = async (fresh = false) => {
    setStatus('locating');
    const p = await locate(false);
    if (!p) { setStatus('denied'); return; }
    setCity(false);
    setPos(p);
    await search(p, fresh);
  };
  const byCity = async () => {
    const h = here(state, today);
    const p = { lat: h.lat, lng: h.lng, at: Date.now() };
    setCity(true);
    setPos(p);
    await search(p);
  };
  // An empty answer kept from the last time: the nearest ones further away.
  useEffect(() => { if (pos && list?.length === 0) void wide(pos); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // Location already allowed: search straight away, no extra tap.
  useEffect(() => { if (status === 'idle') locate(true).then((p) => { if (p) { setPos(p); search(p); } }); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const choose = ({ km: _km, ...m }: Near) => update((s) => setMine(s, { ...m, jumuah: mine?.id === m.id ? mine.jumuah : undefined, jamaat: mine?.id === m.id ? mine.jamaat : undefined }));
  const mineKm = mine && pos ? sortNear([mine], pos, 1e6)[0].km : null;
  const shown = (list ?? []).filter((m) => passes(m, flt));
  const others = shown.filter((m) => m.id !== mine?.id);
  const selM = sel ? (list ?? []).find((m) => m.id === sel) ?? null : null;

  return (
    <>
      {mine && (
        <div className="h-card mq-mine">
          <div className="mq-head">
            <span className="mq-ico"><Dome /></span>
            <span className="mq-txt">
              <small>{_t("Моя мечеть")}</small>
              <b>{mosqueName(mine)}</b>
              <span>{[mine.addr, mineKm !== null ? `${distLabel(mineKm)} · ${wayLabel(mineKm)}` : ''].filter(Boolean).join(' · ')}</span>
              {(mine.jumuah || Object.keys(mine.jamaat ?? {}).length > 0) && (
                <span className="mq-times">
                  {mine.jumuah && _t("Хутба {0}", mine.jumuah)}
                  {ANCHORS.filter((a) => mine.jamaat?.[a]).map((a) => ` · ${ANCHOR_LABEL[a].ru} ${mine.jamaat![a]}`)}
                </span>
              )}
            </span>
          </div>
          <div className="mq-btns">
            <a className="mq-go" href={routeUrl(mine, mineKm ?? undefined)} target="_blank" rel="noopener noreferrer">{_t("Маршрут")}</a>
            <button type="button" className="mq-more" aria-expanded={edit} onClick={() => setEdit(!edit)}>{_t("Время джамаата")}</button>
          </div>
          {edit && <Jamaat mine={mine} update={update} />}
          {!poster && <button type="button" className="link-btn left pm-open" onClick={() => setPoster(true)}>{_t("🖨 Плакат с QR для моей мечети")}</button>}
          {poster && <PosterMaker m={{ id: mine.gid ? `g/${mine.gid}` : mine.id, name: mosqueName(mine), addr: mine.addr, lat: mine.lat, lng: mine.lng }} onClose={() => setPoster(false)} />}
        </div>
      )}

      {status !== 'ready' && (
        <div className="h-card mq-empty">
          {status === 'idle' && <>
            <p>{_t("Покажу мечети и молельные комнаты в радиусе 3 км, с расстоянием и маршрутом.")}</p>
            <button type="button" className="pri-btn" onClick={() => go()}><IcT t={_t("📍 Найти мечети рядом")} /></button>
            <small>{_t("Место нужно только на телефоне. В поиск уходит точка, округлённая примерно до километра, у нас на сервере она не хранится.")}</small>
          </>}
          {status === 'locating' && <p>{_t("Определяю, где ты…")}</p>}
          {status === 'loading' && <p>{_t("Ищу мечети рядом…")}</p>}
          {status === 'denied' && <>
            <p>{_t("Не получилось узнать место. Можно разрешить геолокацию в настройках браузера или искать около центра города.")}</p>
            <button type="button" className="pri-btn" onClick={() => go()}>{_t("Попробовать ещё раз")}</button>
            <button type="button" className="link-btn left" onClick={byCity}>{_tj("Искать около центра: {0}", here(state, today).place)}</button>
          </>}
          {status === 'error' && <>
            <p>{_t("Сервис карт сейчас не отвечает. Попробуй через минуту или открой поиск в Google Картах.")}</p>
            <button type="button" className="pri-btn" onClick={() => (pos ? search(pos, true) : go(true))}>{_t("Попробовать ещё раз")}</button>
          </>}
        </div>
      )}

      {status === 'ready' && pos && list && (
        <>
          <GMap me={pos} center={pos} height={270} ring={3000} sel={sel} onSel={(id) => setSel(id === sel ? null : id)}
            pts={mapPts(shown, list, mine?.id)} fallback={far === 'yes' ? null : <Radar list={list} pos={pos} mineId={mine?.id} />} />
          {selM && <MosqueSheet m={selM} n={list.indexOf(selM) + 1} state={state} today={today} isMine={selM.id === mine?.id}
            onMine={() => (selM.id === mine?.id ? update((s) => setMine(s, null)) : choose(selM))} onClose={() => setSel(null)} />}
          {city && <p className="q-msg left">{_tj("Расстояние от центра: {0}. Для точного разреши геолокацию.", here(state, today).place)}</p>}
          {list.length > 2 && (
            <div className="seg mq-flt" role="group" aria-label={_t("Показать")}>
              {FLT.map(([k, l]) => <button key={k} type="button" aria-pressed={flt === k} onClick={() => { setFlt(k); setSel(null); }}>{l()}</button>)}
            </div>
          )}
          {!mine && list.length > 0 && <p className="q-msg left">{_t("Отметь свою мечеть звёздочкой: она будет первой, и можно вписать время джамаата и хутбы.")}</p>}
          {far === 'yes' && <p className="q-msg left">{_t("В радиусе 3 км мечетей на карте нет. Вот ближайшие к тебе, расстояние по прямой.")}</p>}
          {far === 'wait' && <p className="q-msg left" role="status">{_t("В радиусе 3 км мечетей на карте нет. Ищу ближайшие дальше…")}</p>}
          {far === 'none' && <p className="q-msg left">{_t("В радиусе 50 км мечетей на карте нет. Попробуй поиск в Google Картах или добавь свою вручную.")}</p>}
          {far === 'err' && <p className="q-msg left">{_t("В радиусе 3 км мечетей на карте нет. Попробуй поиск в Google Картах или добавь свою вручную.")}</p>}
          {list.length > 0 && shown.length === 0 && <p className="q-msg left">{_t("Под этот фильтр ничего не подходит.")}</p>}
          {others.length > 0 && (
            <div className="h-card mq-list">
              {others.map((m) => {
                const n = list.indexOf(m) + 1;
                return (
                  <div key={m.id} className={`mq-row${m.id === sel ? ' on' : ''}`}>
                    <span className={`mq-n${m.kind === 'musalla' ? ' small' : ''}`}>{n}</span>
                    <button type="button" className="mq-txt mq-open" onClick={() => setSel(m.id === sel ? null : m.id)}>
                      <b>{mosqueName(m)}</b>
                      <small>{[distLabel(m.km), wayLabel(m.km), m.kind === 'musalla' ? _t("молельная комната") : ''].filter(Boolean).join(' · ')}<Extra m={m} /></small>
                    </button>
                    <a className="mq-route" href={routeUrl(m, m.km)} target="_blank" rel="noopener noreferrer" aria-label={_tj("Маршрут: {0}", mosqueName(m))}>
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 11l18-8-8 18-2-8z" /></svg>
                    </a>
                    <button type="button" className="mq-star" onClick={() => choose(m)} aria-label={_tj("Сделать моей мечетью: {0}", mosqueName(m))}><Ic e="☆" /></button>
                  </div>
                );
              })}
            </div>
          )}
          <button type="button" className="link-btn left" onClick={() => go(true)}><IcT t={_t("↻ Обновить по моему месту")} /></button>
        </>
      )}

      {pos && !manual && <button type="button" className="link-btn left" onClick={() => setManual(true)}>{_t("+ Моей мечети нет в списке")}</button>}
      {manual && pos && <Manual pos={pos} onSave={(m) => { update((s) => setMine(s, m)); setManual(false); }} onCancel={() => setManual(false)} />}

      <a className="link-btn left" href={mapsSearchUrl()} target="_blank" rel="noopener noreferrer">{_t("Открыть поиск мечетей в Google Картах")}</a>

      <label className="chk">
        <input type="checkbox" checked={ms.card !== false} onChange={(e) => update((s) => ({ ...s, mosque: { ...mosq(s), card: e.target.checked } }))} />
        <span><b>{_t("Мечеть на «Сегодня»")}</b><small>{_t("За 40 минут до намаза, если мечеть ближе 2 км, и в пятницу перед Джума")}</small></span>
      </label>
      {mine && <button type="button" className="link-btn left" onClick={() => update((s) => setMine(s, null))}>{_t("Убрать «мою мечеть»")}</button>}
      <p className="q-msg left tiny-note">{_t("Данные: Google Карты и участники OpenStreetMap. Время намаза в мечети может отличаться от расчётного: уточни у имама и впиши его сюда.")}</p>
    </>
  );
}

type Flt = 'all' | 'open' | 'mosque' | 'musalla';
const FLT: [Flt, () => string][] = [['all', () => _t("Все")], ['open', () => _t("Открыто сейчас")], ['mosque', () => _t("Мечети")], ['musalla', () => _t("Молельные")]];
function passes(m: Near, f: Flt) {
  if (f === 'all') return true;
  if (f === 'open') return openState(m.hours)?.open === true;
  return m.kind === f;
}

/** Pins for the map: «★» for my mosque, the list number for the first nine, small dots after that. */
export function mapPts(shown: Near[], all: Near[], mineId?: string): MapPt[] {
  return shown.map((m) => {
    const i = all.indexOf(m);
    return { id: m.id, lat: m.lat, lng: m.lng, label: m.id === mineId ? '★' : String(i + 1), kind: m.id === mineId ? 'mine' : i < 9 ? 'top' : 'rest' };
  });
}

/** « · ★ 4,8 (312) · открыто» after the distance. */
function Extra({ m }: { m: Near }) {
  const o = openState(m.hours);
  return (
    <>
      {m.rating ? <> · <span className="mq-star-r">★ {m.rating.toFixed(1).replace('.', _t(","))}</span>{m.nRating ? ` (${m.nRating})` : ''}</> : null}
      {o && <> · <span className={o.open ? 'mq-on' : 'mq-off'}>{o.open ? _t("открыто") : o.at ? _tj("закрыто до {0}", o.at) : _t("закрыто")}</span></>}
    </>
  );
}

/** The card of one mosque: photo, address, rating, hours, phone, route, «my mosque». */
function MosqueSheet({ m, n, state, today, isMine, onMine, onClose }: { m: Near; n: number; state: AppState; today: string; isMine: boolean; onMine: () => void; onClose: () => void }) {
  const [photo, setPhoto] = useState<string | null>(null);
  const [poster, setPoster] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    setPhoto(null);
    setPoster(false);
    ref.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    if (!m.gid) return;
    let dead = false;
    placePhoto(m.gid).then((u) => { if (!dead) setPhoto(u); }).catch(() => {});
    return () => { dead = true; };
  }, [m.gid, m.id]);
  const o = openState(m.hours);
  const now = new Date();
  const t = prayerTimes({ ...here(state, today), offsets: state.settings.offsets }, now);
  const { current, next } = windowState(t, now);
  const way = m.km <= 2 ? walkMin(m.km) : driveMin(m.km);
  const arrive = new Date(now.getTime() + way * 60000);
  const pr = next ?? current;
  return (
    <div ref={ref} className="h-card mq-sheet">
      <button type="button" className="mq-x" onClick={onClose} aria-label={_t("Закрыть")}>×</button>
      {photo && <img className="mq-photo" src={photo} alt="" loading="lazy" referrerPolicy="no-referrer-when-downgrade" />}
      <b className="mq-sname">{isMine ? '★ ' : n > 0 ? `${n}. ` : ''}{mosqueName(m)}</b>
      <small>{[m.addr, distLabel(m.km), wayLabel(m.km), m.kind === 'musalla' ? _t("молельная комната") : ''].filter(Boolean).join(' · ')}</small>
      {(m.rating || o) && (
        <span className="mq-meta">
          {m.rating ? <span className="mq-star-r">★ {m.rating.toFixed(1).replace('.', _t(","))}</span> : null}
          {m.nRating ? ` ${_t("({0} отзывов)", m.nRating)}` : ''}
          {m.rating && o ? ' · ' : ''}
          {o && <span className={o.open ? 'mq-on' : 'mq-off'}>{o.open ? (o.at ? _tj("открыто до {0}", o.at) : _t("открыто круглосуточно")) : o.at ? _tj("закрыто, откроется в {0}", o.at) : _t("сейчас закрыто")}</span>}
        </span>
      )}
      {pr && <span className="mq-tip">{_tj("{0} в {1} · выйдешь сейчас, будешь там в {2}", ANCHOR_LABEL[pr].ru, hhmm(t[pr]), hhmm(arrive))}</span>}
      <div className="mq-btns">
        <a className="mq-go" href={routeUrl(m, m.km)} target="_blank" rel="noopener noreferrer">{_t("Маршрут")}</a>
        <button type="button" className="mq-more" onClick={onMine}>{isMine ? _t("Убрать «мою»") : _t("☆ Моя мечеть")}</button>
        {m.phone && <a className="mq-more mq-tel" href={`tel:${m.phone.replace(/[^\d+]/g, '')}`} aria-label={_tj("Позвонить: {0}", m.phone)}>☎</a>}
      </div>
      {!poster && <button type="button" className="link-btn left pm-open" onClick={() => setPoster(true)}>{_t("🖨 Плакат с QR для этой мечети")}</button>}
      {poster && <PosterMaker m={{ id: m.gid ? `g/${m.gid}` : m.id, name: mosqueName(m), addr: m.addr, lat: m.lat, lng: m.lng }} onClose={() => setPoster(false)} />}
    </div>
  );
}

function Jamaat({ mine, update }: { mine: MyMosque; update: Update }) {
  const patch = (p: Partial<MyMosque>) => update((s) => { const m = mosq(s).mine; return m ? setMine(s, { ...m, ...p }) : s; });
  const setJ = (a: Anchor, v: string) => {
    const j = { ...(mine.jamaat ?? {}) };
    if (v) j[a] = v; else delete j[a];
    patch({ jamaat: j });
  };
  return (
    <div className="mq-jamaat">
      <label className="field"><span>{_t("Хутба в пятницу")}</span><input type="time" value={mine.jumuah ?? ''} onChange={(e) => patch({ jumuah: e.target.value || undefined })} /></label>
      <small>{_t("Джамаат в мечети (если не совпадает с расчётным временем):")}</small>
      <div className="mq-jgrid">
        {ANCHORS.map((a) => (
          <label key={a} className="field"><span>{ANCHOR_LABEL[a].ru}</span><input type="time" value={mine.jamaat?.[a] ?? ''} onChange={(e) => setJ(a, e.target.value)} /></label>
        ))}
      </div>
    </div>
  );
}

function Manual({ pos, onSave, onCancel }: { pos: Pos; onSave: (m: MyMosque) => void; onCancel: () => void }) {
  const [name, setName] = useState('');
  return (
    <div className="h-card mq-manual">
      <p>{_t("Встань рядом с мечетью или внутри и впиши название. Её место сохранится по твоей геолокации.")}</p>
      <label className="field"><span>{_t("Название")}</span><input value={name} maxLength={80} onChange={(e) => setName(e.target.value)} placeholder={_t("Например, мечеть Ас-Салям")} /></label>
      <div className="mq-btns">
        <button type="button" className="mq-go" disabled={!name.trim()} onClick={() => onSave({ id: `own/${Date.now()}`, name: name.trim(), lat: pos.lat, lng: pos.lng, kind: 'mosque' })}>{_t("Сохранить, я рядом с ней")}</button>
        <button type="button" className="mq-more" onClick={onCancel}>{_t("Отмена")}</button>
      </div>
    </div>
  );
}

/** A plain schematic: you in the middle, rings at 1, 2 and 3 km, mosques as numbered dots. No map tiles. */
function Radar({ list, pos, mineId }: { list: Near[]; pos: Pos; mineId?: string }) {
  // Hundredths of a kilometre, so the text sizes stay sane for every browser.
  const R = 320;
  const pts = useMemo(() => list.map((m, i) => {
    const x = (m.lng - pos.lng) * 11132 * Math.cos((pos.lat * Math.PI) / 180);
    const y = -(m.lat - pos.lat) * 11057;
    return { m, i, x, y };
  }), [list, pos]);
  return (
    <div className="mq-radar" aria-hidden="true">
      <svg viewBox={`${-R} ${-R} ${2 * R} ${2 * R}`}>
        {[100, 200, 300].map((r) => <circle key={r} cx="0" cy="0" r={r} className="ring" />)}
        <text x="0" y={-R + 28} className="n">{_t("С")}</text>
        {[1, 2, 3].map((r) => <text key={r} x={r * 71 + 5} y={-r * 71 - 5} className="km">{_t("{0} км", r)}</text>)}
        {pts.slice().reverse().map(({ m, i, x, y }) => (
          <g key={m.id} transform={`translate(${x.toFixed(1)} ${y.toFixed(1)})`} className={m.id === mineId ? 'mine' : i < 9 ? 'top' : 'rest'}>
            <circle r={m.id === mineId ? 20 : i < 9 ? 16 : 7} />
            {(i < 9 || m.id === mineId) && <text y="6">{m.id === mineId ? '★' : i + 1}</text>}
          </g>
        ))}
        <circle cx="0" cy="0" r="13" className="me" />
      </svg>
    </div>
  );
}

/** «Мечеть к Асру» under the prayer times on /prayer: a small map, the nearest (or my) mosque, a route. */
export function PrayerMosque({ state, today, next, moreHref }: { state: AppState; today: string; next: Anchor | null; moreHref: string }) {
  const mine = mosq(state).mine ?? null;
  const [pos, setPos] = useState<Pos | null>(() => { const p = lastPos(); return p && Date.now() - p.at < 6 * 3600e3 ? p : null; });
  const [list, setList] = useState<Near[] | null>(null);
  const [st, setSt] = useState<'idle' | 'busy' | 'denied' | 'error' | 'ok'>('idle');
  // The phone is far from the city chosen for prayer times (planning a trip, a friend's city):
  // show mosques around that city's centre instead, without the blue dot.
  const city = here(state, today);
  const near = (p: Pos): Pos => (distanceKm(p, city) > 30 ? { lat: city.lat, lng: city.lng, at: p.at } : p);
  const run = async (p0: Pos) => {
    const p = near(p0);
    setPos(p); setSt('busy');
    try { setList(sortNear(await findMosques(p), p)); setSt('ok'); } catch { setSt('error'); }
  };
  // Location already allowed: show straight away; otherwise wait for a tap, never a surprise prompt.
  useEffect(() => {
    if (pos) { run(pos); return; } // the cached list comes back at once
    locate(true).then((p) => { if (p) run(p); });
  }, [city.lat, city.lng]); // eslint-disable-line react-hooks/exhaustive-deps
  const atCity = !!pos && pos.lat === city.lat && pos.lng === city.lng;
  const ask = async () => { setSt('busy'); const p = await locate(false); if (p) run(p); else setSt('denied'); };

  const all = list ?? [];
  const mineNear = mine && pos ? { ...mine, km: sortNear([mine], pos, 1e6)[0].km } : null;
  const top: Near | null = mineNear && mineNear.km <= 5 ? mineNear : all[0] ?? null;
  const shown = [...(mineNear && mineNear.km <= 5 && !all.some((m) => m.id === mineNear.id) ? [mineNear] : []), ...all.slice(0, 4)];
  const label = next ? _tj("Мечеть к {0}", ANCHOR_LABEL[next].ru) : _t("Мечеть рядом");
  return (
    <div className="h-card pm-card">
      <small className="sv-lbl">{label}</small>
      {st !== 'ok' && (
        <>
          {st === 'idle' && <p className="tiny">{_t("Покажу ближайшие мечети на карте, с расстоянием и маршрутом.")}</p>}
          {st === 'busy' && <p className="tiny">{_t("Ищу мечети рядом…")}</p>}
          {st === 'denied' && <p className="tiny">{_t("Телефон не дал место. Разреши геолокацию в настройках браузера.")}</p>}
          {st === 'error' && <p className="tiny">{_t("Сервис карт сейчас не отвечает. Попробуй через минуту.")}</p>}
          {st !== 'busy' && <button type="button" className="mq-go" onClick={ask}><IcT t={_t("📍 Показать мечети рядом")} /></button>}
        </>
      )}
      {st === 'ok' && pos && (
        <>
          {atCity && <p className="tiny">{_tj("Мечети около центра: {0}", city.place)}</p>}
          <GMap key={`${pos.lat},${pos.lng}`} me={atCity ? null : pos} center={pos} height={170} fit={4} pts={mapPts(shown, all, mine?.id)} onSel={() => { location.href = moreHref; }}
            fallback={null} />
          {top ? (
            <div className="pm-row">
              <span className="mq-txt">
                <b>{top.id === mine?.id ? '★ ' : ''}{mosqueName(top)}</b>
                <small>{[distLabel(top.km), wayLabel(top.km)].join(' · ')}<Extra m={top} /></small>
              </span>
              <a className="mq-go" href={routeUrl(top, top.km)} target="_blank" rel="noopener noreferrer">{_t("Маршрут")}</a>
            </div>
          ) : <p className="tiny">{_t("В радиусе 3 км мечетей на карте нет.")}</p>}
          <a className="ghost-btn sv-link" href={moreHref}>{_t("Все мечети рядом на карте")}</a>
        </>
      )}
    </div>
  );
}
