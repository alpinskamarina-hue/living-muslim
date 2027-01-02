// «Отклик на сайте» (mockup approved by Ильгиз 02.01.2027, /mnt/project-files/jobs/inside/): an ad without the employer's mail is answered
// on another site, so everything for it is made ready here, the person copies it into the form there, comes back and goes on to the next.
// We never fill in another site and never see whether the application was sent: we ask.
import { useRef, useState, type ReactNode } from 'react';
import { _t, _tj } from '../i18n';
import { LANGS, SRC, type Job } from '../jobsRules';
import { help, type Answers, type Fail, type Form, type JobsMine } from '../jobs';
import { authMe } from '../auth';
import { cvName, cvPdf, giveFile } from '../cvPdf';
import { isIOS } from '../push';
import { track } from '../usage';
import { Copy, LaterPaid, Me, Oops } from './JobBits';
import { langName, nameOf, placeOf } from './JobCard';
import type { View } from './JobsPage';

export type Up = (p: Partial<JobsMine>) => void;
export type Ad = { id?: string; t: string; c: string; x: string; l?: string; /** the vacancy itself; none for a pasted ad */ j?: Job };
export const adFrom = (j: Job): Ad => ({ id: j.id, t: j.t, c: j.c, x: j.x, l: j.l, j });
/** The Czech office moved its ads to another address (January 2027): ads kept on the phone still have the old one. */
export const urlOf = (j: Job) => j.u.replace(/^https:\/\/mpsv\.gov\.cz\/(?:ru\/|en\/)?/, 'https://up.gov.cz/');

const applied = (j: Job, m: JobsMine): Partial<JobsMine> => ({ apps: [{ j, at: m.sent[j.id] || Date.now(), st: 'wait' as const, ...(m.mailed?.includes(j.id) ? { m: 1 as const } : {}) }, ...m.apps.filter((x) => x.j.id !== j.id)].slice(0, 80), later: (m.later ?? []).filter((x) => x !== j.id) });
const unsent = (j: Job, m: JobsMine) => { const sent = { ...m.sent }; delete sent[j.id]; return sent; };
const wait = (j: Job, m: JobsMine): Partial<JobsMine> => ({ sent: unsent(j, m), later: [j.id, ...(m.later ?? []).filter((x) => x !== j.id)].slice(0, 30), saved: m.saved.some((x) => x.id === j.id) ? m.saved : [j, ...m.saved].slice(0, 60) });

/** The site of the source does not tell us whether the person applied there: ask. */
export function Sure({ j, m, up, name }: { j: Job; m: JobsMine; up: Up; name?: string }) {
  const mail = Boolean(m.mailed?.includes(j.id));
  return (
    <div className="jb-note jb-sure"><p>{name && <><b>{name}</b><br /></>}{mail ? _t("Письмо отправлено?") : _t("Отклик на сайте отправлен?")}</p>
      <div className="jb-qr"><button type="button" onClick={() => { track('jobs', 'applied'); up(applied(j, m)); }}>{_t("Да, отправлен")}</button><button type="button" onClick={() => up(mail ? { sent: unsent(j, m) } : wait(j, m))}>{_t("Ещё нет")}</button></div></div>
  );
}

// ───── «Мои данные для отклика» ─────
const mailMine = (m: JobsMine) => (m.em ?? authMe()?.email ?? '').trim();
/** The languages of the form, in English: that is how the forms ask for them. */
const tongues = (a: Answers | null) => (a?.langs ?? []).map((c) => { const n = LANGS.find((x) => x[0] === c)?.[2]; return n && `${n}${a!.lv[c] === 1 ? ' (basic)' : a!.lv[c] === 2 ? ' (conversational)' : ''}`; }).filter(Boolean).join(', ');

export function DataView({ m, up, go }: { m: JobsMine; up: Up; go: (v: View) => void }) {
  const F: [keyof JobsMine & ('name' | 'em' | 'tel' | 'ct' | 'ln'), string, string, string, string, number][] = [
    ['name', _t("Имя и фамилия латиницей"), 'text', 'name', 'Timur Karimov', 60], ['em', _t("Почта"), 'email', 'email', 'name@example.com', 120], ['tel', _t("Телефон"), 'tel', 'tel', '+998 …', 30],
    ['ct', _t("Город и страна латиницей"), 'text', 'off', 'Tashkent, Uzbekistan', 80], ['ln', _t("Ссылка на работы, если есть"), 'url', 'url', 'https://', 200]];
  return (
    <>
      <h1 className="tb-h1">{_t("Мои данные для отклика")}</h1>
      <p className="jb-under">{_t("Заполни один раз. Больше не придётся писать это на каждом сайте.")}</p>
      <div className="tb-card jb-data">
        {F.map(([k, t, type, auto, ph, max]) => <label key={k} className="jb-name">{t}<input type={type} autoComplete={auto} maxLength={max} placeholder={ph} value={k === 'em' ? m.em ?? authMe()?.email ?? '' : m[k] ?? ''} onChange={(e) => up({ [k]: e.target.value })} /></label>)}
        <p><span>{_t("Языки")}</span><b>{(m.a?.langs ?? []).map(langName).join(', ') || _t("Не выбраны")}</b><button type="button" className="link-btn" onClick={() => go({ v: 'form' })}>{_t("Изменить языки")}</button></p>
      </div>
      <Me m={m} up={up} />
      <div className="jb-ver"><b>{m.cv ? _t("Резюме готово") : _t("Резюме ещё нет")}</b><p>{m.cv ? _t("Можно скачать файлом PDF и приложить на сайте.") : _t("Соберём из твоих слов, его часто просят файлом.")}</p></div>
      <div className="tb-r2">{m.cv && <PdfBtn m={m} />}<button type="button" className="tb-wh" onClick={() => go({ v: 'cv' })}>{m.cv ? _t("Поправить резюме") : _t("Собрать резюме")}</button></div>
      <button type="button" className="tb-gold" onClick={() => { up({ em: mailMine(m) }); go({ v: 'back' }); }}>{_t("Сохранить")}</button>
      <p className="tb-tiny">{_t("Имя, почта и телефон остаются на этом телефоне.")}</p>
    </>
  );
}

/** The CV as a file, with the name and the contacts on top. */
export function PdfBtn({ m }: { m: JobsMine }) {
  const [st, setSt] = useState<'' | 'busy' | 'ok' | 'no'>('');
  const make = async () => {
    setSt('busy'); track('jobs', 'cv-pdf');
    try { const name = (m.name ?? '').trim(); await giveFile(await cvPdf(m.cv, { name, line: [mailMine(m), m.tel, m.ct, m.ln].map((x) => (x ?? '').trim()).filter(Boolean).join('  ·  ') }), cvName(name), isIOS()); setSt('ok'); } catch { setSt('no'); }
  };
  return <button type="button" className="tb-wh" disabled={st === 'busy'} onClick={make}>{st === 'busy' ? _t("Готовлю файл…") : st === 'ok' ? _t("Резюме PDF ✓") : st === 'no' ? _t("Не вышло, ещё раз") : _t("Резюме PDF")}</button>;
}

// ───── «Отклик на сайте» ─────
/** How the button is usually called there. None where the page only says whom to write or to call. */
const BTN: Record<string, string> = { se: 'Ansök', be: 'Postuler' };
const btnOf = (j: Job) => (SRC[j.s].where === 'remote' ? 'Apply' : BTN[j.s] ?? '');

function Row({ t, v, lang, tr }: { t: string; v: string; lang?: string; tr?: string }) {
  const [all, setAll] = useState(false), long = v.length > 110;
  return (
    <div className="jb-row"><div><small>{t}</small>{long ? <button type="button" className={all ? 'all' : ''} aria-expanded={all} lang={lang} onClick={() => setAll(!all)}>{v}</button> : <b lang={lang}>{v}</b>}{tr && <em>{tr}</em>}</div><Copy text={v} cls="jb-mini" what={t} /></div>
  );
}

type Why = 'shut' | 'reg' | 'form';
export function SiteView({ j, m, up, go, next }: { j: Job; m: JobsMine; up: Up; go: (v: View) => void; next?: ReactNode }) {
  const [busy, setBusy] = useState(false), [err, setErr] = useState<Fail | ''>('');
  const [tr, setTr] = useState(false), [edit, setEdit] = useState(false);
  const [said, setSaid] = useState<'' | 'yes' | 'later' | 'ask' | Why>('');
  const top = useRef<HTMLHeadingElement>(null);
  const site = SRC[j.s].n, btn = btnOf(j), name = (m.name ?? '').trim(), ad = adFrom(j), f = m.ans?.[j.id], app = m.apps.some((x) => x.j.id === j.id), back = Boolean(m.sent[j.id]) && !app;
  const signed = (s: string) => (name ? s.replace(/\[name\]/gi, name) : s);
  const keep = (x: Form) => up({ ans: Object.fromEntries([[j.id, { ...x, at: Date.now() }] as const, ...Object.entries(m.ans ?? {}).filter(([k]) => k !== j.id).sort((a, b) => b[1].at - a[1].at)].slice(0, 10)) });
  const make = async () => {
    setBusy(true); setErr(''); track('jobs', 'form');
    const r = await help('form', { ad: { id: ad.id, t: ad.t, c: ad.c, x: ad.x }, me: [m.me, m.cv].filter(Boolean).join('\n'), langs: m.a?.langs });
    setBusy(false); setEdit(false);
    if (typeof r === 'object') keep(r); else setErr(r);
  };
  const open = () => {
    track('jobs', 'apply'); setSaid('');
    if (!app) up({ sent: { ...m.sent, [j.id]: Date.now() }, later: (m.later ?? []).filter((x) => x !== j.id), mailed: (m.mailed ?? []).filter((x) => x !== j.id), saved: m.saved.some((x) => x.id === j.id) ? m.saved : [j, ...m.saved].slice(0, 60) });
    setTimeout(() => top.current?.scrollIntoView({ block: 'start' }), 300); // the question waits on top when they come back
  };
  const fail = (w: Why) => {
    track('jobs', `fail-${w}`); setSaid(w);
    up(w === 'shut' ? { sent: unsent(j, m), later: (m.later ?? []).filter((x) => x !== j.id), gone: [j.id, ...m.gone].slice(0, 300), saved: m.saved.filter((x) => x.id !== j.id) } : wait(j, m));
  };
  const data: [string, string][] = ([[_t("Имя"), name], [_t("Почта"), mailMine(m)], [_t("Телефон"), (m.tel ?? '').trim()], [_t("Город и страна"), (m.ct ?? '').trim()], [_t("Языки"), tongues(m.a)], [_t("Ссылка на работы"), (m.ln ?? '').trim()]] as [string, string][]).filter((x) => x[1]);
  const T: [keyof Form & ('why' | 'exp' | 'letter'), string, string][] = f ? [['why', _t("Почему вы нам подходите?"), f.gwhy], ['exp', _t("Ваш опыт"), f.gexp], ['letter', _t("Сопроводительное письмо"), f.gloss]] : [];
  const title = nameOf(j, m.a?.cats)[0], over = said === 'yes' || said === 'later' || said === 'shut' || said === 'reg' || said === 'form';
  const told: Record<string, [string, string]> = {
    yes: [_t("Отклик отмечен"), _t("Он в «Моё» → «Отклики». Через 7 дней без ответа предложим напомнить о себе.")],
    later: [_t("Сохранили"), _t("Вакансия ждёт в «Моё» → «Отклики» вместе с готовыми ответами.")],
    shut: [_t("Убрали из списка"), _t("Жаль, что вакансию закрыли. Больше её не покажем.")],
    reg: [_t("Вакансия сохранена"), _t("Многие сайты просят регистрацию. Если решишься, ответы ждут в «Моё» → «Отклики». Деньги за отклик не плати.")],
    form: [_t("Вакансия сохранена"), _t("Попробуй позже или с компьютера. Она ждёт в «Моё» → «Отклики».")],
  };
  return (
    <div className="jb-site">
      <h1 className="tb-h1" ref={top}>{back || over ? _t("С возвращением") : title}</h1>
      <p className="jb-under">{[(back || over) && title, j.c, placeOf(j)].filter(Boolean).join(' · ')}</p>
      {back && !over && (
        <div className="jb-ver jb-back" role="status"><b>{said === 'ask' ? _t("Что случилось?") : _t("Отклик отправлен?")}</b>
          {said === 'ask' ? <div className="jb-qr"><button type="button" onClick={() => fail('shut')}>{_t("Вакансия закрыта")}</button><button type="button" onClick={() => fail('reg')}>{_t("Просят регистрацию")}</button><button type="button" onClick={() => fail('form')}>{_t("Форма не открылась")}</button><button type="button" onClick={() => setSaid('')}>{_t("Отмена")}</button></div>
            : <div className="jb-qr"><button type="button" aria-pressed="true" onClick={() => { track('jobs', 'applied'); up(applied(j, m)); setSaid('yes'); }}>{_t("Да, отправлен")}</button><button type="button" onClick={() => { up(wait(j, m)); setSaid('later'); }}>{_t("Ещё нет")}</button><button type="button" onClick={() => setSaid('ask')}>{_t("Не получилось")}</button></div>}
        </div>
      )}
      {over && <div className={`jb-ver${said === 'yes' || said === 'later' ? '' : ' ask'}`} role="status"><b>{told[said][0]}</b><p>{told[said][1]}</p></div>}
      {over ? <>{next}{said !== 'yes' && said !== 'shut' && <button type="button" className="tb-wh" onClick={() => setSaid('')}>{_t("Вернуться к ответам")}</button>}</> : (
        <>
          {!back && <div className="tb-card jb-steps"><b>{_t("Что будет дальше")}</b><ol>
            <li>{btn ? _tj("Откроется {0}. Ищи там кнопку «{1}», это «Откликнуться».", site, btn) : _tj("Откроется {0}. Там написано, как откликнуться.", site)}</li>
            <li>{_t("Обычно дальше форма компании. Вставь ответы отсюда. Иногда просят зарегистрироваться.")}</li>
            <li>{_t("Вернись сюда и отметь отклик.")}</li></ol></div>}
          <div className="tb-lbl">{_t("Твои ответы")}</div>
          {data.length > 0 && <div className="tb-card jb-rows">{data.map(([t, v]) => <Row key={t} t={t} v={v} />)}</div>}
          <button type="button" className={name ? 'tb-wh' : 'jb-green'} onClick={() => go({ v: 'data' })}>{name ? _t("Изменить мои данные") : _t("Заполнить мои данные")}</button>
          {f ? (
            <>
              {f.note && <p className="jb-note">{f.note}</p>}
              <div className="tb-card jb-rows">{T.map(([k, t, g]) => (edit ? <label key={k} className="jb-name">{t}<textarea className="jb-cv" rows={k === 'letter' ? 9 : 5} lang={j.l} value={signed(f[k])} onChange={(e) => keep({ ...f, [k]: e.target.value })} /></label> : f[k] && <Row key={k} t={t} v={signed(f[k])} lang={j.l} tr={tr ? signed(g) : ''} />))}</div>
              <div className="tb-r2">{(f.gwhy || f.gloss) && !edit && <button type="button" className="tb-wh" aria-pressed={tr} onClick={() => setTr(!tr)}>{tr ? _t("Скрыть перевод") : _t("Перевод ответов")}</button>}<button type="button" className="tb-wh" aria-pressed={edit} onClick={() => setEdit(!edit)}>{edit ? _t("Готово") : _t("Исправить")}</button></div>
            </>
          ) : (
            <>
              {m.me.trim().length < 15 && <Me m={m} up={up} />}
              <button type="button" className="tb-wh" disabled={busy || m.me.trim().length < 15} onClick={make}>{busy ? _t("Готовлю ответы…") : _t("Подготовить ответы и письмо")}</button>
              {!busy && <p className="tb-tiny">{_t("Напишем на языке вакансии: почему ты подходишь, твой опыт и письмо. Только из твоих слов.")}</p>}
            </>
          )}
          {err && <Oops f={err} />}
          <div className="tb-r2">{m.cv ? <PdfBtn m={m} /> : <button type="button" className="tb-wh" onClick={() => go({ v: 'cv' })}>{_t("Собрать резюме")}</button>}</div>
          <a className="tb-gold" href={urlOf(j)} target="_blank" rel="noopener" onClick={open}>{_tj("Открыть {0} ↗", site)}</a>
          {app && <p className="tb-tiny">{_t("Отклик уже отмечен в «Моё».")}</p>}
          <LaterPaid />
        </>
      )}
    </div>
  );
}
