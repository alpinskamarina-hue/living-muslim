// «Никах» as a service of its own, living-muslim.app/nikah (mockup approved 05.12.2026, variant Б).
// The service is a door and tools, not a dating site: no profile of anyone is ever shown here. Without signing in:
// the path by the sunnah, the test «Готов ли я к никаху», questions for the families' meeting, the istikhara and the
// nikah checklist. After signing in: «Мой никах», the same profile and steps as in the app (proposals still come
// only through one's own circles and the wali). New: /nikah/wali/<code>, a link that makes someone the wali without
// being in one's circles (supabase/nikah-wali-link.sql).
import { useEffect, useState } from 'react';
import { LANG, _t, _tj } from '../i18n';
import { authMe } from '../auth';
import { ensureMe } from '../cloud';
import { track } from '../usage';
import { MEET_QUESTIONS, refreshNikah, useNikahReady, useNikahMe, waliClaim, waliPeek, type WaliPeek } from '../nikah';
import { useNikahOpenReady, useMine2 } from '../nikahOpen';
import { useNikahAppReady } from '../nikahApp';
import { Arch } from './NikahArch';
import { ShareBtn } from './SvcShare';
import { nikahSpec, nikahQSpec, nikahTestSpec } from './SvcSpecs';
import { lazyNamed } from '../lazy';

const NikahPage = lazyNamed(() => import('./Nikah').then((m) => m.NikahPage));
const NikahLinkPage = lazyNamed(() => import('./NikahShare').then((m) => m.NikahLinkPage));
const MeetPage = lazyNamed(() => import('./NikahGrow').then((m) => m.MeetPage));
const PartnerPage = lazyNamed(() => import('./NikahGrow').then((m) => m.PartnerPage));
const NikahApp = lazyNamed(() => import('./NikahApp').then((m) => m.NikahApp));

const pre = () => (LANG === 'en' ? '/en' : '');
const moveTo = (p: string) => { try { if (pre() + p !== location.pathname) history.replaceState(null, '', pre() + p); } catch { /* */ } };
const load = <T,>(k: string, d: T): T => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) as T : d; } catch { return d; } };
const keep = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* */ } };

type Tab = 'path' | 'tools' | 'my';
type Tool = '' | 'questions' | 'test' | 'istikhara' | 'checklist';

const PATH = (): [string, string][] => [
  [_t("Намерение и дуа"), _t("Никах ради Аллаха: сохранить себя и создать семью. Начни с дуа.")],
  [_t("Анкета"), _t("5 коротких шагов, имя по желанию. Фото только по твоему выбору.")],
  [_t("Вали подтвердил"), _t("Или сестра решает сама. Брату вали не обязателен.")],
  [_t("Знакомство"), _t("«Рядом с тобой» или через знакомых. «Интересна» → «да» → контакты.")],
  [_t("Истихара"), _t("Два ракаата и дуа истихары (Бухари, 1162).")],
  [_t("Встреча семей"), _t("При махраме, с вопросами, которые важно обсудить заранее.")],
  [_t("Никах и валима"), _t("Вали, два свидетеля, махр, имам. Потом валима, угощение для близких.")],
];

const RULES = () => [
  _t("Имя по желанию: «Аиша, 31» или просто «Сестра, 31». Фамилия и контакты не показываются"),
  _t("Анкеты рядом видят только те, кто заполнил свою и принял правила"),
  _t("Никто не пишет незнакомым: «Интересна» → «да» → контакты"),
  _t("Фото по выбору: нет, размыто до разрешения или видно"),
  _t("Скрыть и пожаловаться на каждой анкете, жалобы проверяет владелец сервиса"),
];

export function NikahBody({ k, gate }: { k?: string; gate: () => boolean }) {
  const wali = k?.startsWith('wali/') ? k.slice(5) : '';
  // /nikah/a/<code>: a profile someone shared (supabase/nikah-share.sql); the tabs lead away from it.
  const [acode, setAcode] = useState(k?.startsWith('a/') ? k.slice(2) : '');
  const first: Tab = k === 'my' || wali ? 'my' : k && k !== 'tools' && !k.startsWith('a/') ? 'tools' : k === 'tools' ? 'tools' : 'path';
  const [tab, setTab] = useState<Tab>(first);
  const [tool, setTool] = useState<Tool>(k === 'questions' || k === 'test' ? k : '');
  const go = (t: Tab, x: Tool = '') => {
    setTab(t); setTool(x); setAcode(''); window.scrollTo(0, 0);
    moveTo(t === 'path' ? '/nikah' : t === 'my' ? (wali ? `/nikah/wali/${wali}` : '/nikah/my') : x === 'questions' || x === 'test' ? `/nikah/${x}` : '/nikah/tools');
  };
  // 13.12.2026: a signed-in person on /nikah or /nikah/my gets the mini-app itself (Сегодня · Анкеты · Знакомства · Мой никах).
  const app = useNikahAppReady();
  // a meeting for sisters, the numbers of a partner's link (supabase/nikah-grow.sql): pages of their own, without the tabs
  if (k?.startsWith('m/')) return <div className="nks"><MeetPage code={k.slice(2)} gate={gate} /></div>;
  if (k?.startsWith('p/')) return <div className="nks"><PartnerPage k={k.slice(2)} /></div>;
  if (app && authMe() && !wali && !acode && (!k || k === 'my')) return <div className="nks nks-app"><MyTab gate={gate} /></div>;

  return (
    <div className="nks">
      <div className="seg nks-tabs" role="group" aria-label={_t("Никах")}>
        <button type="button" aria-pressed={!acode && tab === 'path'} onClick={() => go('path')}>{_t("Путь")}</button>
        <button type="button" aria-pressed={!acode && tab === 'tools'} onClick={() => go('tools')}>{_t("Инструменты")}</button>
        <button type="button" aria-pressed={!acode && tab === 'my'} onClick={() => go('my')}>{_t("Мой никах")}</button>
      </div>
      {acode ? <NikahLinkPage code={acode} gate={gate} onMy={() => go('my')} /> : <>
      {tab === 'path' && <PathTab onStart={() => go('my')} onTool={(x) => go('tools', x)} />}
      {tab === 'tools' && (tool === '' ? <ToolsList onTool={(x) => go('tools', x)} />
        : <><button type="button" className="link-btn nks-back" onClick={() => go('tools')}>{_t("← Все инструменты")}</button>
          {tool === 'questions' && <Questions />}
          {tool === 'test' && <ReadyTest onStart={() => go('my')} />}
          {tool === 'istikhara' && <Istikhara />}
          {tool === 'checklist' && <Checklist />}</>)}
      {tab === 'my' && (wali ? <WaliPage code={wali} gate={gate} /> : <MyTab gate={gate} />)}
      </>}
    </div>
  );
}

/** What the app already knows is done on the path (profile, wali, a mutual «да», istikhara). */
function useAutoDone(): number[] {
  const signed = Boolean(authMe());
  const ready = useNikahReady();
  const me = useNikahMe(ready && signed);
  const v2 = useNikahOpenReady();
  const m2 = useMine2(v2 && signed);
  const mine = me?.mine;
  const out: number[] = [];
  if (mine) out.push(1);
  if (mine && (mine.wali_ok || m2?.self_wali || (mine.gender === 'm' && mine.wali))) out.push(2);
  if (load('lm.nk.ist', 0) > 0) out.push(4);
  return out;
}

function PathTab({ onStart, onTool }: { onStart: () => void; onTool: (t: Tool) => void }) {
  const auto = useAutoDone();
  const [own, setOwn] = useState<Record<number, boolean>>(() => load('lm.nk.path', {}));
  const done = (i: number) => own[i] ?? auto.includes(i);
  const tap = (i: number) => { const n = { ...own, [i]: !done(i) }; setOwn(n); keep('lm.nk.path', n); if (!done(i)) track('nikah', `path_${i + 1}`); };
  const list = PATH();
  const n = list.filter((_, i) => done(i)).length;
  return (
    <>
      <div className="nko">
        <Arch t={_t("Мой путь к никаху")} s={_tj("{0} из {1} · да облегчит Аллах", n, list.length)} />
        <div className="nko-in">
          <div className="nko-card">
            <div className="nko-prog"><i style={{ width: `${(n / list.length) * 100}%` }} /></div>
            {list.map(([t, s], i) => (
              <button key={t} type="button" className={`nko-st${done(i) ? ' done' : ''}`} aria-pressed={done(i)} onClick={() => tap(i)}>
                <span className="nko-box"><span>{done(i) ? '✓' : ''}</span></span><span className="tx"><b>{t}</b><small>{s}</small></span>
              </button>
            ))}
          </div>
          <p className="nko-note">{_t("Нажми на шаг, когда он сделан. Отметки видишь только ты.")}</p>
        </div>
      </div>
      <small className="fd-lbl nks-lbl">{_t("Без регистрации")}</small>
      <ToolTiles onTool={onTool} />
      <button type="button" className="nko-btn" onClick={onStart}>{authMe() ? _t("Мой никах и анкеты рядом") : _t("Начать свою анкету")}</button>
      <div className="nks-shield">
        <b>{_t("Правила сервиса")}</b>
        {RULES().map((r) => <span key={r}>✓ {r}</span>)}
      </div>
      <ShareBtn ghost label={_t("Поделиться сервисом")} spec={nikahSpec()} />
    </>
  );
}

const TOOLS = (): [Tool, string, string][] => [
  ['test', _t("Готов ли я?"), _t("Тест, 12 вопросов")],
  ['questions', _t("Вопросы семьям"), _t("Для первой встречи")],
  ['istikhara', _t("Истихара"), _t("Дуа и как совершать")],
  ['checklist', _t("Чек-лист никаха"), _t("Вали, махр, свидетели")],
];
function ToolTiles({ onTool }: { onTool: (t: Tool) => void }) {
  return (
    <div className="nks-tiles">
      {TOOLS().map(([k, t, s]) => <button key={k} type="button" className="nks-tile" onClick={() => onTool(k)}><b>{t}</b><small>{s}</small></button>)}
    </div>
  );
}
function ToolsList({ onTool }: { onTool: (t: Tool) => void }) {
  return (
    <>
      <p className="tiny">{_t("Всё здесь работает без входа и остаётся только на твоём телефоне.")}</p>
      <ToolTiles onTool={onTool} />
    </>
  );
}

// ── Вопросы для встречи семей ──
const MORE_Q = () => [
  _t("Как смотришь на учёбу и работу жены?"),
  _t("Какой махр считаешь правильным?"),
  _t("Как проводим праздники и время с роднёй?"),
  _t("Что делаем, когда не согласны друг с другом?"),
];
export function Questions() {
  const all = [...MEET_QUESTIONS, ...MORE_Q()];
  const [on, setOn] = useState<number[]>(() => load('lm.nk.q', [0, 1, 3]));
  const set = (i: number) => { const n = on.includes(i) ? on.filter((x) => x !== i) : [...on, i]; setOn(n); keep('lm.nk.q', n); };
  const text = `${_t("Вопросы для встречи семей перед никахом:")}\n${all.filter((_, i) => on.includes(i)).map((q) => `• ${q}`).join('\n')}\n\n${_t("Список из Living Muslim:")} https://living-muslim.app${pre()}/nikah/questions`;
  return (
    <>
      <h2 className="nks-h">{_t("Вопросы для встречи семей")}</h2>
      <p className="tiny">{_t("Отметь, что важно спросить. Без имён и личных данных.")}</p>
      <div className="h-card nks-list">
        {all.map((q, i) => (
          <label key={q} className="nks-q"><input type="checkbox" checked={on.includes(i)} onChange={() => set(i)} /><span>{q}</span></label>
        ))}
      </div>
      <a className="pri-btn big-btn nks-a" href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener" onClick={() => track('nikah', 'q_send')}>{_t("Отправить родителям в WhatsApp")}</a>
      <ShareBtn ghost label={_t("Поделиться списком")} spec={nikahQSpec()} />
    </>
  );
}

// ── Тест «Готов ли я к никаху» ──
type Area = 'faith' | 'char' | 'home' | 'money' | 'family';
const AREA = (): Record<Area, string> => ({ faith: _t("вера"), char: _t("характер"), home: _t("дом и быт"), money: _t("деньги"), family: _t("семья") });
const TEST = (): [Area, string][] => [
  ['faith', _t("Я совершаю пять намазов")],
  ['faith', _t("Я знаю права и обязанности мужа и жены в исламе")],
  ['char', _t("Я умею спокойно говорить, когда не согласен")],
  ['char', _t("Я могу признать ошибку и попросить прощения")],
  ['char', _t("Я держу слово и выполняю обещанное")],
  ['home', _t("Я умею готовить простую еду и вести быт")],
  ['home', _t("Я понимаю, где мы будем жить первое время")],
  ['money', _t("У меня есть доход или ясный план, каким он будет")],
  ['money', _t("Я знаю, что такое махр и как его обсуждают")],
  ['money', _t("У меня нет долгов, которые я не могу закрыть")],
  ['family', _t("Мои родители знают о моём намерении")],
  ['family', _t("Есть старший из семьи, который поможет с никахом (для сестры это вали)")],
];
const ANS = (): [number, string][] => [[2, _t("Да")], [1, _t("Отчасти")], [0, _t("Пока нет")]];
const READ = (): Record<Area, string> => ({
  faith: _t("Курс о семье в исламе и права супругов"), char: _t("Как говорить, когда не согласны"), home: _t("Быт: готовка, бюджет, жильё"),
  money: _t("Махр простыми словами и семейный бюджет"), family: _t("Поговорить с родителями о намерении"),
});

export function ReadyTest({ onStart }: { onStart: () => void }) {
  const qs = TEST();
  const [a, setA] = useState<number[]>(() => load('lm.nk.test', [] as number[]));
  const [i, setI] = useState(() => (a.length >= qs.length ? qs.length : a.length));
  const answer = (v: number) => {
    const n = [...a.slice(0, i), v];
    setA(n); keep('lm.nk.test', n); setI(i + 1);
    if (n.length === qs.length) track('nikah', 'test_done');
  };
  if (i < qs.length) {
    return (
      <>
        <h2 className="nks-h">{_t("Готов ли я к никаху?")}</h2>
        <p className="tiny">{_tj("Вопрос {0} из {1} · {2}", i + 1, qs.length, AREA()[qs[i][0]])}</p>
        <div className="nks-bar"><i style={{ width: `${(i / qs.length) * 100}%` }} /></div>
        <div className="h-card nks-tq"><b>{qs[i][1]}</b></div>
        <div className="nks-ans">{ANS().map(([v, t]) => <button key={v} type="button" className="ghost-btn" onClick={() => answer(v)}>{t}</button>)}</div>
        {i > 0 && <button type="button" className="link-btn" onClick={() => setI(i - 1)}>{_t("← Назад")}</button>}
        <p className="tiny">{_t("Ответы остаются только на твоём телефоне.")}</p>
      </>
    );
  }
  const areas = Object.keys(AREA()) as Area[];
  const avg = (ar: Area) => { const xs = qs.map((q, j) => (q[0] === ar ? a[j] : -1)).filter((x) => x >= 0); return xs.reduce((s, x) => s + x, 0) / (xs.length || 1); };
  const sum = a.reduce((s, x) => s + x, 0);
  const strong = areas.filter((x) => avg(x) >= 1.5).map((x) => AREA()[x]);
  const weak = areas.filter((x) => avg(x) < 1);
  const head = sum >= 19 ? _t("Ты на хорошем пути") : sum >= 12 ? _t("Хорошая основа, есть что подтянуть") : _t("Спокойно готовься, время есть");
  return (
    <>
      <h2 className="nks-h">{_t("Готов ли я к никаху?")}</h2>
      <div className="h-card nks-res">
        <b>{head}</b>
        {strong.length > 0 && <p>{_tj("Сильные стороны: {0}.", strong.join(', '))}</p>}
        {weak.length > 0 && <p>{_tj("Подтянуть: {0}.", weak.map((x) => AREA()[x]).join(', '))}</p>}
        {weak.length > 0 && <div className="nks-pills">{weak.map((x) => <span key={x}>{READ()[x]}</span>)}</div>}
      </div>
      <div className="nks-hadith">{_t("«О молодые люди! Кто из вас может жениться, пусть женится…» (аль-Бухари, 5066; Муслим, 1400)")}</div>
      <button type="button" className="pri-btn big-btn" onClick={onStart}>{_t("Начать свою анкету")}</button>
      <ShareBtn ghost label={_t("Отправить тест другу")} spec={nikahTestSpec()} />
      <p className="tiny">{_t("В ссылке нет твоего результата. Друг увидит только приглашение пройти тест.")}</p>
      <button type="button" className="link-btn" onClick={() => { setA([]); keep('lm.nk.test', []); setI(0); }}>{_t("Пройти заново")}</button>
    </>
  );
}

// ── Истихара ──
const IST_AR = 'اللَّهُمَّ إِنِّي أَسْتَخِيرُكَ بِعِلْمِكَ، وَأَسْتَقْدِرُكَ بِقُدْرَتِكَ، وَأَسْأَلُكَ مِنْ فَضْلِكَ الْعَظِيمِ، فَإِنَّكَ تَقْدِرُ وَلَا أَقْدِرُ، وَتَعْلَمُ وَلَا أَعْلَمُ، وَأَنْتَ عَلَّامُ الْغُيُوبِ، اللَّهُمَّ إِنْ كُنْتَ تَعْلَمُ أَنَّ هَذَا الْأَمْرَ خَيْرٌ لِي فِي دِينِي وَمَعَاشِي وَعَاقِبَةِ أَمْرِي فَاقْدُرْهُ لِي وَيَسِّرْهُ لِي ثُمَّ بَارِكْ لِي فِيهِ، وَإِنْ كُنْتَ تَعْلَمُ أَنَّ هَذَا الْأَمْرَ شَرٌّ لِي فِي دِينِي وَمَعَاشِي وَعَاقِبَةِ أَمْرِي فَاصْرِفْهُ عَنِّي وَاصْرِفْنِي عَنْهُ، وَاقْدُرْ لِيَ الْخَيْرَ حَيْثُ كَانَ ثُمَّ أَرْضِنِي بِهِ';
export function Istikhara() {
  const [n, setN] = useState<number>(() => load('lm.nk.ist', 0));
  const did = () => { const x = n + 1; setN(x); keep('lm.nk.ist', x); track('nikah', 'istikhara'); };
  return (
    <>
      <h2 className="nks-h">{_t("Истихара")}</h2>
      <div className="h-card nks-ist">
        <small className="fd-lbl">{_t("Как совершать")}</small>
        <p>{_t("Соверши два ракаата, кроме обязательного намаза, затем прочитай дуа. На словах «это дело» назови своё дело, например никах с этим человеком.")}</p>
        <p lang="ar" dir="rtl" className="nks-ar">{IST_AR}</p>
        <p className="nks-tr">{_t("«О Аллах, я прошу Тебя помочь мне Твоим знанием и прошу Тебя придать мне сил Твоим могуществом, и прошу Тебя о Твоей великой милости. Ты можешь, а я не могу, Ты знаешь, а я не знаю, и Ты знаешь всё сокрытое. О Аллах, если Ты знаешь, что это дело будет благом для меня в моей религии, в моей жизни и по исходу моего дела, то предопредели его мне, облегчи его для меня и благослови меня в нём. А если Ты знаешь, что это дело будет злом для меня в моей религии, в моей жизни и по исходу моего дела, то отврати его от меня и отврати меня от него, и предопредели мне благо, где бы оно ни было, а потом приведи меня к довольству им».")}</p>
        <small className="tiny">{_t("аль-Бухари, 1162")}</small>
      </div>
      <p className="tiny">{_t("Ответ не обязательно приходит во сне. Смотри, облегчается ли дело, и советуйся с близкими. Истихару можно повторять.")}</p>
      <button type="button" className="ghost-btn big-btn" onClick={did}>{n ? _tj("Совершил ещё раз · всего {0}", n + 1) : _t("Я совершил истихару")}</button>
      {n > 0 && <p className="tiny">{_tj("Отмечено: {0}. Это видно только тебе.", n)}</p>}
    </>
  );
}

// ── Чек-лист никаха ──
const CHECK = (): [string, string][] => [
  [_t("Вали согласен"), _t("Для сестры вали обязателен")],
  [_t("Махр обсуждён"), _t("Сумма или вещь, сразу или позже")],
  [_t("Два свидетеля"), _t("Мужчины-мусульмане")],
  [_t("Имам и дата"), _t("Кто проведёт никах и когда")],
  [_t("Место и гости"), _t("Мечеть, дом или зал")],
  [_t("Валима"), _t("Угощение для близких после никаха")],
];
export function Checklist() {
  const list = CHECK();
  const [on, setOn] = useState<number[]>(() => load('lm.nk.check', [] as number[]));
  const set = (i: number) => { const n = on.includes(i) ? on.filter((x) => x !== i) : [...on, i]; setOn(n); keep('lm.nk.check', n); };
  const text = `${_t("Чек-лист никаха:")}\n${list.map(([t], i) => `${on.includes(i) ? '✅' : '⬜'} ${t}`).join('\n')}\n\n${_t("Из Living Muslim:")} https://living-muslim.app${pre()}/nikah/tools`;
  return (
    <>
      <h2 className="nks-h">{_t("Чек-лист никаха")}</h2>
      <p className="tiny">{_t("Для тех, кто уже нашёл пару. Отметки остаются на твоём телефоне.")}</p>
      <div className="h-card nks-list">
        {list.map(([t, s], i) => (
          <label key={t} className="nks-q"><input type="checkbox" checked={on.includes(i)} onChange={() => set(i)} /><span><b>{t}</b><small>{s}</small></span></label>
        ))}
      </div>
      <p className="tiny">{_tj("Готово {0} из {1}", on.length, list.length)}</p>
      <a className="ghost-btn big-btn nks-a" href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener">{_t("Отправить семье в WhatsApp")}</a>
    </>
  );
}

// ── Мой никах ──
function MyTab({ gate }: { gate: () => boolean }) {
  const me = authMe();
  const [ok, setOk] = useState(false);
  const ready = useNikahReady();
  const app = useNikahAppReady();
  useEffect(() => { if (me) void ensureMe(me.name || '').then(() => { setOk(true); void refreshNikah(); }).catch(() => setOk(true)); }, [me?.email]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!me) {
    return (
      <div className="h-card nks-in">
        <b>{_t("Твоя анкета и шаги")}</b>
        <p>{_t("Анкета из 5 шагов (имя по желанию), вали по выбору, анкеты братьев или сестёр рядом с тобой и шаги до никаха.")}</p>
        <button type="button" className="pri-btn big-btn" onClick={() => gate()}>{_t("Войти и начать")}</button>
        <p className="tiny">{_t("Вход нужен, чтобы анкета и предложения были только твоими. Это бесплатно.")}</p>
      </div>
    );
  }
  if (!ok || !ready) return <p className="page-sub">{_t("Загружаю…")}</p>;
  // Since 13.12.2026 the signed-in person gets the mini-app (src/components/NikahApp.tsx); the old page stays until nikah-app.sql is run.
  if (app) return <div className="sv-sess la-svc"><NikahApp page /></div>;
  return <div className="nks-my"><NikahPage /></div>;
}

// ── /nikah/wali/<code> ──
const CLAIM = 'lm.nk.claim';
function WaliPage({ code, gate }: { code: string; gate: () => boolean }) {
  const [p, setP] = useState<WaliPeek | 'nosql' | 'net' | null>(null);
  const [st, setSt] = useState<'' | 'busy' | 'done' | 'self' | 'err' | 'no'>('');
  const me = authMe();
  useEffect(() => { void waliPeek(code).then(setP); track('nikah', 'wali_open'); }, [code]);
  const claim = async () => {
    if (!gate()) { keep(CLAIM, code); return; }
    setSt('busy');
    try { await ensureMe(authMe()?.name || ''); } catch { /* */ }
    const r = await waliClaim(code);
    try { localStorage.removeItem(CLAIM); } catch { /* */ }
    if (r === 'ok') { await refreshNikah(); setSt('done'); track('nikah', 'wali_claim'); } else setSt(r === 'self' ? 'self' : 'err');
  };
  // Back from signing in: go on with what was pressed.
  useEffect(() => { if (me && p && typeof p === 'object' && p.state === 'ok' && load(CLAIM, '') === code && !st) void claim(); }, [me?.email, p]); // eslint-disable-line react-hooks/exhaustive-deps

  if (st === 'done') {
    return (
      <>
        <div className="nks-shield"><b>{_t("Спасибо! Теперь посмотри анкету и подтверди")}</b><span>{_t("Ниже просьба быть вали с анкетой. Подтверди, если согласен.")}</span></div>
        <MyTab gate={gate} />
      </>
    );
  }
  if (!p) return <p className="page-sub">{_t("Загружаю…")}</p>;
  if (p === 'nosql' || p === 'net') return <div className="h-card nks-in"><p>{_t("Не получилось открыть ссылку. Проверь интернет и попробуй ещё раз.")}</p></div>;
  if (p.state !== 'ok') {
    return (
      <div className="h-card nks-in">
        <b>{p.state === 'used' ? _t("Эта ссылка уже использована") : p.state === 'old' ? _t("Срок ссылки закончился") : _t("Ссылка не найдена")}</b>
        <p>{_t("Попроси прислать новую ссылку. Она работает 7 дней и для одного человека.")}</p>
      </div>
    );
  }
  const who = p.name || _t("Человек");
  return (
    <>
      <div className="h-card nks-in">
        <small className="fd-lbl">{_t("Просьба быть вали")}</small>
        <b>{p.rel ? _tj("{0} просит вас ({1}) помочь в поиске пары", who, p.rel) : _tj("{0} просит вас помочь в поиске пары", who)}</b>
        <p>{p.gender === 'f'
          ? _t("Вы увидите её анкету и все предложения. Семьи говорят через вас. Без вашего подтверждения её анкету не увидит никто.")
          : _t("Вы увидите его анкету и все предложения. Семьи будут говорить через вас.")}</p>
        <p>{_t("В анкете нет фото и контактов. Контакт другой семьи открывается только после истихары.")}</p>
      </div>
      {st === 'no' ? <p className="tiny">{_t("Хорошо. Ничего не сохранено, можно просто закрыть страницу.")}</p> : (
        <>
          <button type="button" className="pri-btn big-btn" disabled={st === 'busy'} onClick={claim}>{st === 'busy' ? _t("Секунду…") : me ? _t("Открыть анкету") : _t("Войти и открыть анкету")}</button>
          <button type="button" className="ghost-btn big-btn" onClick={() => setSt('no')}>{_t("Отказаться")}</button>
        </>
      )}
      {st === 'self' && <div className="warn">{_t("Это твоя собственная ссылка. Отправь её своему вали.")}</div>}
      {st === 'err' && <div className="warn">{_t("Не получилось. Возможно, ссылку уже открыл другой человек. Попроси новую.")}</div>}
      <p className="tiny">{_t("Анкета показывается только после входа, чтобы её не увидел тот, кому ссылка попала случайно.")}</p>
    </>
  );
}
