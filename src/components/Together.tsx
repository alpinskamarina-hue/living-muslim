// «Делать вместе» (mockup approved 05.12.2026, /mnt/project-files/services-together/mockup.png).
// TgStart: the card under a finished service (azkar first) → the sheet (how long, new circle or mine) → the intention
// check → the share sheet with a personal link. TgBar: the shared deed at the top of the circle's chat.
import { useState } from 'react';
import type { AppState } from '../types';
import type { Member, Reacts } from '../circle';
import { authMe } from '../auth';
import { cloudMe, createCircle, myCircles, signupName, currentCircle } from '../cloud';
import { addDays, fromKey, plural } from '../dates';
import { _t, _tj, LOC } from '../i18n';
import { track } from '../usage';
import { Niyyah, SvcShare, type ShareSpec } from './SvcShare';
import { TG_KINDS, fastSpan, myTogether, setTogether, startKhatm, tgDay, tgEnd, tgHit, tgLink, tgMine, tgOf, tgOver, tgSync, type TgKind, type Together } from '../together';
import { azkarNow } from '../azkar';
import type { KhatmApi } from '../khatm';
import { ResultShare } from './ResultShare';
import { khatmDoneSpec } from './SvcSpecs';
import { KhatmSection } from './Khatm';

const dayN = (n: number) => plural(n, _t("день"), _t("дня"), _t("дней"));

/** The message and the card for an invite to a deed. */
export function tgSpec(code: string, t: Together): ShareSpec {
  const K = TG_KINDS[t.k];
  const len = t.n > 0 ? `${t.n} ${dayN(t.n)}` : '';
  return {
    s: t.k === 'fast' ? 'ramadan' : t.k, sec: t.k, url: tgLink(code, t), head: _t("Позвать вместе"), kick: _t("Вместе"), foot: len || _t("Каждый день"),
    body: <><b className="sv-pc-h">{len ? `${K.title()} · ${len}` : K.title()}</b><small>{t.by ? _tj("{0} зовёт тебя: {1}", t.by, K.what()) : K.what()}</small></>,
    text: K.invite(t.n, dayN(t.n || 30)),
    noPic: true,
  };
}

const myName = () => (cloudMe()?.name || signupName() || authMe()?.name || '').trim();

/** The card under a finished service: «Читать вместе легче». */
export function TgStart({ k, state, today }: { k: TgKind; state: AppState; today: string }) {
  const K = TG_KINDS[k];
  const [step, setStep] = useState<'' | 'sheet' | 'ny' | 'share'>('');
  const fs = k === 'fast' ? fastSpan(today) : null;
  const [n, setN] = useState(k === 'quran' ? 30 : K.lens[0] ?? 0);
  const circles = myCircles().filter((c) => !myTogether(c.code));
  const [where, setWhere] = useState<string>('new');
  const [name, setName] = useState(myName());
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [made, setMade] = useState<{ code: string; t: Together } | null>(null);
  if (k === 'fast' && !fs) return null;
  const run = async () => {
    if (name.trim().length < 2) { setErr(_t("Напиши имя, хотя бы две буквы.")); return; }
    setBusy(true); setErr('');
    try {
      const code = where === 'new' ? await createCircle(name.trim(), K.title(), 'other') : where;
      const t: Together = { k, s: fs ? fs.s : today, n: fs ? fs.n : n, by: name.trim().split(' ')[0], at: new Date().toISOString() };
      setTogether(code, t);
      if (k === 'quran') await startKhatm(code, t);
      await tgSync(state, today);
      track(k, where === 'new' ? 'tg_new' : 'tg_add');
      setMade({ code, t });
      setStep(K.worship ? 'ny' : 'share');
    } catch { setErr(_t("Нет связи с сервером. Проверь интернет и попробуй ещё раз.")); }
    setBusy(false);
  };
  return (
    <>
      <div className="tg-card">
        <b>{K.card()[0]}</b>
        <p>{K.card()[1]}</p>
        <button type="button" className="pri-btn" onClick={() => { track(k, 'tg_open'); setStep('sheet'); }}>{K.card()[2]}</button>
      </div>
      {step === 'sheet' && (
        <>
          <div className="dim hs-dim" onClick={() => setStep('')} />
          <div className="sheet hs-sheet tg-sheet" role="dialog" aria-modal="true" aria-label={K.title()}>
            <span className="em-grab" aria-hidden="true" />
            <b className="sv-sh-h">{K.title()}</b>
            <p className="tg-sub">{K.sub()}</p>
            {K.lens.length > 0 && <>
              <small className="fd-lbl">{k === 'quran' ? _t("За сколько дней") : _t("Сколько дней")}</small>
              <div className="tg-pills" role="group">
                {K.lens.map((x) => <button key={x} type="button" aria-pressed={n === x} onClick={() => setN(x)}>{x ? `${x} ${dayN(x)}` : _t("Без срока")}</button>)}
              </div>
            </>}
            {fs && <p className="tg-sub">{_tj("С {0}, {1}", fromKey(fs.s).toLocaleDateString(LOC, { day: 'numeric', month: 'long' }), `${fs.n} ${dayN(fs.n)}`)}</p>}
            <small className="fd-lbl">{_t("Где")}</small>
            <button type="button" className="tg-opt" aria-pressed={where === 'new'} onClick={() => setWhere('new')}><i /><span><b>{_tj("Новый круг «{0}»", K.title())}</b><small>{_t("Только ты и те, кого позовёшь")}</small></span></button>
            {circles.slice(0, 4).map((c) => (
              <button key={c.code} type="button" className="tg-opt" aria-pressed={where === c.code} onClick={() => setWhere(c.code)}><i /><span><b>{_tj("В мой круг «{0}»", c.title)}</b><small>{_t("Круг увидит общее дело")}</small></span></button>
            ))}
            {!myName() && (
              <label className="cl-f tg-name"><span>{_t("Как тебя будут видеть в кругу")}</span><input value={name} maxLength={40} placeholder={_t("Имя")} onChange={(e) => setName(e.target.value)} /></label>
            )}
            <button type="button" className="pri-btn" disabled={busy} onClick={run}>{busy ? _t("Создаю…") : where === 'new' ? _t("Создать и позвать") : _t("Добавить и позвать")}</button>
            {err && <p className="hs-note" role="alert">{err}</p>}
            <p className="fp-note">{_t("Бесплатно. Друг откроет приглашение без входа.")}</p>
          </div>
        </>
      )}
      {step === 'ny' && <Niyyah sec={k} onGo={() => setStep('share')} onStop={() => setStep('')} />}
      {step === 'share' && made && <SvcShare spec={tgSpec(made.code, made.t)} onClose={() => setStep('')} />}
      {made && step === '' && (
        <a className="ghost-btn tg-open" href={`/app/?tab=circle`} onClick={() => { try { sessionStorage.setItem('lm.tab', 'circle'); } catch { /* */ } }}>{_t("Открыть круг ›")}</a>
      )}
    </>
  );
}

/** What the friend sees on the invite page (the app's «Приглашение»), above «Вступить в круг». */
export function TgInvite({ t }: { t: Together }) {
  const K = TG_KINDS[t.k];
  return (
    <div className="tg-inv">
      <small>{t.by ? _tj("{0} зовёт тебя", t.by) : _t("Тебя зовут")}</small>
      <b>{t.n > 0 ? `${K.title()} · ${t.n} ${dayN(t.n)}` : K.title()}</b>
      <ul>
        <li>{K.how()}</li>
        {t.k !== 'quran' && <li>{_tj("В круге видно только «{0}»", K.did())}</li>}
        <li>{_t("Можно мягко напомнить тому, кто забыл")}</li>
        {t.n > 0 && t.k !== 'quran' && <li>{_t("Через {0} {1} общий итог", t.n, dayN(t.n))}</li>}
      </ul>
      <a className="link-btn" href={K.href}>{K.look()}</a>
    </div>
  );
}

/** The shared deed at the top of the circle's chat, and its sheet. */
export function TgBar({ members, names, me, reacts, today, state, nudge, khatm }: {
  members: Member[]; names: Record<string, { name: string }>; me: string; reacts: Reacts; today: string; state: AppState;
  nudge: (to: string, day: string) => void; khatm?: KhatmApi;
}) {
  const code = currentCircle()?.code;
  const t = tgOf(members, code);
  const [open, setOpen] = useState(false);
  const [share, setShare] = useState<false | 'ny' | true>(false);
  if (!t || !code) return null;
  const K = TG_KINDS[t.k];
  const over = tgOver(t, today);
  const last = over ? tgEnd(t) : today;
  const dn = Math.min(tgDay(t, last), t.n || 9999);
  const nm = (id: string) => (names[id]?.name || _t("Участник")).split(' ')[0];
  // mine come from this phone (fresher than my member doc)
  const hit = (m: Member, part: string, d: string) => (m.id === me ? tgMine(state, t.k, part, d) : tgHit(m, part, d));
  const part = (t.k === 'azkar' && K.parts.find((p) => p.id === azkarNow(state, today).part)) || K.parts[0];
  const doneNow = members.filter((m) => hit(m, part.id, today)).length;
  const days = Array.from({ length: Math.min(7, t.n || 7) }, (_, i) => addDays(t.n && t.n <= 7 ? t.s : addDays(last, -6), i));
  const full = (m: Member, d: string) => K.parts.filter((p) => hit(m, p.id, d)).length;
  // the whole circle together, over the deed's days (or the last 7)
  const span = t.n > 0 ? Array.from({ length: Math.min(t.n, tgDay(t, last)) }, (_, i) => addDays(t.s, i)) : days;
  const got = members.reduce((a, m) => a + span.reduce((b, d) => b + full(m, d), 0), 0);
  const all = members.length * span.length * K.parts.length;
  const nudged = (to: string) => reacts[me]?.[`n:${to}`]?.day === today;
  const again = (n: number) => { const x: Together = { k: t.k, s: today, n, by: nm(me), at: new Date().toISOString() }; setTogether(code, x); track(t.k, 'tg_again'); location.reload(); };
  const sorted = [...members].sort((a, b) => (a.id === me ? -1 : b.id === me ? 1 : 0));
  const go = () => { setOpen(false); window.dispatchEvent(new CustomEvent('lm:tg', { detail: t.k })); };
  if (t.k === 'quran') {
    // the deed is the circle's khatm: the bar shows how many juz are read, the sheet is the khatm itself
    const read = new Set<number>();
    if (khatm) for (const u of Object.values(khatm.juz)) for (const v of Object.values(u)) (v.done ?? []).forEach((j) => read.add(j));
    return (
      <>
        <button type="button" className="um-call tg-bar" onClick={() => { track(t.k, 'tg_bar'); setOpen(true); }}>
          <i aria-hidden="true">📖</i>
          <span><small>{t.n > 0 && !over ? _t("{0} · день {1} из {2}", K.title(), dn, t.n) : K.title()}</small>
            <b>{_t("Прочитано {0} из 30 джузов", read.size)}</b></span>
          <em>{_t("Открыть ›")}</em>
        </button>
        {read.size >= 30 && <ResultShare id={`khatm-${code}`} tag="circle" title={_t("Позвать на следующий хатм")} sub={_t("Без имён и без того, кто сколько прочитал")}
          card={{ kick: _t("Хатм"), h: _t("Наш круг прочитал Коран целиком"), p: _t("Начни хатм со своими, каждый берёт джузы") }}
          adv={_t("хатм вместе")} btn={_t("Позвать")} spec={khatmDoneSpec()} />}
        {open && (
          <>
            <div className="dim" onClick={() => setOpen(false)} />
            <div className="sheet tg-sheet tg-khatm" role="dialog" aria-modal="true" aria-label={K.title()}>
              <span className="em-grab" aria-hidden="true" />
              {khatm && <KhatmSection api={khatm} today={today} nameOf={(id) => names[id]?.name || khatm.names[id] || _t("Участник")} />}
              <button type="button" className="pri-btn" onClick={go}>{_t("Открыть Коран")}</button>
              <button type="button" className="ghost-btn" onClick={() => setShare('ny')}>{_t("Позвать ещё людей")}</button>
            </div>
          </>
        )}
        {share === 'ny' && <Niyyah sec={t.k} onGo={() => setShare(true)} onStop={() => setShare(false)} />}
        {share === true && <SvcShare spec={tgSpec(code, t)} onClose={() => setShare(false)} />}
      </>
    );
  }
  return (
    <>
      <button type="button" className="um-call tg-bar" onClick={() => { track(t.k, 'tg_bar'); setOpen(true); }}>
        <i aria-hidden="true">{part.ic}</i>
        <span><small>{over ? _t("{0} · итог", K.title()) : t.n > 0 ? _t("{0} · день {1} из {2}", K.title(), dn, t.n) : K.title()}</small>
          <b>{over ? _t("Вместе: {0} из {1}", got, all) : _t("{0} сегодня: {1} из {2}", part.label(), doneNow, members.length)}</b></span>
        <em>{_t("Открыть ›")}</em>
      </button>
      {open && (
        <>
          <div className="dim" onClick={() => setOpen(false)} />
          <div className="sheet tg-sheet" role="dialog" aria-modal="true" aria-label={K.title()}>
            <span className="em-grab" aria-hidden="true" />
            {over ? (
              <div className="tg-end">
                <span aria-hidden="true">🌿</span>
                <b>{t.k === 'azkar' ? _t("Вы читали вместе {0} {1}", t.n, dayN(t.n)) : _t("{0} {1} вместе позади", t.n, dayN(t.n))}</b>
                <p>{t.k === 'azkar' ? _t("Круг вместе: {0} из {1} азкаров. Да примет Аллах от всех.", got, all) : K.worship ? _t("Круг вместе: {0} из {1} отметок. Да примет Аллах от всех.", got, all) : _t("Круг вместе: {0} из {1} отметок. МашаАллах!", got, all)}</p>
                <button type="button" className="pri-btn" onClick={() => again(30)}>{_t("Продолжить ещё 30 дней")}</button>
                <button type="button" className="ghost-btn" onClick={() => setShare(K.worship ? 'ny' : true)}>{_t("Позвать ещё людей")}</button>
                <p className="fp-note">{_t("Без мест «первый» и «последний». Только общее число круга.")}</p>
              </div>
            ) : (
              <>
                <div className="tg-h"><b>{part.ic} {_t("{0} сегодня", part.label())}</b><em>{_t("{0} из {1}", doneNow, members.length)}</em></div>
                <small className="tg-sub">{t.n > 0 ? _tj("День {0} из {1}. Видно только «{2}» или нет.", dn, t.n, K.did()) : _tj("Видно только «{0}» или нет.", K.did())}</small>
                {sorted.map((m) => {
                  const ok = hit(m, part.id, today);
                  return (
                    <div key={m.id} className="tg-mem">
                      <span className="tg-av">{nm(m.id).slice(0, 1).toUpperCase()}</span>
                      <span className="tg-t"><b>{m.id === me ? _t("Ты") : nm(m.id)}</b><small>{ok ? K.did() : _t("ещё не отметил")}</small></span>
                      <span className="tg-dots" aria-hidden="true">{days.map((d) => { const f = full(m, d); return <i key={d} className={d > today ? '' : f >= K.parts.length ? 'd' : f ? 'h' : d === today ? 'n' : ''} />; })}</span>
                      {m.id !== me && !ok && (
                        <button type="button" className="tg-nudge" disabled={nudged(m.id)} onClick={() => { track(t.k, 'tg_nudge'); nudge(m.id, today); }}>{nudged(m.id) ? _t("✓") : _t("🔔 Напомнить")}</button>
                      )}
                    </div>
                  );
                })}
                <button type="button" className="pri-btn" onClick={go}>{t.k === 'azkar' ? (hit(sorted[0], part.id, today) ? _t("Открыть азкары") : _tj("Прочитать: {0}", part.label().toLowerCase())) : t.k === 'workout' ? _t("Открыть тренировку") : t.k === 'fast' ? _t("Отметить пост") : _t("Открыть урок")}</button>
                <button type="button" className="ghost-btn" onClick={() => setShare(K.worship ? 'ny' : true)}>{_t("Позвать ещё людей")}</button>
              </>
            )}
          </div>
        </>
      )}
      {share === 'ny' && <Niyyah sec={t.k} onGo={() => setShare(true)} onStop={() => setShare(false)} />}
      {share === true && <SvcShare spec={tgSpec(code, t)} onClose={() => setShare(false)} />}
    </>
  );
}
