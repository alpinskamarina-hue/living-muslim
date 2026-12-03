import { useEffect, useState } from 'react';
import { AiFace } from '../aiLook';
import { aiName } from '../assistant';
import { askAssistant } from './Assistant';
import { dayKey } from '../dates';
import { Ic, IcT } from './LIcon';
import type { AppState } from '../types';
import { FAQ, FIRST_WEEK, GUIDE, HINTS, type GoTo } from '../guide';
import { _t, _tj, LANG } from '../i18n';
import { onbReset } from './Onboard';

const ls = {
  get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } },
};

/** B (03.12): what the assistant says over the next step, and the question it opens her chat with. */
function stepLine(id: string): { t: string; q: string } {
  const L: Record<string, { t: string; q: string }> = {
    prayer: { t: _t("Помолишься, нажми на этот намаз вверху. Это первый шаг из семи, я рядом, если что-то непонятно."), q: _t("Как отмечать намазы в приложении?") },
    habit: { t: _t("Теперь одна маленькая привычка после намаза. Хочешь, подберём её вместе?"), q: _t("Помоги выбрать первую маленькую привычку") },
    quran: { t: _t("Открой Коран и прочитай хотя бы один аят с переводом. Подсказать, с какой суры начать?"), q: _t("С какой суры мне начать читать Коран?") },
    muhasaba: { t: _t("Вечером напиши две строки: что получилось и что завтра. Помочь с первой мухасабой?"), q: _t("Помоги написать первую мухасабу") },
    circle: { t: _t("Позови близкого в Круг: вместе держаться легче. Подсказать, как позвать?"), q: _t("Как позвать близкого в Круг?") },
    goal: { t: _t("Поставь одну большую цель на ближайшие месяцы. Помочь её сформулировать?"), q: _t("Помоги поставить первую цель") },
    remind: { t: _t("Включи напоминания, чтобы не пропускать время намаза. Показать, где это?"), q: _t("Как включить напоминания о намазе?") },
  };
  return L[id] ?? { t: '', q: '' };
}

/** «Первая неделя»: seven small steps on Today, found automatically once done. The assistant leads them (B, 03.12). */
export function FirstWeek({ state, joined, go }: { state: AppState; joined: boolean; go: (t: GoTo) => void }) {
  // After the first-day talk the steps wait until the next day (that talk already covers day one).
  const [hidden, setHidden] = useState(() => { const v = ls.get('lm.fw') || ''; return v === 'hide' || (v.startsWith('after:') && dayKey(new Date()) <= v.slice(6)); });
  const [open, setOpen] = useState(false);
  const steps = FIRST_WEEK.map((s) => ({ ...s, ok: s.done(state, joined) }));
  const n = steps.filter((s) => s.ok).length;
  // A step just done: she says «МашаАллах» once.
  const [praise] = useState(() => { const was = Number(ls.get('lm.fw.n') ?? -1); return was >= 0 && n > was; });
  useEffect(() => { ls.set('lm.fw.n', String(n)); }, [n]);
  if (hidden) return null;
  if (n === steps.length) return null;
  const next = steps.find((s) => !s.ok)!;
  const line = stepLine(next.id);
  const name = aiName(state.settings);
  const hide = () => { ls.set('lm.fw', 'hide'); setHidden(true); };
  return (
    <div className="fw">
      <div className="fw-top">
        <button type="button" className="fw-h" onClick={() => setOpen(!open)} aria-expanded={open}>
          <em>{_t("Первая неделя")}</em>
          <b>{_tj("{0} из {1} · {2}  {3}", n, steps.length, open ? _t("свернуть") : _t("показать все шаги"), open ? '▴' : '▾')}</b>
        </button>
        <button type="button" className="fw-x" onClick={hide} aria-label={_t("Скрыть")}>×</button>
      </div>
      <span className="fw-bar"><i style={{ width: `${(n / steps.length) * 100}%` }} /></span>
      {line.t && state.settings.aiFab !== false && (
        <div className="fw-say">
          <AiFace s={state.settings} size={30} />
          <span><b>{name}:</b> {praise ? `${_t("МашаАллах, шаг сделан!")} ` : ''}{line.t}<br />
            <button type="button" onClick={() => askAssistant(line.q)}>{name === _t("Помощник") ? _t("Спросить помощника") : _t("Спросить: {0}", name)}</button></span>
        </div>
      )}
      {!open && (
        <button type="button" className="fw-step next" onClick={() => go(next.go)}>
          <i />
          <span><b>{next.t}</b><small>{next.sub}</small></span>
          <span aria-hidden="true">›</span>
        </button>
      )}
      {open && (
        <div className="fw-list">
          {steps.map((s) => (
            <button key={s.id} type="button" className={`fw-step${s.ok ? ' ok' : ''}${s.id === next.id ? ' next' : ''}`} onClick={() => go(s.go)} disabled={s.ok}>
              <i>{s.ok ? '✓' : ''}</i>
              <span><b>{s.t}</b>{!s.ok && <small>{s.sub}</small>}</span>
              {!s.ok && <span aria-hidden="true">›</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** A short hint shown the first time a section is opened. */
export function Hint({ id }: { id: keyof typeof HINTS }) {
  const key = `lm.hint.${id}`;
  const [seen, setSeen] = useState(() => ls.get(key) === '1');
  if (seen) return null;
  const h = HINTS[id];
  return (
    <div className="hint" role="note">
      <b><Ic e="💡" cls="hint-ic" />{h.t}</b>
      <p>{h.p}</p>
      <button type="button" className="link-btn" onClick={() => { ls.set(key, '1'); setSeen(true); }}>{_t("Понятно")}</button>
    </div>
  );
}

/** Send the web guide to someone: the system share sheet, or copy the link. */
function shareGuide() {
  const url = `${location.origin}/guide/?lang=${LANG}`;
  if (navigator.share) { navigator.share({ title: _t("Как пользоваться Living Muslim"), url }).catch(() => {}); return; }
  navigator.clipboard?.writeText(url).then(() => alert(_t("Ссылка на гид скопирована")), () => {});
}

/** Profile → «Как пользоваться»: every part of the app in three lines, with a button that opens it. */
export function GuidePage({ go }: { go: (t: GoTo) => void }) {
  const [open, setOpen] = useState<string | null>(null);
  const [q, setQ] = useState<number | null>(null);
  return (
    <div className="guide">
      <p className="guide-intro">{_t("Living Muslim строит день вокруг пяти намазов. Начни с намазов и одной маленькой привычки, остальное подключай, когда будешь готов.")}</p>
      <div className="guide-web">
        <a href={`/guide/?lang=${LANG}`} target="_blank" rel="noopener"><IcT t={_t("📖 Полный гид на сайте")} /></a>
        <a href={`/guide/?lang=${LANG}#${LANG}-umrah`} target="_blank" rel="noopener"><IcT t={_t("🕋 Подробно про умру")} /></a>
        <button type="button" onClick={shareGuide}>{_t("Отправить гид другу")}</button>
      </div>
      {GUIDE.map((sec) => (
        <section key={sec.h}>
          <h3 className="ch-h">{sec.h}</h3>
          <div className="guide-list">
            {sec.items.map((it) => (
              <div key={it.id} className={`guide-it${open === it.id ? ' open' : ''}`}>
                <button type="button" className="guide-head" onClick={() => setOpen(open === it.id ? null : it.id)} aria-expanded={open === it.id}>
                  <span className="mi" aria-hidden="true"><Ic e={it.ic} /></span>
                  <span className="mt"><b>{it.title}</b><small>{it.why}</small></span>
                  <i aria-hidden="true">{open === it.id ? '▴' : '▾'}</i>
                </button>
                {open === it.id && (
                  <div className="guide-body">
                    <ol>{it.how.map((h) => <li key={h}>{h}</li>)}</ol>
                    {it.tip && <p className="guide-tip"><Ic e="💡" cls="hint-ic" />{it.tip}</p>}
                    {it.go && <button type="button" className="pri-btn" onClick={() => go(it.go!)}>{it.open ?? _t("Открыть")}</button>}
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      ))}
      <h3 className="ch-h">{_t("Частые вопросы")}</h3>
      <div className="guide-list">
        {FAQ.map((f, i) => (
          <div key={f.q} className={`guide-it${q === i ? ' open' : ''}`}>
            <button type="button" className="guide-head" onClick={() => setQ(q === i ? null : i)} aria-expanded={q === i}>
              <span className="mt"><b>{f.q}</b></span>
              <i aria-hidden="true">{q === i ? '▴' : '▾'}</i>
            </button>
            {q === i && <div className="guide-body"><p>{f.a}</p></div>}
          </div>
        ))}
      </div>
      <button type="button" className="ghost-btn" style={{ marginBottom: 8 }} onClick={() => { onbReset(); go({ tab: 'today' }); window.scrollTo(0, 0); }}><IcT t={_t("✨ Пройти знакомство с помощником заново")} /></button>
      <button type="button" className="link-btn" onClick={() => { try { localStorage.removeItem('lm.fw'); Object.keys(HINTS).forEach((k) => localStorage.removeItem(`lm.hint.${k}`)); } catch { /* */ } go({ tab: 'today' }); }}>{_t("Показать подсказки и «Первую неделю» снова")}</button>
    </div>
  );
}
