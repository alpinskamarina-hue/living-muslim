import { useEffect, useState } from 'react';
import { TeamFace } from './TeamFace';
import { NewsCard } from './AdminKhabar';
import { DraftCard, katibaCfgSet, katibaDay, katibaLoad, type Cfg, type Draft, type KatibaData } from './AdminKatiba';
import { KH_TAG, khTitle, type KhabarState, type KhItem } from '../khabar';
import { ASK_DEFAULT, ASK_LABEL, amsDay, goesAt, okOf, trustSet, withRashid, type Trust, type TrustLvl } from '../trust';

// «Доверие» и «Выйдет само» (08.12.2026, макет /mnt/project-files/team-boost/mockup.png, экраны 1–2): what goes out by
// itself unless the owner stops it, and the trust level of Хабар in his room. Катиба keeps her own «Сама до 12:00».

const hm = (ms: number) => new Date(ms).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Amsterdam' });
function inTime(ms: number) {
  const m = Math.round((ms - Date.now()) / 60000);
  if (m <= 5) return 'сейчас';
  if (m < 60) return `через ${m} мин`;
  if (m < 180) return `через ${Math.floor(m / 60)} ч${m % 60 >= 10 ? ` ${m % 60} мин` : ''}`;
  return hm(ms);
}

/** When Катиба's draft goes out by herself (her «Сама»: at 12:00 the drafts of today, each at its time), 0 if not. */
export function ktGoes(x: Draft, c: Cfg | undefined): number {
  const cc = c ?? {};
  const today = katibaDay(new Date());
  if (!cc.auto || x.status !== 'draft' || x.day !== today || cc.stop === amsDay() || (cc.stop_ids ?? []).includes(x.id)) return 0;
  const ams = new Date().toLocaleString('sv-SE', { timeZone: 'Europe/Amsterdam' });
  const noon = Date.parse(`${amsDay()}T12:00:00Z`) - (Date.parse(`${ams.replace(' ', 'T')}Z`) - Date.now());
  if (Date.now() > noon + 3 * 60000) return 0;
  return Math.max(noon, Date.parse(x.at) || noon);
}

interface Row { key: string; agent: 'khabar' | 'katiba'; at: number; title: string; sub: string; kh?: KhItem; kt?: Draft; rs?: string }

/** «Выйдет само» in «Решить». */
export function AutoOut({ khabar, katiba, reload }: { khabar: KhabarState | null; katiba: KatibaData | null; reload: () => void }) {
  const [open, setOpen] = useState('');
  const [all, setAll] = useState(false);
  const [busy, setBusy] = useState(false);
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 60000); return () => clearInterval(t); }, []);
  const t = khabar?.cfg?.trust;
  const kc = katiba?.cfg;
  const day = amsDay();
  const rows: Row[] = [];
  if (khabar?.cfg?.hired) {
    for (const x of khabar.items) {
      const at = goesAt(x, t, day);
      const rs = at ? '' : withRashid(x, t, day);
      if (!at && !rs) continue;
      const n = x.srcs.length;
      const rv = x.meta?.rv;
      const rvLine = rv?.st === 'ok' ? `Рашид ✓ ${hm(Date.parse(rv.at))}${rv.changed?.length ? ` · поправил ${rv.changed.map((c) => c.f).join(', ')}` : ''}` : 'проверка Рашида ✓';
      rows.push({ key: `kh${x.id}`, agent: 'khabar', at: at || Infinity, kh: x, rs, title: x.kind === 'digest' ? 'Умма за день' : khTitle(x.body),
        sub: x.kind === 'digest' ? 'сводка' : rs || `${(KH_TAG[x.tag] ?? KH_TAG.ummah)[0].toLowerCase()} · ${x.official && n < 2 ? 'официальный источник' : `${n} ${n === 1 ? 'источник' : n < 5 ? 'источника' : 'источников'}`} · ${rvLine}` });
    }
  }
  for (const x of katiba?.drafts ?? []) {
    const at = ktGoes(x, kc);
    if (at) rows.push({ key: `kt${x.id}`, agent: 'katiba', at, kt: x, title: `пост «${khTitle(x.body).slice(0, 70)}»`, sub: 'Катиба · «Сама до 12:00» в правилах' });
  }
  rows.sort((a, b) => (a.at === b.at ? 0 : a.at < b.at ? -1 : 1));
  const stoppedToday = t?.stop === day || kc?.stop === day;
  if (!rows.length && !stoppedToday) return null;
  const stopOne = async (r: Row) => {
    setBusy(true);
    try {
      if (r.kh) await trustSet({ stop_ids: [...(t?.stop_ids ?? []), r.kh.id].slice(-40) });
      else if (r.kt) { const c = (await katibaLoad())?.cfg; await katibaCfgSet({ stop_ids: [...(c?.stop_ids ?? []), r.kt.id].slice(-40) }); }
    } catch { alert('Не сохранилось. Проверь интернет.'); }
    setBusy(false); reload();
  };
  const stopAll = async (on: boolean) => {
    setBusy(true);
    try {
      await trustSet({ stop: on ? day : null });
      await katibaCfgSet({ stop: on ? day : null });
    } catch { alert('Не сохранилось. Проверь интернет.'); }
    setBusy(false); reload();
  };
  const shown = all ? rows : rows.slice(0, 4);
  return (
    <>
      <div className="hq-sec"><span>Выйдет само · {rows.length}</span><i>можно остановить</i></div>
      {stoppedToday && <p className="hq-note">Сегодня всё ждёт тебя: ты остановил «Выйдет само». <button type="button" className="link-btn" disabled={busy} onClick={() => stopAll(false)}>Вернуть</button></p>}
      {shown.map((r) => (
        <div key={r.key} className="hq-dec tbx-row">
          <div className="tbx-line">
            <TeamFace id={r.agent} size={26} />
            <button type="button" className="tbx-main" onClick={() => setOpen(open === r.key ? '' : r.key)}>
              <b>{r.agent === 'khabar' ? 'Хабар' : 'Катиба'} · {r.title}</b>
              <small>{r.sub}</small>
            </button>
            <span className="tbx-at">{r.rs ? 'у Рашида' : inTime(r.at)}</span>
          </div>
          {open === r.key && (r.kh ? <NewsCard x={r.kh} reload={reload} trust={t} /> : r.kt ? <DraftCard d={r.kt} reload={reload} /> : null)}
          <div className="tbx-acts">
            <button type="button" className="link-btn" onClick={() => setOpen(open === r.key ? '' : r.key)}>{open === r.key ? 'Свернуть' : 'Посмотреть'}</button>
            <button type="button" className="link-btn" disabled={busy} onClick={() => stopOne(r)}>Остановить, спросить меня</button>
          </div>
        </div>
      ))}
      {rows.length > 4 && !all && <button type="button" className="link-btn" onClick={() => setAll(true)}>ещё {rows.length - 4} ›</button>}
      {rows.length > 0 && !stoppedToday && <button type="button" className="ghost-btn tbx-stop" disabled={busy} onClick={() => stopAll(true)}>Остановить всё на сегодня</button>}
    </>
  );
}

const LVL: [TrustLvl, string, string][] = [
  ['ask', 'Всегда спрашивать', 'каждая новость ждёт твоего «Опубликовать»'],
  ['rashid', 'После проверки Рашида', 'Рашид смотрит SEO/GEO и одобряет, потом Хабар выкладывает сам через 10 мин'],
  ['hour', 'Сам через час, если ты не остановил', 'новость видна в «Решить» → «Выйдет само», час на то, чтобы остановить'],
  ['now', 'Сам сразу', 'только если ты доверяешь Хабару полностью'],
];

/** «Правила» → «Доверие» in the room of Хабар. */
export function KhabarTrust({ s, reload }: { s: KhabarState | null; reload: () => void }) {
  const [t, setT] = useState<Trust>(s?.cfg?.trust ?? {});
  const [busy, setBusy] = useState(false);
  useEffect(() => { setT(s?.cfg?.trust ?? {}); }, [s]);
  const lvl = t.lvl ?? 'ask';
  const ask = { ...ASK_DEFAULT, ...(t.ask ?? {}) };
  const save = async (p: Partial<Trust>) => {
    const was = t; setT({ ...t, ...p }); setBusy(true);
    try { setT(await trustSet(p)); reload(); } catch { setT(was); alert('Не сохранилось. Проверь интернет.'); }
    setBusy(false);
  };
  const { ok, n } = okOf(t);
  const up = lvl === 'ask' && n >= 10 && ok >= n - 1;
  return (
    <div className="hq-rule tbx-box">
      <b>Как выходят новости</b>
      {t.back && lvl === 'ask' && Date.parse(t.back.at) > Date.now() - 7 * 86400000 && (
        <p className="tbx-back">Хабар вернулся к «Всегда спрашивать»: {t.back.why}. Поднимешь доверие снова, когда правок станет меньше.</p>
      )}
      <div className="tbx-lvls">
        {LVL.map(([k, l, note]) => (
          <button key={k} type="button" aria-pressed={lvl === k} disabled={busy} onClick={() => save({ lvl: k, up_at: k === 'ask' ? t.up_at : new Date().toISOString(), back: k === 'ask' ? t.back : null })}>
            <span>{l}{lvl === k ? ' ✓' : ''}</span>
            <small>{k === lvl && n ? `ты одобрил ${ok} из ${n} последних без правок` : note}</small>
          </button>
        ))}
      </div>
      {up && <p className="tbx-up">Ты одобрил {ok} из {n} последних новостей без правок. Можно доверить Хабару «Сам через час». <button type="button" className="link-btn" disabled={busy} onClick={() => save({ lvl: 'hour', up_at: new Date().toISOString(), back: null })}>Поднять доверие</button></p>}
      <b className="tbx-sub">Всегда спрашивать про</b>
      <div className="tbx-asks">
        {ASK_LABEL.map(([k, l]) => (lvl === 'rashid' && (k === 'one' || k === 'seo')
          ? <label key={k} className="krv-off"><input type="checkbox" checked={false} disabled /> {l} <small>Рашид проверит сам</small></label>
          : <label key={k}><input type="checkbox" checked={ask[k]} disabled={busy} onChange={(e) => save({ ask: { ...ask, [k]: e.target.checked } })} /> {l}</label>
        ))}
      </div>
      {lvl === 'rashid' && <p className="krv-how">Если Рашид вернул новость, Хабар правит её по замечаниям и отдаёт снова. После 2 возвратов новость приходит тебе. Без «✓» Рашида сама ничего не выходит.</p>}
      <small>Откат: если ты поправишь или уберёшь 2 из 5 последних новостей, Хабар сам вернётся к «Всегда спрашивать» и скажет почему.</small>
    </div>
  );
}
