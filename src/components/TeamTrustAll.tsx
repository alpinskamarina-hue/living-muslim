// «Доверие» в Команде (20.12.2026, шаг 2, макет /mnt/project-files/team-trust экраны 1, 5, 6): one screen for what goes
// out by itself at every assistant (green, can be taken back), what only the owner does (red, never changes), the
// notices «доверие снижено» with «Вернуть доверие», and «Всё через меня». The server side is api/_team_trust.js.
import { useEffect, useState } from 'react';
import { TRUST, trustOn, handsLoad, handsOp, sfAutoAt, type HandsCfg, type TrustKey, type TrustCfg } from '../hands';
import { trustSet } from '../trust';
import { katibaCfgSet, type KatibaData } from './AdminKatiba';
import type { KhabarState } from '../khabar';
import type { SafirState } from '../safir';
import type { RashidState } from '../rashid';
import type { BashirState } from '../bashir';
import { TeamFace } from './TeamFace';

const RED: [string, string][] = [
  ['Деньги: оплаты, возвраты, подписки, бюджет видео сверх лимита', 'Хазин, Сафир'],
  ['Письма людям и партнёрам', 'Амин: черновик готов, «Отправить» жмёшь ты'],
  ['Ответы в чужих сетях от твоего имени', 'Башир'],
  ['Удаление навсегда', 'любые данные и посты старше 48 часов'],
  ['Код и база на основной сайт', 'Claude, после твоего «Выложить»'],
  ['Курсы о вере, никах, жалобы на людей', 'Муаллим, Мухтасиб: как сейчас'],
  ['Новости о войнах, сборах денег, с одним источником', 'Хабар спрашивает всегда'],
  ['Ролики в Instagram и YouTube', 'Сафир: видео и деньги, пока по твоей кнопке'],
];

function Sw({ on, set, label, dis }: { on: boolean; set: (v: boolean) => void; label: string; dis?: boolean }) {
  return <button type="button" role="switch" aria-checked={on} aria-label={label} disabled={dis} className={`hnd-sw${on ? ' on' : ''}`} onClick={() => set(!on)}><i /></button>;
}

interface Props { safir: SafirState | null; khabar: KhabarState | null; katiba: KatibaData | null; rashid: RashidState | null; bashir: BashirState | null; reload: () => void }

export function TeamTrustAll({ safir, khabar, katiba, rashid, bashir, reload }: Props) {
  const [cfg, setCfg] = useState<HandsCfg | null>(null);
  const [miss, setMiss] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => { handsLoad(1).then((x) => { setCfg(x?.cfg || {}); setMiss(!x); }).catch(() => setMiss(true)); }, []);
  const tr: TrustCfg = cfg?.trust || {};
  const put = async (t: TrustCfg) => {
    setCfg((c) => ({ ...(c || {}), trust: t }));
    const r = await handsOp({ act: 'set', cfg: { trust: t } });
    if (r.cfg) setCfg(r.cfg);
  };
  const setK = (k: TrustKey, v: boolean) => {
    const back = { ...(tr.back || {}) };
    if (v) delete back[k];
    void put({ ...tr, [k]: v, back, ...(v ? { up: { ...(tr.up || {}), [k]: new Date().toISOString() } } : {}) });
  };
  const khLvl = khabar?.cfg?.trust?.lvl || 'ask';
  const khOn = khLvl !== 'ask';
  const ktOn = Boolean(katiba?.cfg?.auto);
  const setKh = async (v: boolean) => { setBusy(true); try { await trustSet({ lvl: v ? 'rashid' : 'ask', back: null }); } catch { alert('Не сохранилось.'); } setBusy(false); reload(); };
  const setKt = async (v: boolean) => { setBusy(true); try { await katibaCfgSet({ ...(katiba?.cfg || {}), auto: v }); } catch { alert('Не сохранилось.'); } setBusy(false); reload(); };
  const allOff = async () => {
    setBusy(true);
    await put({ ...tr, all_off: true });
    try { if (khOn) await trustSet({ lvl: 'ask' }); if (ktOn) await katibaCfgSet({ ...(katiba?.cfg || {}), auto: false }); } catch { /* the switches above show what stayed */ }
    setBusy(false); reload();
  };
  // what each green action takes off «Ждут тебя» right now
  const now = Date.now();
  const gain: Record<string, number> = {
    safir_tg: (safir?.items || []).filter((x) => sfAutoAt(x, { trust: { ...tr, all_off: false, safir_tg: true } }, now)).length,
    rashid_week: (rashid?.tasks?.list || []).filter((y) => y.st === 'new').length,
    bashir_old: (bashir?.items || []).filter((x) => x.status === 'draft' && Date.parse(x.created || '') < now - 3 * 86400000).length,
    khabar: (khabar?.items || []).filter((x) => x.status === 'draft').length,
  };
  const row = (k: TrustKey) => {
    const t = TRUST[k];
    const on = trustOn(cfg, k);
    return (
      <div key={k} className="hnd-hand g">
        <span>{t.ru}{gain[k] ? <em className="hnd-gain">−{gain[k]} в очереди</em> : null}<small>{t.sub}</small></span>
        <Sw on={on} label={t.ru} dis={!cfg || tr.all_off} set={(v) => setK(k, v)} />
      </div>
    );
  };
  const downs = (Object.keys(TRUST) as TrustKey[]).filter((k) => tr.back?.[k] && !trustOn(cfg, k));
  return (
    <div className="hnd">
      <p className="tiny hnd-lead">Безопасное и обратимое выходит само в своё время: заранее видно в «Решить → Выйдет само» с «Остановить», после выхода можно «Снять» 24 часа (Команда → Руки → журнал). Рискованное только твоей кнопкой.</p>
      {miss && <p className="hq-note">Доверие ещё не включено: нужен SQL team-trust.sql. Пока команда спрашивает тебя, как раньше.</p>}
      {tr.all_off
        ? <div className="hnd-card hnd-alloff"><b>Сейчас всё через тебя.</b> Команда ничего не выпускает сама.<div className="hnd-acts"><button type="button" className="hnd-p" onClick={() => void put({ ...tr, all_off: false })}>Включить доверие снова</button></div></div>
        : <button type="button" className="hnd-allbtn" disabled={busy || !cfg} onClick={() => void allOff()}>Всё через меня</button>}
      {downs.map((k) => (
        <div key={k} className="hnd-card hnd-down">
          <p className="hnd-apply-h"><TeamFace id={TRUST[k].agent} size={20} /> <b>Доверие снижено:</b> {TRUST[k].ru}</p>
          <p className="tiny">Ты снял за неделю 2 или больше. Почему: {tr.back?.[k]?.why}. Пока снова спрашиваю тебя.</p>
          <div className="hnd-acts"><button type="button" className="hnd-p" onClick={() => setK(k, true)}>Вернуть доверие</button><button type="button" onClick={() => void put({ ...tr, back: { ...(tr.back || {}), [k]: undefined } })}>Пусть спрашивает</button></div>
        </div>
      ))}
      <section className="hnd-card">
        <h5 className="hnd-h g"><TeamFace id="safir" size={18} /> Сафир</h5>
        {row('safir_tg')}{row('safir_typo')}
        <h5 className="hnd-h g"><TeamFace id="khabar" size={18} /> Хабар</h5>
        <div className="hnd-hand g"><span>Новость, которую Рашид проверил ✓{khOn ? null : gain.khabar ? <em className="hnd-gain">−{gain.khabar} в очереди</em> : null}<small>уровень «После Рашида»{khLvl !== 'ask' && khLvl !== 'rashid' ? ` (сейчас «${khLvl === 'hour' ? 'через час' : 'сразу'}»)` : ''}; войны, сборы денег, один источник ждут тебя</small></span><Sw on={khOn} label="Хабар после Рашида" dis={busy || !khabar || tr.all_off} set={(v) => void setKh(v)} /></div>
        <h5 className="hnd-h g"><TeamFace id="katiba" size={18} /> Марьям Катиба</h5>
        <div className="hnd-hand g"><span>Пост в главный круг<small>сама до 12:00; что вышло, видно в журнале с «Снять»</small></span><Sw on={ktOn} label="Катиба сама" dis={busy || !katiba || tr.all_off} set={(v) => void setKt(v)} /></div>
        <h5 className="hnd-h g"><TeamFace id="rashid" size={18} /> Рашид</h5>
        {row('rashid_week')}
        <h5 className="hnd-h g"><TeamFace id="bashir" size={18} /> Башир</h5>
        {row('bashir_old')}
      </section>
      <section className="hnd-card">
        <h5 className="hnd-h n">Всегда только ты</h5>
        {RED.map(([t, s]) => <div key={t} className="hnd-hand n"><span>{t}<small>{s}</small></span></div>)}
      </section>
      <p className="tiny">Доверие падает само: 2 «Снять» или «Откатить» одного вида за неделю → это снова ждёт тебя, и Хадиджа скажет почему.</p>
    </div>
  );
}
