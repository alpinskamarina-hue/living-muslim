// «Как совершать намаз» (SEO step 2.2, mockup approved 06.12.2026, /mnt/project-files/seo-guides/): /namaz and
// /en/how-to-pray. Steps with our photos of the poses, words in Arabic with transliteration and meaning, brother / sister,
// 2 / 3 / 4 rak'ahs, wudu, what to recite, Hanafi and Shafi'i, mistakes and questions. Texts in src/namaz.js;
// the server writes the same into the page for search (api/_svc.js namazText).
import { useEffect, useState } from 'react';
import { LANG, _t, _tj } from '../i18n';
import { DUA, DUA_PATH } from '../duas';
import { FAQ, LOUD, MADHAB, MADHAB_NOTE, MISTAKES, PLANS, RAKAHS, RAKAHS_EN, READ, STEPS, WUDU, WUDU_BREAK, WUDU_DUA } from '../namaz';
import { track } from '../usage';

const pre = () => (LANG === 'en' ? '/en' : '');
const en = () => LANG === 'en';
const L = (x: [string, string]) => (en() ? x[1] : x[0]);
const KEY = 'lm.namaz.view';
type View = { w: boolean; r: 2 | 3 | 4 };
function load(): View { try { const v = JSON.parse(localStorage.getItem(KEY) || '{}'); return { w: !!v.w, r: [2, 3, 4].includes(v.r) ? v.r : 2 }; } catch { return { w: false, r: 2 }; } }

export const namazLead = () => _t("По шагам, с картинками и словами: омовение, 2, 3 и 4 ракаата, для братьев и сестёр.");

function Words({ ar, tr, m, n }: { ar: string; tr: string; m: string; n?: number }) {
  return (
    <div className="nz-words">
      <p className="ar-txt nz-ar" lang="ar" dir="rtl">{ar}</p>
      <p className="nz-tr">{tr}{n ? <em>{_tj(" · {0} раза", n)}</em> : null}</p>
      <p className="nz-m">{m}</p>
    </div>
  );
}

export function NamazBody() {
  const [v, setV] = useState<View>(load);
  useEffect(() => { track('namaz', 'page'); }, []);
  const set = (x: Partial<View>) => { const nv = { ...v, ...x }; setV(nv); try { localStorage.setItem(KEY, JSON.stringify(nv)); } catch { /* */ } track('namaz', 'switch'); };
  const pic = (f: string) => `/app/salah/${v.w ? 'w' : 'm'}-${f}.webp`;
  const plan = PLANS[v.r];
  const toc: [string, string][] = [['wudu', _t("Омовение (вуду) по шагам")], ['steps', _t("Намаз по шагам")], ['rakahs', _t("Сколько ракаатов и что читать")], ['read', _t("Фатиха, сура, ташаххуд, салават")], ['madhab', _t("Ханафи и шафии: в чём разница")], ['mistakes', _t("Частые ошибки новичков")], ['faq', _t("Частые вопросы")]];
  return (
    <>
      <h1 className="rmc-h1">{_t("Как совершать намаз")}</h1>
      <div className="seg nz-seg" role="group" aria-label={_t("Для кого")}>
        <button type="button" aria-pressed={!v.w} onClick={() => set({ w: false })}>{_t("Брат")}</button>
        <button type="button" aria-pressed={v.w} onClick={() => set({ w: true })}>{_t("Сестра")}</button>
      </div>
      <div className="seg nz-seg" role="group" aria-label={_t("Сколько ракаатов")}>
        {([2, 3, 4] as const).map((r) => <button key={r} type="button" aria-pressed={v.r === r} onClick={() => set({ r })}>{_tj("{0} ракаата", r)}</button>)}
      </div>

      <nav className="h-card nz-toc" aria-label={_t("На этой странице")}>
        <b>{_t("На этой странице")}</b>
        {toc.map(([id, t]) => <a key={id} href={`#${id}`}>{t} ›</a>)}
      </nav>

      <h2 className="ct-h" id="steps">{_tj("Намаз по шагам: {0}", L(plan.names as [string, string]))}</h2>
      {STEPS.map((s, i) => {
        const d = s.dua ? DUA[s.dua] : null;
        return (
          <section key={s.id} className="h-card nz-step">
            <div className="nz-head">
              <span className="nz-n">{i + 1}</span>
              <b>{L(s.t as [string, string])}</b>
            </div>
            <img className="nz-pic" src={pic(s.f)} alt={L(s.t as [string, string])} loading={i < 2 ? 'eager' : 'lazy'} width={320} height={320} />
            <p className="nz-d">{L(((v.w && s.dw) || s.d) as [string, string])}</p>
            {s.ar && <Words ar={s.ar} tr={L(s.tr as [string, string])} m={L(s.m as [string, string])} n={s.n} />}
            {s.read && d && <Words ar={d.ar} tr={L(d.tr)} m={L(d.m)} />}
            {s.id === 'qiyam' && <a className="link-btn nz-more" href="#read">{_t("Текст Фатихи и короткой суры ›")}</a>}
            {d && <a className="link-btn nz-more" href={`${pre()}${DUA_PATH}/${d.slug}`}>{_tj("{0} ›", L(d.t))}</a>}
          </section>
        );
      })}

      <h2 className="ct-h" id="rakahs">{_t("Сколько ракаатов и что читать")}</h2>
      <div className="h-card nz-plan">
        <b>{_tj("{0} ракаата · {1}", v.r, L(plan.names as [string, string]))}</b>
        <ol>{plan.rows.map((r, i) => <li key={i}>{L(r as [string, string])}</li>)}</ol>
        <p className="tiny">{L(LOUD as [string, string])}</p>
      </div>
      <div className="h-card nz-table">
        {RAKAHS.map(([ru, enN, n, sn]) => <div key={ru as string}><b>{en() ? enN : ru}</b><span>{_tj("{0} фард", n)}</span><small>{en() ? RAKAHS_EN[sn as keyof typeof RAKAHS_EN] ?? '' : sn}</small></div>)}
      </div>

      <h2 className="ct-h" id="read">{_t("Что читать в намазе")}</h2>
      {READ.map((r) => (
        <section key={r.id} className="h-card nz-step">
          <div className="nz-head"><b>{L(r.t as [string, string])}</b></div>
          <Words ar={r.ar} tr={L(r.tr as [string, string])} m={L(r.m as [string, string])} />
          <a className="link-btn nz-more" href={`${pre()}${r.to}`}>{_t("Послушать в Коране ›")}</a>
        </section>
      ))}
      {['tashahhud', 'salavat', 'pered-salamom'].map((k) => { const d = DUA[k]; return (
        <section key={k} className="h-card nz-step">
          <div className="nz-head"><b>{L(d.t)}</b></div>
          <Words ar={d.ar} tr={L(d.tr)} m={L(d.m)} />
          <a className="link-btn nz-more" href={`${pre()}${DUA_PATH}/${k}`}>{_t("Подробнее ›")}</a>
        </section>
      ); })}

      <h2 className="ct-h" id="wudu">{_t("Омовение (вуду) по шагам")}</h2>
      <div className="h-card nz-plan">
        <ol>{WUDU.map(([t, d], i) => <li key={i}><b>{L(t as [string, string])}.</b> {L(d as [string, string])}</li>)}</ol>
        <p className="nz-d">{_t("После омовения скажи:")}</p>
        <Words ar={WUDU_DUA.ar} tr={L(WUDU_DUA.tr as [string, string])} m={L(WUDU_DUA.m as [string, string])} />
        <p className="tiny">{_tj("Источник: {0}", L(WUDU_DUA.src as [string, string]))}</p>
        <p className="tiny">{L(WUDU_BREAK as [string, string])}</p>
      </div>

      <h2 className="ct-h" id="madhab">{_t("Ханафи и шафии: в чём разница")}</h2>
      <div className="h-card nz-mz">
        <div className="nz-mz-h"><span>&nbsp;</span><span><b>{_t("Ханафи")}</b></span><span><b>{_t("Шафии")}</b></span></div>
        {MADHAB.map(([w, h, s], i) => <div key={i}><span>{L(w as [string, string])}</span><span>{L(h as [string, string])}</span><span>{L(s as [string, string])}</span></div>)}
      </div>
      <p className="tiny nz-note">{L(MADHAB_NOTE as [string, string])}</p>

      <h2 className="ct-h" id="mistakes">{_t("Частые ошибки новичков")}</h2>
      <div className="h-card nz-plan"><ul>{MISTAKES.map((m, i) => <li key={i}>{L(m as [string, string])}</li>)}</ul></div>

      <h2 className="ct-h" id="faq">{_t("Частые вопросы")}</h2>
      <div className="h-card ct-faq">{FAQ.map(([q, a], i) => <div key={i}><b>{L(q as [string, string])}</b><p>{L(a as [string, string])}</p></div>)}</div>

      <div className="h-card nz-cta">
        <b>{_t("Проверь себя за 3 минуты")}</b>
        <p>{_t("Тест «Намаз и Коран» покажет, что уже получается. Для новых мусульман есть «Новый путь»: 40 маленьких шагов, по одному в день.")}</p>
        <a className="pri-btn" href={`${pre()}/test/salah`} onClick={() => track('namaz', 'test')}>{_t("Пройти тест")}</a>
        <a className="ghost-btn" href={`${pre()}/new`} onClick={() => track('namaz', 'new')}>{_t("Новый путь ›")}</a>
      </div>
      <div className="ct-chips">
        <a href={`${pre()}/prayer`}>{_t("Время намаза ›")}</a>
        <a href={`${pre()}/qibla`}>{_t("Кибла ›")}</a>
        <a href={`${pre()}${DUA_PATH}`}>{_t("Дуа на каждый случай ›")}</a>
      </div>
    </>
  );
}
