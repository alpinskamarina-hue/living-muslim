import { useEffect, useState } from 'react';
import type { HakimState, Inc, Report } from './AdminHakim';
import { DO_RU, REASONS, addRule, answerProp, learnKnow, markAlarm, proposeRule, recheck, rulesSave, type HkKnow, type HkLearn, type HkProp, type HkRule } from '../hakimLearn';

// «Хаким учится» (07.12.2026, макет /mnt/project-files/hakim/learn/mockup.png утверждён Ильгизом): «Правильно /
// Ложная тревога» on every alarm, the «Навыки» tab (rules, Claude's lessons and proposals) and the Monday report
// «Чему я научился за неделю». Data: src/hakimLearn.ts; the rules work in api/_hakim.js hakimRound.

const TZ = 'Europe/Amsterdam';
const day = (iso?: string) => (iso ? new Date(iso).toLocaleDateString('ru-RU', { timeZone: TZ, day: 'numeric', month: 'short' }) : '');

/** An alarm the owner called false leaves «Решить» at once. */
export const hiddenByMark = (s: HkLearn | undefined, i: Inc) => Boolean(s?.learn_marks?.some((m) => m.id === i.id && m.v === 'false'));

/** **bold** in Hakim's texts. */
function Txt({ t }: { t: string }) {
  return <>{t.split('\n').filter((x) => x.trim()).map((p, n) => <p key={n}>{p.split(/\*\*(.+?)\*\*/g).map((x, j) => (j % 2 ? <b key={j}>{x}</b> : x))}</p>)}</>;
}

// ===== on an alarm: «Я прав?» =====

export function AlarmLearn({ i, s, onDone }: { i: Inc; s?: HkLearn; onDone?: () => void }) {
  const saved = s?.learn_marks?.find((m) => m.id === i.id);
  const [v, setV] = useState<'ok' | 'false' | null>(saved?.v ?? null);
  const [step, setStep] = useState<'' | 'why' | 'think' | 'rule' | 'done'>(saved ? 'done' : '');
  const [why, setWhy] = useState('');
  const [own, setOwn] = useState('');
  const [rule, setRule] = useState<Omit<HkRule, 'id'> | null>(null);
  const [edit, setEdit] = useState(false);
  const [err, setErr] = useState('');
  const f = i.info || {};

  const ok = async () => {
    setErr(''); setV('ok'); setStep('done');
    try { await markAlarm(i, 'ok'); } catch { setErr('Не сохранилось, попробуй ещё раз.'); setStep(''); setV(null); }
  };
  const think = async (w: string) => {
    setWhy(w); setStep('think'); setErr('');
    try {
      const r = await proposeRule({ inc: { k: i.k, title: i.title, what: f.what, sample: f.sample, checked: f.checked }, why: w });
      setRule(r); setStep('rule');
    } catch { setErr('Хаким не ответил. Попробуй ещё раз.'); setStep('why'); }
  };
  const finish = async (keep: boolean) => {
    setErr('');
    try {
      await markAlarm(i, 'false', why, keep && rule ? rule : undefined);
      setV('false'); setStep('done');
      if (keep) void recheck().then(() => onDone?.());
      else onDone?.();
    } catch { setErr('Не сохранилось, попробуй ещё раз.'); }
  };
  const reason = (w: string) => REASONS.find(([k]) => k === w)?.[1] ?? w;

  if (step === 'done') {
    const r = saved?.rule ? s?.learn_rules?.find((x) => x.id === saved.rule) : null;
    return (
      <div className="hkl-box">
        {v === 'ok'
          ? <p className="hkl-done">✓ Ты отметил: правильно. Запомнил, что такие тревоги настоящие.</p>
          : <p className="hkl-done">✓ Ложная тревога{(saved?.why || why) ? ` · ${reason(saved?.why || why)}` : ''}.{(r || rule) ? ` Правило «${(r || rule)!.t}» в «Навыках».` : ''}</p>}
      </div>
    );
  }
  return (
    <div className="hkl-box">
      {step === '' && (
        <div className="hkl-ask">
          <span>Я прав?</span>
          <button type="button" className="ghost-btn" onClick={ok}>✓ Правильно</button>
          <button type="button" className="ghost-btn" onClick={() => { setV('false'); setStep('why'); }}>✗ Ложная тревога</button>
        </div>
      )}
      {step === 'why' && (
        <>
          <p className="hkl-q">Почему ложная?</p>
          <div className="hkl-chips">
            {REASONS.map(([k, t]) => <button key={k} type="button" onClick={() => think(k)}>{t}</button>)}
          </div>
          <form className="kh-ruleadd" onSubmit={(e) => { e.preventDefault(); if (own.trim()) void think(own.trim()); }}>
            <input value={own} maxLength={240} onChange={(e) => setOwn(e.target.value)} placeholder="Своими словами…" />
            <button type="submit" className="pri-btn" disabled={!own.trim()}>➤</button>
          </form>
          <button type="button" className="link-btn" onClick={() => { setStep(''); setV(null); }}>Отмена</button>
        </>
      )}
      {step === 'think' && <p className="tiny">Хаким думает над правилом…</p>}
      {step === 'rule' && rule && (
        <div className="hkl-prop">
          <small>Хаким предлагает правило · {DO_RU[rule.do ?? 'yellow']}</small>
          {edit
            ? <textarea value={rule.t} rows={2} maxLength={200} onChange={(e) => setRule({ ...rule, t: e.target.value })} />
            : <b>«{rule.t}»</b>}
          <div className="hk-btns">
            <button type="button" className="pri-btn hk-pri" onClick={() => finish(true)}>Запомнить</button>
            <button type="button" className="ghost-btn" onClick={() => setEdit(!edit)}>{edit ? 'Готово' : 'Поправить'}</button>
            <button type="button" className="link-btn" onClick={() => finish(false)}>Не надо</button>
          </div>
          <p className="tiny">{rule.do === 'note' ? 'Это правило не про тревоги: Хаким будет учитывать его в ответах и сводке.' : 'Тревога закроется. Правило будет действовать во всех следующих проверках, его можно выключить в «Навыках».'}</p>
        </div>
      )}
      {err && <p className="tiny hk-warn">{err}</p>}
    </div>
  );
}

// ===== Monday: «Чему я научился за неделю» =====

const weekRep = (st: HakimState): Report | undefined => st.reports.find((r) => r.kind === 'learn');

export function LearnWeek({ st, onOpen, always }: { st: HakimState; onOpen?: () => void; always?: boolean }) {
  const r = weekRep(st);
  const morning = st.reports.find((x) => x.kind === 'morning');
  // In «Сводка» only on the day it was written (Monday); in «Навыки» always the last one.
  if (!r || (!always && morning && r.day !== morning.day)) return null;
  return (
    <section className="adm-box hkl-week">
      <h3>Чему я научился за неделю</h3>
      <div className="hk-sum"><Txt t={r.text} /></div>
      {onOpen && <div className="hk-btns"><button type="button" className="ghost-btn" onClick={onOpen}>Открыть «Навыки»</button></div>}
    </section>
  );
}

// ===== the «Навыки» tab =====

export function HakimSkills({ st, reload }: { st: HakimState; reload: () => void }) {
  const S = st.settings || {};
  const rules = S.learn_rules ?? [];
  const answered = S.learn_props ?? {};
  const [know, setKnow] = useState<{ know: HkKnow[]; props: HkProp[] } | null>(null);
  const [edit, setEdit] = useState<{ id: string; t: string } | null>(null);
  const [nu, setNu] = useState('');
  const [prop, setProp] = useState<Omit<HkRule, 'id'> | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => { learnKnow().then(setKnow).catch(() => setKnow({ know: [], props: [] })); }, []);

  // How often each rule worked: the morning count (35 days) or the alarms he sees now, whichever is more.
  const hits: Record<string, number> = { ...(st.reports.find((r) => r.kind === 'morning')?.data?.hits ?? {}) };
  const seen: Record<string, number> = {};
  for (const i of st.incidents) { const id = i.info?.rule?.id; if (id) seen[id] = (seen[id] || 0) + 1; }
  for (const [id, n] of Object.entries(seen)) hits[id] = Math.max(hits[id] || 0, n);

  const save = async (next: HkRule[]) => { setErr(''); try { await rulesSave(next); reload(); } catch { setErr('Не сохранилось, попробуй ещё раз.'); } };
  const think = async () => {
    const t = nu.trim(); if (!t) return;
    setBusy(true); setErr('');
    try { setProp(await proposeRule({ free: t })); } catch { setErr('Хаким не ответил. Попробуй ещё раз.'); } finally { setBusy(false); }
  };
  const keep = async () => {
    if (!prop) return;
    try { await addRule({ ...prop, src: 'owner', from: 'добавлено вручную' }); setProp(null); setNu(''); reload(); void recheck(); } catch { setErr('Не сохранилось, попробуй ещё раз.'); }
  };
  const answer = async (p: HkProp, yes: boolean) => { setErr(''); try { await answerProp(p, yes); reload(); if (yes) void recheck(); } catch { setErr('Не сохранилось, попробуй ещё раз.'); } };

  const waiting = (know?.props ?? []).filter((p) => !answered[p.id]);
  const mine = rules.filter((r) => r.src !== 'claude');
  const claude = rules.filter((r) => r.src === 'claude');
  const marks = S.learn_marks ?? [];

  // A render function, not a component: an inner component would remount on each key press and lose the cursor.
  const ruleRow = (r: HkRule) => (
    <div key={r.id} className={`kh-rule${r.on === false ? ' off' : ''}`}>
      {edit?.id === r.id ? (
        <form className="kh-rulef" onSubmit={(e) => { e.preventDefault(); const t = edit.t.trim(); if (t) void save(rules.map((x) => (x.id === r.id ? { ...x, t: t.slice(0, 200) } : x))); setEdit(null); }}>
          <textarea value={edit.t} rows={2} maxLength={200} onChange={(e) => setEdit({ id: r.id, t: e.target.value })} />
          <div>
            <button type="submit" className="pri-btn">Сохранить</button>
            <button type="button" className="link-btn" onClick={() => { if (confirm('Удалить это правило? Хаким снова будет тревожить в таких случаях.')) void save(rules.filter((x) => x.id !== r.id)); setEdit(null); }}>Удалить</button>
          </div>
        </form>
      ) : (
        <button type="button" className="kh-rulet" onClick={() => setEdit({ id: r.id, t: r.t })}>
          <b>{r.t} <em className={`hkl-tag${r.src === 'claude' ? ' c' : ''}`}>{r.src === 'claude' ? 'Claude' : 'от тебя'}</em></b>
          <small>{[
            r.at ? `с ${day(r.at)}` : '',
            r.from && r.from !== 'добавлено вручную' ? (r.src === 'claude' ? r.from.slice(0, 60) : `из тревоги «${r.from.slice(0, 40)}${r.from.length > 40 ? '…' : ''}»`) : r.from,
            DO_RU[r.do ?? 'yellow'],
            r.on === false ? 'выключено' : r.do === 'note' ? '' : `сработало ${hits[r.id] ?? 0}`,
          ].filter(Boolean).join(' · ')}</small>
        </button>
      )}
      <button type="button" className={`uo-sw${r.on !== false ? ' on' : ''}`} aria-pressed={r.on !== false} aria-label="Включено" onClick={() => save(rules.map((x) => (x.id === r.id ? { ...x, on: x.on === false } : x)))}><i /></button>
    </div>
  );

  return (
    <div className="kh-skills hkl">
      {waiting.map((p) => (
        <section key={p.id} className="adm-box hkl-prop">
          <small>Claude предлагает правило · {day(p.at)} · {DO_RU[p.do]}</small>
          <b>«{p.t}»</b>
          {p.why && <p className="tiny">{p.why}</p>}
          <div className="hk-btns">
            <button type="button" className="pri-btn hk-pri" onClick={() => answer(p, true)}>Принять</button>
            <button type="button" className="link-btn" onClick={() => answer(p, false)}>Не надо</button>
          </div>
        </section>
      ))}

      <div className="hq-sec"><span>Правила от тебя · {mine.length}</span></div>
      {!mine.length && <p className="hq-empty">Пока ничего. На любой тревоге нажми «Ложная тревога» и скажи почему, Хаким предложит правило. Или напиши своё ниже.</p>}
      {mine.map(ruleRow)}

      {claude.length > 0 && <div className="hq-sec"><span>Правила от Claude, которые ты принял · {claude.length}</span></div>}
      {claude.map(ruleRow)}

      {prop ? (
        <div className="adm-box hkl-prop">
          <small>Хаким понял так · {DO_RU[prop.do ?? 'yellow']}</small>
          <textarea value={prop.t} rows={2} maxLength={200} onChange={(e) => setProp({ ...prop, t: e.target.value })} />
          <div className="hk-btns">
            <button type="button" className="pri-btn hk-pri" onClick={keep}>Запомнить</button>
            <button type="button" className="link-btn" onClick={() => setProp(null)}>Не надо</button>
          </div>
        </div>
      ) : (
        <form className="kh-ruleadd" onSubmit={(e) => { e.preventDefault(); void think(); }}>
          <input value={nu} maxLength={300} onChange={(e) => setNu(e.target.value)} placeholder="Новое правило: «не тревожь, если…»" />
          <button type="submit" className="pri-btn" disabled={!nu.trim() || busy || rules.length >= 40}>{busy ? '…' : '+'}</button>
        </form>
      )}
      <p className="tiny">Нажми на правило, чтобы изменить слова или удалить. Правило никогда не глушит сайт, приложение, базу и вход целиком: только то, что в нём названо.</p>

      <div className="hq-sec"><span>Знания от Claude{know?.know[0] ? ` · ${day(know.know[0].at)}` : ''}</span></div>
      {know === null && <p className="tiny">Загружаю…</p>}
      {know?.know.map((x, n) => <div key={n} className="hkl-know"><small>{day(x.at)}</small><span>{x.t}</span></div>)}
      <p className="tiny">Каждое утро Claude читает отчёт Хакима и твои отметки тревог. Знания и исправления он приносит через тестовую ссылку и твоё «выложи», а новое правило тревог начинает работать только после твоего «Принять».</p>

      <LearnWeek st={st} always />
      {marks.length > 0 && <p className="tiny">Ты отметил тревог: {marks.length} (правильных {marks.filter((m) => m.v === 'ok').length}, ложных {marks.filter((m) => m.v === 'false').length}).</p>}
      {err && <p className="tiny hk-warn">{err}</p>}
    </div>
  );
}
