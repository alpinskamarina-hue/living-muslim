// «Поделиться анкетой никаха» (mockup approved 05.12.2026, supabase/nikah-share.sql).
// In «Мой никах»: «Анкета готова» after saving, a share sheet (WhatsApp, Telegram, a picture for stories, the link),
// «Показать в моих кругах», and the numbers of the link with «Закрыть ссылку».
// /nikah/a/<code>: the profile by the link, without a name or a contact; «Интересна» needs signing in and one's own profile.
import { useEffect, useState } from 'react';
import { _t, _tj } from '../i18n';
import { authMe } from '../auth';
import { ensureMe, myCircles, kindOf } from '../cloud';
import { track } from '../usage';
import { shareCard } from '../share';
import { refreshNikah, useNikahMe, useNikahReady, type NkMine, type NkData } from '../nikah';
import { show, type NkMine2 } from '../nikahOpen';
import { pillsOf, whoName } from './NikahOpen';
import { Arch } from './NikahArch';
import { CAME, FROM, getK, saveFull, setK, shareClose, shareLike, shareLink, sharePeek, shareStats, shareUrl, useNikahShareReady, type NkPeek, type NkShareStats } from '../nikahShare';

const whoOf = (g: 'm' | 'f', d: NkData) => whoName(g, d);
const seekOf = (g: 'm' | 'f') => (g === 'f' ? _t("ищет мужа") : _t("ищет жену"));
const shortPills = (g: 'm' | 'f', d: NkData) => [d.city, d.prayer && _tj("намаз {0}", show('prayer', d.prayer, g)), d.madhab && d.madhab !== 'any' ? show('madhab', d.madhab, g) : ''].filter(Boolean) as string[];

// ── In «Мой никах» ──
export function ShareBox({ mine, m2, fresh, onNear, onClose }: { mine: NkMine; m2: NkMine2 | null; fresh: boolean; onNear: () => void; onClose: () => void }) {
  const ready = useNikahShareReady();
  const [st, setSt] = useState<NkShareStats | null>(null);
  const [sheet, setSheet] = useState(false);
  const [circ, setCirc] = useState(false);
  useEffect(() => { if (ready) void shareStats().then(setSt); }, [ready, sheet]);
  if (!ready) return null;
  const shown = mine.active && (mine.gender === 'm' || mine.wali_ok || Boolean(m2?.self_wali)) && (!m2?.mh || m2.mh === 'ok');
  return (
    <div className="nko nksh">
      {fresh && (
        <div className="nksh-ready">
          <b>{_t("✓ Анкета готова")}</b>
          <span>{_t("Ма ша Аллах. Теперь её можно показать тем, кто может знать подходящего человека.")}</span>
          <button type="button" className="link-btn" onClick={onClose} aria-label={_t("Закрыть")}>✕</button>
        </div>
      )}
      <div className="nko-card">
        <b>{_t("Поделиться анкетой")}</b>
        <small>{_t("Ссылка без фамилии и контактов, имя только если оно указано в анкете. Фото только при выборе «Видно».")}</small>
        {!shown && <p className="nko-note">{!mine.active ? _t("Анкета скрыта: по ссылке её не увидят.") : m2?.mh && m2.mh !== 'ok' ? _t("По ссылке и в кругах анкету увидят после проверки Мухтасиба.") : _t("По ссылке анкету увидят после подтверждения вали или если ты выберешь «Решаю сама».")}</p>}
        <button type="button" className="nko-btn" onClick={() => setSheet(true)}>{_t("Поделиться анкетой")}</button>
        <button type="button" className="nko-gh" onClick={() => setCirc((x) => !x)}>{_t("Показать в моих кругах")}</button>
        {fresh && m2 && !m2.listed && <button type="button" className="nko-gh nksh-gap" onClick={onNear}>{mine.gender === 'm' ? _t("Анкеты сестёр рядом с тобой") : _t("Анкеты братьев рядом с тобой")}</button>}
      </div>
      {circ && <CirclesPick mine={mine} m2={m2} onDone={() => setCirc(false)} />}
      {st && (
        <div className="nko-card">
          <b>{_t("Моя ссылка")}</b>
          <div className="nksh-nums">
            <span><i>{st.opens}</i>{_t("открыли")}</span>
            <span><i>{st.joins}</i>{_t("заполнили анкету")}</span>
            <span><i>{st.likes}</i>{mine.gender === 'f' ? _t("«Интересна»") : _t("«Интересен»")}</span>
          </div>
          <code className="nk-wl-url">{shareUrl(st.code)}</code>
          <div className="nko-two">
            <button type="button" className="nko-gh" onClick={() => setSheet(true)}>{_t("Поделиться ещё")}</button>
            <button type="button" className="nko-gh red" onClick={async () => { if (confirm(_t("Закрыть ссылку? Кто откроет её, увидит «Анкета больше не ищет пару». Новую ссылку можно сделать потом."))) { await shareClose(); setSt(null); track('nikah', 'share_close'); } }}>{_t("Закрыть ссылку")}</button>
          </div>
        </div>
      )}
      {sheet && <ShareSheet mine={mine} m2={m2} onClose={() => setSheet(false)} />}
    </div>
  );
}

function ShareSheet({ mine, m2, onClose }: { mine: NkMine; m2: NkMine2 | null; onClose: () => void }) {
  const [code, setCode] = useState('');
  const [err, setErr] = useState('');
  const [copied, setCopied] = useState(false);
  useEffect(() => { void shareLink().then((c) => { if (c) setCode(c); else setErr(_t("Не получилось сделать ссылку. Попробуй позже.")); }); }, []);
  const g = mine.gender, d = mine.data;
  const url = code ? shareUrl(code) : '';
  const text = g === 'm'
    ? _t("Ассаляму алейкум. Ищу жену для никаха по сунне. Анкета по ссылке, без контактов. Если знаете подходящую сестру, перешлите ей или её семье:")
    : mine.wali_ok ? _t("Ассаляму алейкум. Ищу мужа для никаха по сунне, с вали. Анкета по ссылке, без контактов. Если знаете подходящего брата, перешлите ему или его семье:")
      : _t("Ассаляму алейкум. Ищу мужа для никаха по сунне. Анкета по ссылке, без контактов. Если знаете подходящего брата, перешлите ему или его семье:");
  const pills = shortPills(g, d);
  const story = async () => {
    track('nikah', 'share_story');
    await shareCard({ theme: 'sand', kicker: _t("Анкета для никаха"), title: whoOf(g, d), body: `${seekOf(g)}\n${pills.join(' · ')}${mine.about ? `\n«${mine.about.slice(0, 140)}»` : ''}`, foot: _t("Без контактов. «Интересна» → «да» → контакты.") }, 'nikah', `${text} ${url}`);
  };
  return (
    <div className="nksh-sheet" role="dialog" aria-label={_t("Поделиться анкетой")}>
      <div className="nksh-in">
        <button type="button" className="link-btn nksh-x" onClick={onClose} aria-label={_t("Закрыть")}>✕</button>
        <b>{_t("Поделиться анкетой")}</b>
        <div className="nksh-prev">
          {m2?.photo === 'open' && m2.pic && <img src={m2.pic} alt="" />}
          <div>
            <small>{_t("Так увидят в WhatsApp")}</small>
            <b>{whoOf(g, d)} · {seekOf(g)}</b>
            <span>{pills.join(' · ')}</span>
          </div>
        </div>
        <p className="tiny">{_t("Без контакта. Ответ приходит в «Мой никах», писать тебе напрямую никто не сможет.")}</p>
        {err && <div className="warn">{err}</div>}
        {!code && !err && <p className="tiny">{_t("Делаю ссылку…")}</p>}
        {code && (
          <>
            <div className="nksh-grid">
              <a className="nko-btn nksh-wa" href={`https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`} target="_blank" rel="noopener" onClick={() => track('nikah', 'share_wa')}>WhatsApp</a>
              <a className="nko-btn nksh-tg" href={`https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`} target="_blank" rel="noopener" onClick={() => track('nikah', 'share_tg')}>Telegram</a>
            </div>
            <button type="button" className="nko-gh" onClick={story}>{_t("Картинка для сторис")}</button>
            <button type="button" className="nko-gh nksh-gap" onClick={() => { void navigator.clipboard?.writeText(`${text} ${url}`).then(() => { setCopied(true); track('nikah', 'share_copy'); }); }}>{copied ? _t("Скопировано") : _t("Скопировать ссылку")}</button>
            <code className="nk-wl-url">{url}</code>
          </>
        )}
      </div>
    </div>
  );
}

function CirclesPick({ mine, m2, onDone }: { mine: NkMine; m2: NkMine2 | null; onDone: () => void }) {
  const all = myCircles();
  const [sel, setSel] = useState<string[]>(mine.circles);
  const [busy, setBusy] = useState(false);
  const flip = (c: string) => setSel((x) => (x.includes(c) ? x.filter((y) => y !== c) : [...x, c]));
  const save = async () => { setBusy(true); await saveFull(mine, m2, { circles: sel }); await refreshNikah(); setBusy(false); track('nikah', 'share_circles'); onDone(); };
  return (
    <div className="nko-card">
      <b>{_t("Показать в моих кругах")}</b>
      {!all.length ? <p className="nko-note">{_t("У тебя пока нет кругов. Вступи в круг или создай свой во вкладке «Круг».")}</p> : (
        <>
          <div className="nk-opts">{all.map((c) => <button key={c.code} type="button" aria-pressed={sel.includes(c.code)} onClick={() => flip(c.code)}>{kindOf(c.kind)?.ic ?? '👥'} {c.title}</button>)}</div>
          <div className="nko-shield">{_t("В круге тебя знают по имени: там анкета будет видна вместе с твоим именем. Выбирай круги, где тебе спокойно.")}</div>
          <p className="nko-note">{_t("В круге появится карточка «Ищет жену/мужа» с кнопкой «Знаю подходящую сестру/брата».")}</p>
          <button type="button" className="nko-btn" disabled={busy} onClick={save}>{busy ? _t("Сохраняю…") : _t("Сохранить")}</button>
        </>
      )}
      <button type="button" className="link-btn" onClick={onDone}>{_t("Отмена")}</button>
    </div>
  );
}

// ── /nikah/a/<code> ──
export function NikahLinkPage({ code, gate, onMy }: { code: string; gate: () => boolean; onMy: () => void }) {
  const [p, setP] = useState<NkPeek | 'net' | null>(null);
  const [msg, setMsg] = useState('');
  const [need, setNeed] = useState(false);
  const [busy, setBusy] = useState(false);
  const signed = Boolean(authMe());
  const ready = useNikahReady();
  const me = useNikahMe(ready && signed);
  useEffect(() => {
    const seen = getK(`lm.nk.seen.${code}`);
    void sharePeek(code, !seen).then((x) => { setP(x); if (!seen && x !== 'net' && x.state === 'ok') setK(`lm.nk.seen.${code}`, '1'); });
    track('nikah', 'share_open');
  }, [code]);
  // Who has no profile yet: when they fill one, the link counts «заполнил анкету».
  useEffect(() => { if (p && p !== 'net' && p.state === 'ok' && (!signed || (me && !me.mine))) setK(CAME, code); }, [p, signed, me?.mine]); // eslint-disable-line react-hooks/exhaustive-deps

  const like = async () => {
    if (!gate()) { setK(FROM, code); return; }
    setBusy(true);
    try { await ensureMe(authMe()?.name || ''); } catch { /* */ }
    const r = await shareLike(code);
    setBusy(false);
    if (r === 'ok') { setK(FROM, ''); track('nikah', 'share_like'); setMsg(p && p !== 'net' && p.state === 'ok' && p.wali ? _t("Отправлено ей и её вали. Ответ увидишь в «Мой никах».") : _t("Отправлено. Ответ увидишь в «Мой никах».")); }
    else if (r === 'profile') { setK(FROM, code); setNeed(true); }
    else setMsg(r === 'age' ? _t("Сначала подтверди, что тебе есть 18: «Мой никах», «Подтвердить возраст».") : r === 'check' ? _t("«Интересна» откроется, когда твою анкету одобрят. Обычно это до 10 минут.") : r === 'limit' ? _t("На сегодня хватит: не больше 10 в день.") : r === 'poly' ? _t("Эта анкета не подходит по ответу о второй жене.") : _t("Анкета больше не доступна."));
  };
  // Back from signing in after pressing «Интересна».
  useEffect(() => { if (signed && p && p !== 'net' && p.state === 'ok' && getK(FROM) === code && !msg && !need) void like(); }, [signed, p]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!p) return <p className="page-sub">{_t("Загружаю…")}</p>;
  if (p === 'net') return <div className="h-card nks-in"><p>{_t("Не получилось открыть ссылку. Проверь интернет и попробуй ещё раз.")}</p></div>;
  if (p.state !== 'ok') {
    return (
      <div className="nko">
        <Arch t={_t("Анкета больше не ищет пару")} s={_t("Человек закрыл ссылку или скрыл анкету.")} />
        <div className="nko-in">
          <p className="nko-note">{_t("Да облегчит Аллах путь каждому, кто ищет никах. Посмотри анкеты рядом с тобой: это бесплатно и без контактов.")}</p>
          <button type="button" className="nko-btn" onClick={onMy}>{_t("Анкеты рядом с тобой")}</button>
        </div>
      </div>
    );
  }
  const g = p.gender;
  const myG = me?.mine?.gender;
  const same = Boolean(myG && myG === g);
  const url = shareUrl(code);
  const fwd = g === 'f' ? _t("Посмотри анкету сестры для никаха (без контактов). Если подходит, нажми «Интересна»:") : _t("Посмотри анкету брата для никаха (без контактов). Если подходит, нажми «Интересен»:");
  const forward = async () => {
    track('nikah', 'share_fwd');
    try { if (navigator.share) { await navigator.share({ text: fwd, url }); return; } } catch { return; }
    window.open(`https://wa.me/?text=${encodeURIComponent(`${fwd} ${url}`)}`, '_blank', 'noopener');
  };
  const pills = pillsOf(p.data, g);
  return (
    <div className="nko">
      <Arch t={`${whoOf(g, p.data)} · ${seekOf(g)}`} s={[p.data.city, p.wali ? _t("с вали") : ''].filter(Boolean).join(' · ')} />
      <div className="nko-in">
        {p.pic && <div className="nko-arch big" onContextMenu={(e) => e.preventDefault()}><img src={p.pic} alt="" draggable={false} /></div>}
        <div className="nko-card">
          <div>{pills.map((x) => <span key={x.k} className="nko-pill">{x.t}</span>)}</div>
          {p.about && <q className="nko-about">{p.about}</q>}
          {p.wali && <p className="nko-note">{_t("С ней вали: твой интерес и её ответ проходят и через него.")}</p>}
        </div>
        {msg && <p className="nko-note nko-ok">{msg}</p>}
        {need && (
          <div className="nko-shield">
            <b>{_t("Сначала своя анкета")}</b><br />
            {_t("Анкету видят только те, кто заполнил свою. 5 коротких шагов, имя по желанию. После сохранения твой интерес отправим сами.")}
            <button type="button" className="nko-btn" onClick={onMy}>{_t("Заполнить свою анкету")}</button>
          </div>
        )}
        {!msg && !need && !same && <button type="button" className="nko-btn" disabled={busy} onClick={like}>{busy ? _t("Секунду…") : g === 'f' ? _t("Интересна") : _t("Интересен")}</button>}
        {!msg && !need && !same && !signed && <p className="nko-note">{_t("Нужно войти и заполнить свою анкету. Это бесплатно.")}</p>}
        <button type="button" className="nko-gh" onClick={forward}>{g === 'f' ? _t("Знаю подходящего брата · переслать") : _t("Знаю подходящую сестру · переслать")}</button>
        <div className="nko-shield">{_t("Никто не пишет незнакомым: «Интересна» → ответ (и вали, если он есть) → контакты.")}</div>
        <button type="button" className="link-btn" onClick={onMy}>{me?.mine ? _t("Мой никах") : _t("Заполнить свою анкету")}</button>
      </div>
    </div>
  );
}
