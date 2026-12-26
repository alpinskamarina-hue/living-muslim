// Никах v2 (mockup approved 05.12.2026): the 5-step profile, «Рядом с тобой», an open profile, «Интересна» and answers.
// Rules kept from the mockup: no names and no messages between strangers; distance by city (≈ км); 10 new profiles a
// day; contacts and a blurred photo open only after «да»; hide and report on every profile; a sister decides herself
// whether she searches with a wali (then «Интересна» also goes to him). Server: supabase/nikah-open.sql.
import { needConsent } from '../consent';
import { useEffect, useState } from 'react';
import { _t, _tj } from '../i18n';
import { cloudMe, meRpc, myCircles, kindOf } from '../cloud';
import { track } from '../usage';
import { nikahPeople, refreshNikah, where, type NkData, type NkMine, type NkPerson } from '../nikah';
import {
  optsFor, optLabel, MULTI, multiOf, show, polyQ, match, fullness, distKm, myPlace, makePics,
  useMine2, refreshMine2, nikahPic, nikahConsent, nikahNear, nikahLike, nikahLikeAnswer, nikahLikes, nikahHide, nikahReport,
  type NkMine2, type NkOpen, type NkNear, type NkLikeIn, type NkLikeOut, type Opt,
} from '../nikahOpen';
import { nikahHelpAct } from '../nikahApp';
import { CountryField, RELS } from './Nikah';
import { Arch } from './NikahArch';

type G = 'm' | 'f' | '';
const LABEL = (k: keyof NkData, g: G): string => ({
  age: _t("Возраст"), height: _t("Рост, см"), marital: _t("Семейное положение"), have: _t("Дети сейчас"), country: _t("Страна"), city: _t("Город"),
  origin: _t("Происхождение"), langs: _t("Языки"), prayer: _t("Намаз"), quran: _t("Коран"), madhab: _t("Мазхаб"), dress: _t("Как одеваюсь"),
  edu: _t("Образование"), work: _t("Дело или работа"), move: _t("Переезд"), traits: _t("Характер"),
  wAgeFrom: g === 'f' ? _t("Возраст мужа от") : _t("Возраст жены от"), wAgeTo: _t("до"), wDist: _t("Насколько далеко"),
  wValues: g === 'f' ? _t("Важно в муже") : _t("Важно в жене"), kids: _t("Дети в будущем"), wWork: _t("Работа жены после никаха"),
  wPoly: polyQ(g), wChild: g === 'f' ? _t("Ребёнок мужа от прошлого брака") : _t("Ребёнок жены от прошлого брака"), wKids: '',
} as Record<keyof NkData, string>)[k] ?? k;

function Chips({ k, d, set, g, multi, max }: { k: keyof NkData; d: NkData; set: (d: NkData) => void; g: G; multi?: () => Opt[]; max?: number }) {
  const list = multi ? multi() : optsFor(k, g);
  const cur = multi ? multiOf(d[k]) : [];
  return (
    <div className="nko-chips">
      {list.map((o) => {
        const on = multi ? cur.includes(o.v) : d[k] === o.v;
        const tap = () => {
          if (!multi) { set({ ...d, [k]: on ? '' : o.v }); return; }
          const n = on ? cur.filter((x) => x !== o.v) : max && cur.length >= max ? cur : [...cur, o.v];
          set({ ...d, [k]: n.join(',') });
        };
        return <button key={o.v} type="button" aria-pressed={on} onClick={tap}>{optLabel(o, g)}</button>;
      })}
    </div>
  );
}
const F = ({ l, children, req }: { l: string; children: React.ReactNode; req?: boolean }) => <label className="nko-f"><span>{l}{req && <em> *</em>}</span>{children}</label>;
const Inp = ({ k, d, set, ph, num, max = 40 }: { k: keyof NkData; d: NkData; set: (d: NkData) => void; ph?: string; num?: boolean; max?: number }) => (
  <input className="nko-inp" value={d[k] ?? ''} maxLength={num ? 3 : max} inputMode={num ? 'numeric' : undefined} placeholder={ph}
    onChange={(e) => set({ ...d, [k]: num ? e.target.value.replace(/\D/g, '') : e.target.value })} />
);

const STEP_T = () => [_t("Обо мне"), _t("Вера"), _t("Жизнь"), _t("Кого ищу"), _t("Вали, фото и кто видит")];

/** The profile in 5 short steps (replaces the old one-page form once nikah-open.sql is in the base). */
export function NikahWizard({ mine, onDone }: { mine: NkMine | null; onDone: () => void }) {
  const m2 = useMine2();
  const [step, setStep] = useState(0);
  const [g, setG] = useState<G>(mine?.gender ?? '');
  const [d, setD] = useState<NkData>(mine?.data ?? {});
  const [about, setAbout] = useState(mine?.about ?? '');
  const [selfWali, setSelfWali] = useState<boolean | null>(null);
  const [wali, setWali] = useState(mine?.wali ?? '');
  const [rel, setRel] = useState(mine?.wali_rel || _t("отец"));
  const [circles, setCircles] = useState<string[]>(mine?.circles ?? []);
  const [shared, setShared] = useState<string[]>(mine?.shared.map((s) => s.uid) ?? []);
  const [open, setOpen] = useState<boolean | null>(null);
  const [photo, setPhoto] = useState<NkMine2['photo'] | null>(null);
  const [pic, setPic] = useState<{ full: string; blur: string } | null | undefined>(undefined); // undefined = unchanged
  const [contact, setContact] = useState<string | null>(null);
  const [people, setPeople] = useState<NkPerson[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  // 18+ and consent (06.12.2026, legal docs): a new profile needs the tick; an existing one already agreed.
  const [ok18, setOk18] = useState(Boolean(mine));
  // A new profile: a separate yes to a person of the team, by choice (supabase/nikah-desk2.sql); later it is a switch in «Мой никах».
  const [team, setTeam] = useState(false);
  useEffect(() => { void nikahPeople().then(setPeople); }, []);
  const sw = selfWali ?? m2?.self_wali ?? false;
  const op = open ?? m2?.open ?? true;
  const ph = photo ?? m2?.photo ?? 'none';
  const ct = contact ?? m2?.contact ?? '';
  const curPic = pic === undefined ? m2?.pic ?? null : pic?.full ?? null;
  const toggle = (l: string[], v: string) => (l.includes(v) ? l.filter((x) => x !== v) : [...l, v]);

  const need = [
    !g || !d.age || !d.country || !d.city ? _t("Выбери, кто ищет, напиши возраст, страну и город.")
      : Number(d.age) < 18 ? _t("Анкету никаха можно создать только с 18 лет.") : '',
    !d.prayer ? _t("Отметь намаз.") : '',
    '',
    !d.wPoly ? (g === 'f' ? _t("Ответь, готова ли ты быть второй женой.") : _t("Выбери, какую жену ищешь.")) : '',
    !ok18 ? _t("Подтверди, что тебе есть 18 лет и ты согласен с условиями.") : '',
  ];
  const next = () => { if (need[step]) { setErr(need[step]); return; } setErr(''); setStep(step + 1); window.scrollTo(0, 0); };
  const save = async () => {
    const bad = need.findIndex(Boolean);
    if (bad >= 0) { setStep(bad); setErr(need[bad]); return; }
    if (!(await needConsent('nikah'))) return;
    setBusy(true); setErr('');
    const place = myPlace();
    const p = {
      gender: g, data: d, about, circles, shared, wali: wali || null, wali_rel: wali ? rel : '', active: mine?.active ?? true,
      self_wali: g === 'f' && sw, open: op, lat: place?.lat ?? null, lng: place?.lng ?? null, photo: curPic ? ph : 'none', contact: ct,
    };
    const r = await meRpc<string>('lm_nikah_save', { p }).catch(() => 'error');
    if (r === 'ok' && pic !== undefined) await nikahPic(pic?.full ?? null, pic?.blur ?? null);
    if (r === 'ok' && !mine && team) await nikahHelpAct('team');
    setBusy(false);
    if (r !== 'ok') { setErr(_t("Не удалось сохранить. Проверь интернет и попробуй ещё раз.")); return; }
    track('nikah', mine ? 'profile_edit' : 'profile_new');
    await Promise.all([refreshNikah(), refreshMine2()]);
    onDone();
  };
  const onFile = async (f?: File | null) => {
    if (!f) return;
    const x = await makePics(f);
    if (!x) { setErr(_t("Не получилось взять это фото. Попробуй другое.")); return; }
    setPic(x); if (ph === 'none') setPhoto('blur');
  };
  const other = g === 'f' ? _t("братьям") : _t("сёстрам");

  return (
    <div className="nko">
      <Arch t={_tj("Анкета · {0} из 5", step + 1)} s={STEP_T()[step]} />
      <div className="nko-in">
        <div className="nko-dots">{STEP_T().map((t, i) => <button key={t} type="button" aria-label={t} className={i <= step ? 'on' : ''} onClick={() => setStep(i)} />)}</div>
        {step === 0 && (
          <div className="nko-card">
            <F l={_t("Кто ищет")} req>
              <div className="nko-chips">
                <button type="button" aria-pressed={g === 'm'} onClick={() => setG('m')}>{_t("Брат, ищу жену")}</button>
                <button type="button" aria-pressed={g === 'f'} onClick={() => setG('f')}>{_t("Сестра, ищу мужа")}</button>
              </div>
            </F>
            <div className="nko-two"><F l={LABEL('age', g)} req><Inp k="age" d={d} set={setD} ph="27" num /></F><F l={LABEL('height', g)}><Inp k="height" d={d} set={setD} ph="170" num /></F></div>
            <F l={LABEL('marital', g)}><Chips k="marital" d={d} set={setD} g={g} /></F>
            <F l={LABEL('have', g)}><Chips k="have" d={d} set={setD} g={g} /></F>
            <F l={_t("Страна и город")} req><CountryField v={d.country ?? ''} set={(v) => setD({ ...d, country: v })} /><Inp k="city" d={d} set={setD} ph={_t("Амстердам")} /></F>
            <F l={_t("Происхождение (по желанию)")}><Inp k="origin" d={d} set={setD} ph={g === 'f' ? _t("татарка") : _t("татарин")} /></F>
            <F l={LABEL('langs', g)}><Chips k="langs" d={d} set={setD} g={g} multi={MULTI.langs} /></F>
            <F l={_t("Имя (по желанию)")}><Inp k="name" d={d} set={setD} ph={g === 'f' ? _t("Аиша") : _t("Юсуф")} /></F>
            <p className="nko-note">{_t("Имя пишешь, только если хочешь. Без имени в анкете будет «Сестра, 31» или «Брат, 34». Фамилию и контакты сюда не пиши.")}</p>
          </div>
        )}
        {step === 1 && (
          <div className="nko-card">
            <F l={LABEL('prayer', g)} req><Chips k="prayer" d={d} set={setD} g={g} /></F>
            <F l={LABEL('quran', g)}><Chips k="quran" d={d} set={setD} g={g} /></F>
            <F l={LABEL('madhab', g)}><Chips k="madhab" d={d} set={setD} g={g} /></F>
            {g === 'f' && <F l={LABEL('dress', g)}><Chips k="dress" d={d} set={setD} g={g} /></F>}
            <p className="nko-note">{_t("Всё по желанию, кроме намаза. Внешность описывается словами, не фото.")}</p>
          </div>
        )}
        {step === 2 && (
          <div className="nko-card">
            <div className="nko-two"><F l={LABEL('edu', g)}><Inp k="edu" d={d} set={setD} ph={_t("Высшее")} /></F><F l={LABEL('work', g)}><Inp k="work" d={d} set={setD} ph={g === 'f' ? _t("Медсестра") : _t("Инженер")} /></F></div>
            <F l={LABEL('move', g)}><Chips k="move" d={d} set={setD} g={g} /></F>
            <F l={_t("Характер в 3 словах")}><Chips k="traits" d={d} set={setD} g={g} multi={MULTI.traits} max={3} /></F>
            <F l={_t("Пара строк о себе (без контактов)")}>
              <textarea className="nko-inp" rows={3} maxLength={300} value={about} placeholder={g === 'f' ? _t("Хочу семью, где намаз и Коран в центре") : _t("Ищу жену, с которой будем вместе расти в вере")} onChange={(e) => setAbout(e.target.value)} />
            </F>
          </div>
        )}
        {step === 3 && (
          <div className="nko-card">
            <F l={g === 'f' ? _t("Возраст мужа") : _t("Возраст жены")}><div className="nko-two"><Inp k="wAgeFrom" d={d} set={setD} ph={_t("от")} num /><Inp k="wAgeTo" d={d} set={setD} ph={_t("до")} num /></div></F>
            <F l={LABEL('wDist', g)}><Chips k="wDist" d={d} set={setD} g={g} /></F>
            <F l={LABEL('wValues', g)}><Chips k="wValues" d={d} set={setD} g={g} multi={MULTI.wValues} /></F>
            <F l={LABEL('kids', g)}><Chips k="kids" d={d} set={setD} g={g} /></F>
            <F l={g === 'f' ? _t("Работа после никаха") : LABEL('wWork', g)}><Chips k="wWork" d={d} set={setD} g={g} /></F>
            <div className="nko-poly">
              <F l={polyQ(g)} req><Chips k="wPoly" d={d} set={setD} g={g} /></F>
              {g === 'f' && <p className="nko-note">{_t("Брат, который ищет вторую жену, не увидит твою анкету, если ты ответишь «не готова».")}</p>}
              {g === 'm' && <p className="nko-note">{_t("Сёстры, которые не готовы быть второй женой, не увидят твою анкету, если ты ищешь вторую жену.")}</p>}
            </div>
            <F l={LABEL('wChild', g)}><Chips k="wChild" d={d} set={setD} g={g} /></F>
            <p className="nko-note">{_t("По этим ответам каталог считает совпадения и ставит самые подходящие анкеты выше.")}</p>
          </div>
        )}
        {step === 4 && (
          <>
            <div className="nko-card">
              <small className="nko-lbl">{_t("Вали")}</small>
              {g === 'f' && (
                <>
                  <div className="nko-seg">
                    <button type="button" aria-pressed={!sw} onClick={() => setSelfWali(false)}>{_t("Со мной вали")}</button>
                    <button type="button" aria-pressed={sw} onClick={() => setSelfWali(true)}>{_t("Решаю сама")}</button>
                  </div>
                  <p className="nko-note">{_t("В ханафитском мазхабе взрослая женщина может заключить никах сама. В шафиитском, маликитском и ханбалитском вали обязателен. Если сомневаешься, спроси имама.")}</p>
                  <p className="nko-note">{sw ? _t("«Интересна» будет приходить только тебе.") : _t("Анкету увидят после того, как вали подтвердит. «Интересна» приходит тебе и вали.")}</p>
                </>
              )}
              {(g === 'm' || !sw) && (
                <>
                  <select className="nko-inp" value={wali} onChange={(e) => setWali(e.target.value)}>
                    <option value="">{g === 'f' ? _t("Выбери вали из своих кругов") : _t("Без вали (можно добавить позже)")}</option>
                    {people.map((p) => <option key={p.uid} value={p.uid}>{p.name}{p.nick ? ` · @${p.nick}` : ''}</option>)}
                  </select>
                  {wali && <div className="nko-chips">{RELS.map((r) => <button key={r} type="button" aria-pressed={rel === r} onClick={() => setRel(r)}>{r}</button>)}</div>}
                  {g === 'f' && !wali && <p className="nko-note">{_t("Его нет в твоих кругах? После сохранения позовёшь его по ссылке.")}</p>}
                </>
              )}
            </div>
            <div className="nko-card">
              <small className="nko-lbl">{_t("Фото")}</small>
              <div className="nko-pic-row">
                <div className={`nko-arch sm${curPic ? '' : ' none'}`}>{curPic ? <img src={curPic} alt="" className={ph === 'blur' ? 'bl' : ''} /> : '☾'}</div>
                <div>
                  <label className="nko-gh nko-file">{curPic ? _t("Другое фото") : _t("Добавить фото")}<input type="file" accept="image/*" onChange={(e) => void onFile(e.target.files?.[0])} /></label>
                  {curPic && <button type="button" className="link-btn" onClick={() => { setPic(null); setPhoto('none'); }}>{_t("Убрать фото")}</button>}
                </div>
              </div>
              {curPic && (
                <div className="nko-seg">
                  <button type="button" aria-pressed={ph === 'blur'} onClick={() => setPhoto('blur')}>{_t("Размыто")}</button>
                  <button type="button" aria-pressed={ph === 'open'} onClick={() => setPhoto('open')}>{_t("Видно")}</button>
                </div>
              )}
              <p className="nko-note">{!curPic ? _t("По желанию. Без фото анкета тоже работает.") : ph === 'blur' ? _t("Размыто: открываешь сама тому, кто нажал «Интересна». На фото водяной знак с ником смотрящего.") : _t("Видно всем, кому показывается анкета. На фото водяной знак с ником смотрящего.")}</p>
            </div>
            <div className="nko-card">
              <small className="nko-lbl">{_t("Контакт после взаимного «да»")}</small>
              <input className="nko-inp" value={ct} maxLength={120} placeholder={g === 'f' && !sw ? _t("Телефон вали или Telegram") : _t("Telegram или телефон")} onChange={(e) => setContact(e.target.value)} />
              <p className="nko-note">{_t("Его увидит только тот, кому ты ответишь «да».")}</p>
            </div>
            <div className="nko-card">
              <small className="nko-lbl">{_t("Кто видит")}</small>
              <label className="nko-tog"><span>{_tj("Показывать {0} поблизости", other)}<small>{_t("Только тем, кто заполнил анкету и принял правила. Расстояние по городу, без точного места.")}</small></span><input type="checkbox" checked={op} onChange={(e) => setOpen(e.target.checked)} /></label>
              {myCircles().map((c) => (
                <label key={c.code} className="nko-tog"><span>{kindOf(c.kind)?.ic ?? '👥'} {c.title}</span><input type="checkbox" checked={circles.includes(c.code)} onChange={() => setCircles(toggle(circles, c.code))} /></label>
              ))}
              {people.length > 0 && (
                <details className="nko-more"><summary>{_t("Доверенные люди (до 5), например имам")}</summary>
                  <div className="nko-chips">{people.filter((p) => p.uid !== wali).map((p) => <button key={p.uid} type="button" aria-pressed={shared.includes(p.uid)} disabled={!shared.includes(p.uid) && shared.length >= 5} onClick={() => setShared(toggle(shared, p.uid))}>{p.name}</button>)}</div>
                </details>
              )}
              {op && !myPlace() && <p className="nko-note">{_t("Чтобы показывать поблизости, выбери свой город в «Время намаза».")}</p>}
            </div>
          </>
        )}
        {step === 4 && (
          <label className="nko-ok18">
            <input type="checkbox" checked={ok18} onChange={(e) => setOk18(e.target.checked)} />
            <span>{_t("Мне есть 18 лет. Я согласен(на), чтобы анкету видели люди, которых я выбрал, и понимаю, что она говорит о моей вере.")} <a href="/terms#nikah" target="_blank" rel="noopener">{_t("Условия никаха")}</a> · <a href="/rules" target="_blank" rel="noopener">{_t("Правила")}</a></span>
          </label>
        )}
        {step === 4 && !mine && (
          <label className="nko-ok18">
            <input type="checkbox" checked={team} onChange={(e) => setTeam(e.target.checked)} />
            <span>{_t("По желанию: пусть сотрудник команды Никаха может прочитать анкету, в том числе из-за пределов ЕС, и помочь, если она застрянет. Имя, контакты и переписку он не видит.")}</span>
          </label>
        )}
        {err && <div className="warn">{err}</div>}
        {step < 4
          ? <button type="button" className="nko-btn" onClick={next}>{_t("Дальше")}</button>
          : <button type="button" className="nko-btn" disabled={busy} onClick={save}>{busy ? _t("Сохраняю…") : _t("Сохранить анкету")}</button>}
        <div className="nko-row">
          {step > 0 && <button type="button" className="link-btn" onClick={() => { setErr(''); setStep(step - 1); }}>{_t("← Назад")}</button>}
          <button type="button" className="link-btn" onClick={onDone}>{_t("Отмена")}</button>
          {step < 4 && mine && <button type="button" className="link-btn" onClick={save}>{_t("Сохранить сейчас")}</button>}
        </div>
      </div>
    </div>
  );
}

/** The person's own summary of what is filled (for «Моя анкета»). */
export function Fill({ d, onEdit }: { d: NkData; onEdit: () => void }) {
  const f = fullness(d);
  if (f.pct >= 100) return null;
  return (
    <button type="button" className="nko-tip" onClick={onEdit}>
      {_tj("Анкета заполнена на {0}%. Полные анкеты получают ответ чаще. Осталось: «{1}».", f.pct, STEP_T()[f.gap] ?? STEP_T()[3])}
    </button>
  );
}

// ── «Рядом с тобой» ──
const PILLS: (keyof NkData)[] = ['marital', 'have', 'prayer', 'quran', 'madhab', 'dress', 'edu', 'work', 'move', 'kids', 'wWork', 'wChild', 'wPoly', 'langs', 'origin', 'traits'];
/** The pills of a profile in words (also on the share-link page). */
export const pillsOf = (d: NkData, g: 'm' | 'f') => PILLS.filter((k) => d[k]).map((k) => ({ k, t: k === 'wPoly' ? `${polyQ(g)} ${show(k, d[k], g)}` : k === 'kids' ? _tj("дети в будущем: {0}", show(k, d[k], g)) : k === 'have' ? _tj("дети сейчас: {0}", show(k, d[k], g)) : k === 'wWork' ? _tj("работа после никаха: {0}", show(k, d[k], g)) : k === 'wChild' ? show(k, d[k], g) : k === 'prayer' ? _tj("намаз {0}", show(k, d[k], g)) : show(k, d[k], g) }));
/** «Аиша, 26» if the person wrote a name, else «Сестра, 26». */
export const whoName = (g: 'm' | 'f', d: NkData) => (d.name?.trim() ? `${d.name.trim()}, ${d.age || '?'}` : g === 'f' ? _tj("Сестра, {0}", d.age || '?') : _tj("Брат, {0}", d.age || '?'));
const who = (c: NkOpen) => whoName(c.gender, c.data);
const place = (c: NkOpen) => [c.data.city, c.km ? _tj("≈ {0} км", c.km) : ''].filter(Boolean).join(' · ');

/** A photo in a golden arch: open, blurred (tiny picture, blurred more by CSS) or none; the viewer's name as a watermark. */
export function PhotoArch({ c, big }: { c: NkOpen; big?: boolean }) {
  const mark = cloudMe()?.name || '';
  const src = c.pic || c.blur;
  return (
    <div className={`nko-arch${big ? ' big' : ''}${src ? '' : ' none'}`} onContextMenu={(e) => e.preventDefault()}>
      {src ? <img src={src} alt="" draggable={false} className={c.pic ? '' : 'bl'} /> : '☾'}
      {c.pic && mark && <i className="nko-wm" aria-hidden="true">{Array.from({ length: big ? 6 : 2 }, () => mark).join('   ')}</i>}
      {big && !c.pic && c.blur && <span className="nko-bl-t">{c.gender === 'f' ? _t("Фото откроется, если она разрешит") : _t("Фото откроется, если он разрешит")}</span>}
    </div>
  );
}

export function NearCatalog({ mine, g, onEdit }: { mine: NkMine; g: 'm' | 'f'; onEdit: () => void }) {
  const [km, setKm] = useState(() => distKm(mine.data.wDist));
  const [r, setR] = useState<NkNear | null | 'load'>('load');
  const [openC, setOpenC] = useState<NkOpen | null>(null);
  const load = () => { setR('load'); void nikahNear(km).then(setR); };
  useEffect(load, [km]); // eslint-disable-line react-hooks/exhaustive-deps
  if (openC) return <OpenProfile c={openC} me={mine} g={g} onBack={() => { setOpenC(null); load(); }} />;
  const them = g === 'm' ? _t("Сёстры") : _t("Братья");
  const head = <Arch t={_t("Рядом с тобой")} s={_tj("{0} · {1}", them, km ? _tj("до {0} км", km) : _t("весь мир"))} />;
  if (r === 'load') return <div className="nko">{head}<p className="nko-note nko-in">{_t("Загружаю…")}</p></div>;
  if (!r || r.state === 'auth') return <div className="nko">{head}<div className="nko-in"><div className="warn">{_t("Не получилось загрузить. Проверь интернет.")}</div><button type="button" className="nko-gh" onClick={load}>{_t("Ещё раз")}</button></div></div>;
  if (r.state === 'profile') return <div className="nko">{head}<div className="nko-in"><div className="nko-card"><b>{_t("Сначала заполни свою анкету")}</b><p className="nko-note">{_t("Нужны хотя бы возраст, город и намаз. Анкеты других видят только те, кто заполнил свою.")}</p><button type="button" className="nko-btn" onClick={onEdit}>{_t("Заполнить анкету")}</button></div></div></div>;
  if (r.state === 'place') return <div className="nko">{head}<div className="nko-in"><div className="nko-card"><b>{_t("Нужен твой город")}</b><p className="nko-note">{_t("Выбери город в «Время намаза», потом открой анкету и нажми «Сохранить». Мы показываем только примерное расстояние.")}</p><a className="nko-btn" href="/prayer">{_t("Выбрать город")}</a></div></div></div>;
  if (r.state === 'consent') return <div className="nko">{head}<div className="nko-in"><Consent g={g} onOk={load} /></div></div>;
  if (r.state !== 'ok') return null;
  const list = r.list.map((c) => ({ c, m: match(mine.data, c.data, c.km, g) })).sort((a, b) => (b.m.of ? b.m.n / b.m.of : 0) - (a.m.of ? a.m.n / a.m.of : 0) || a.c.km - b.c.km);
  return (
    <div className="nko">
      {head}
      <div className="nko-in">
        <div className="nko-chips nko-rad">
          {[[30, _t("мой город")], [100, _t("до 100 км")], [800, _t("моя страна")], [0, _t("весь мир")]].map(([v, t]) => <button key={v} type="button" aria-pressed={km === v} onClick={() => setKm(v as number)}>{t}</button>)}
        </div>
        <p className="nko-note">{_tj("Сегодня осталось {0} из 10 новых", r.left)}</p>
        {list.map(({ c, m }) => (
          <button key={c.uid} type="button" className="nko-pc" onClick={() => { setOpenC(c); track('nikah', 'open_profile'); }}>
            <PhotoArch c={c} />
            <span className="t"><b>{who(c)}</b><small>{place(c)}</small><small>{[show('prayer', c.data.prayer, c.gender) && _tj("намаз {0}", show('prayer', c.data.prayer, c.gender)), show('madhab', c.data.madhab, c.gender), c.data.work].filter(Boolean).join(' · ')}</small>
              {c.like && <em className="nko-badge">{c.like === 'yes' ? _t("взаимно") : _t("ты отметил")}</em>}</span>
            {m.of > 0 && <span className="nko-match">{_tj("{0} из {1}", m.n, m.of)}<br />{_t("совпало")}</span>}
          </button>
        ))}
        {!list.length && <div className="nko-card"><b>{_t("Пока никого рядом")}</b><p className="nko-note">{_t("Попробуй расстояние больше. Новые анкеты появляются каждый день, а завтра откроются ещё 10.")}</p></div>}
        <div className="nko-shield">{_t("Имя и контакт только после взаимного «да». «Скрыть» и «Пожаловаться» на каждой анкете.")}</div>
      </div>
    </div>
  );
}

/** Rules + consent (GDPR: religious data is shown to others only with this yes). */
export function Consent({ g, onOk }: { g: 'm' | 'f'; onOk: () => void }) {
  const [on, setOn] = useState(false);
  const [busy, setBusy] = useState(false);
  return (
    <div className="nko-card nko-rules">
      <b>{_t("Перед тем как смотреть анкеты")}</b>
      {[
        _t("Имя по желанию, без фамилий: «Аиша, 31» или просто «Сестра, 31»"),
        _t("Только примерное расстояние по городу"),
        _t("10 новых анкет в день, не больше"),
        _t("Никто никому не пишет. «Интересна» → ответ «да» → контакты"),
        g === 'm' ? _t("Если у сестры есть вали, твой интерес увидит и он") : _t("Брат увидит твою анкету, только если ты включила «показывать поблизости»"),
        _t("Первая встреча при махраме или в людном месте, без уединения"),
        _t("Жалоба на анкету уходит владельцу сервиса, анкету могут скрыть"),
      ].map((x) => <span key={x}>✓ {x}</span>)}
      <label className="nko-tog"><span>{_t("Я согласен(на) с правилами и с тем, что мою анкету (возраст, город, вера) увидят другие участники с заполненной анкетой")}</span><input type="checkbox" checked={on} onChange={(e) => setOn(e.target.checked)} /></label>
      <button type="button" className="nko-btn" disabled={!on || busy} onClick={async () => { setBusy(true); await nikahConsent(); track('nikah', 'consent'); onOk(); }}>{_t("Смотреть анкеты рядом")}</button>
      <p className="nko-note">{_t("«Женятся на женщине из-за четырёх: богатства, происхождения, красоты и религии. Выбери религиозную» (аль-Бухари, 5090; Муслим, 1466)")}</p>
    </div>
  );
}

/** Trust badges of the mini-app (13.12): «фото ✓» (a selfie matched the photo), «ручается круг», «вали на связи». */
export function Badges({ c, small }: { c: NkOpen & { selfie?: boolean; vouch?: number; wali_on?: boolean }; small?: boolean }) {
  const b: [string, string][] = [];
  if (c.selfie) b.push(['ok', _t("фото ✓")]);
  if (c.vouch) b.push(['vouch', small ? _t("ручаются") : _tj("ручается круг · {0}", c.vouch)]);
  if (c.wali_on) b.push(['wali', _t("вали на связи")]);
  if (!b.length) return null;
  return <span className="nko-bdg">{b.map(([k, t]) => <em key={k} className={k}>{t}</em>)}</span>;
}

export function OpenProfile({ c, me, g, onBack, onRoom, app }: { c: NkOpen & { selfie?: boolean; vouch?: number; wali_on?: boolean; room?: string | null }; me: NkMine; g: 'm' | 'f'; onBack: () => void;
  /** In the mini-app: open the room with this person; «Интересна» explains the room, not a phone number. */
  onRoom?: (id: string) => void; app?: boolean }) {
  const [like, setLike] = useState(c.like);
  const [msg, setMsg] = useState('');
  const [rep, setRep] = useState(false);
  const [why, setWhy] = useState('');
  const m = match(me.data, c.data, c.km, g);
  const hit = (k: keyof NkData) => (k === 'kids' && m.hits.includes('kids')) || (k === 'prayer' && m.hits.includes('prayer')) || (k === 'madhab' && m.hits.includes('madhab')) || (k === 'wWork' && m.hits.includes('work')) || (k === 'wPoly' && m.hits.includes('poly')) || (k === 'move' && m.hits.includes('move'));
  const pills = pillsOf(c.data, c.gender);
  const doLike = async () => {
    const r = await nikahLike(c.uid);
    if (r === 'ok') { setLike('new'); track('nikah', 'like'); setMsg(app ? (c.wali ? _t("Отправлено ей и её вали. Если «да», здесь откроется комната знакомства.") : _t("Отправлено. Если «да», здесь откроется комната знакомства.")) : c.wali ? _t("Отправлено ей и её вали. Ответ увидишь в «Мой никах».") : _t("Отправлено. Ответ увидишь в «Мой никах».")); }
    else setMsg(r === 'check' ? _t("«Интересна» откроется, когда твою анкету одобрят. Обычно это до 10 минут.") : r === 'limit' ? _t("На сегодня хватит: лимит «Интересна» на день исчерпан.") : r === 'rooms' ? _t("Сначала закрой открытое знакомство.") : _t("Анкета больше не доступна."));
  };
  return (
    <div className="nko">
      <Arch t={who(c)} s={[place(c), m.of ? _tj("{0} из {1} совпало", m.n, m.of) : ''].filter(Boolean).join(' · ')} />
      <div className="nko-in">
        <button type="button" className="link-btn" onClick={onBack}>{_t("← Все анкеты")}</button>
        {c.photo !== 'none' && <PhotoArch c={c} big />}
        <Badges c={c} />
        <div className="nko-card">
          <div>{pills.map((p) => <span key={p.k} className={`nko-pill${hit(p.k) ? ' g' : ''}`}>{p.t}</span>)}</div>
          {c.data.height && <p className="nko-note">{_tj("Рост {0} см", c.data.height)}{c.data.country ? ` · ${where(c.data)}` : ''}</p>}
          {c.about && <q className="nko-about">{c.about}</q>}
          {c.wali && <p className="nko-note">{_t("С ней вали: твой интерес и её ответ проходят и через него.")}</p>}
        </div>
        {c.contact && <div className="nko-shield"><b>{_t("Взаимное «да»")}</b><br />{_tj("Контакт: {0}", c.contact)}</div>}
        {app && !like && <div className="nko-shield">{c.gender === 'f'
          ? (c.wali ? _t("После «Интересна» она и её вали увидят твою анкету. Если «да», здесь откроется комната знакомства. Телефоны никто не увидит, пока вы оба не нажмёте «Обменяться контактами».") : _t("После «Интересна» она увидит твою анкету. Если «да», здесь откроется комната знакомства. Телефоны никто не увидит, пока вы оба не нажмёте «Обменяться контактами»."))
          : _t("После «Интересен» он увидит твою анкету. Если «да», здесь откроется комната знакомства. Телефоны никто не увидит, пока вы оба не нажмёте «Обменяться контактами».")}</div>}
        {msg && <p className="nko-note nko-ok">{msg}</p>}
        {app && c.room && onRoom ? <button type="button" className="nko-btn" onClick={() => onRoom(c.room!)}>{_t("Открыть знакомство")}</button>
          : !like ? <button type="button" className="nko-btn" onClick={doLike}>{c.gender === 'f' ? _t("Интересна") : _t("Интересен")}</button>
          : <p className="nko-note">{like === 'yes' ? (app ? _t("✓ Взаимно. Комната знакомства во вкладке «Знакомства».") : _t("✓ Взаимно. Дальше по сунне: истихара и встреча семей.")) : _t("✓ Ты отметил интерес, ждём ответа.")}</p>}
        {!rep ? (
          <div className="nko-two">
            <button type="button" className="nko-gh" onClick={async () => { await nikahHide(c.uid); onBack(); }}>{_t("Скрыть")}</button>
            <button type="button" className="nko-gh red" onClick={() => setRep(true)}>{_t("Пожаловаться")}</button>
          </div>
        ) : (
          <div className="nko-card">
            <b>{_t("Что не так?")}</b>
            <div className="nko-chips">{[_t("фото не человека или чужое"), _t("контакты или реклама в тексте"), _t("неуважительно"), _t("похоже на обман")].map((x) => <button key={x} type="button" aria-pressed={why === x} onClick={() => setWhy(x)}>{x}</button>)}</div>
            <button type="button" className="nko-btn" disabled={!why} onClick={async () => { await nikahReport(c.uid, why); track('nikah', 'report'); onBack(); }}>{_t("Отправить и скрыть")}</button>
            <button type="button" className="link-btn" onClick={() => setRep(false)}>{_t("Отмена")}</button>
          </div>
        )}
      </div>
    </div>
  );
}

/** «Мой никах»: interest to me (or to the sister I am a wali for) and what I sent. */
export function LikesBox() {
  const [x, setX] = useState<{ in: NkLikeIn[]; out: NkLikeOut[] } | null>(null);
  const [view, setView] = useState<NkOpen | null>(null);
  const load = () => { void nikahLikes().then(setX); };
  useEffect(load, []);
  if (!x || (!x.in.length && !x.out.length)) return null;
  const act = async (id: string, a: 'yes' | 'no' | 'photo') => {
    if (a === 'no' && !confirm(_t("Ответить «с уважением, нет»? Он не узнает об отказе, анкета просто уйдёт из списка."))) return;
    await nikahLikeAnswer(id, a); track('nikah', `answer_${a}`); load();
  };
  return (
    <div className="nko nko-likes">
      {x.in.length > 0 && <small className="nko-lbl">{_t("Тобой заинтересовались")}</small>}
      {x.in.map((l) => (
        <div key={l.id} className="nko-card">
          <button type="button" className="nko-pc flat" onClick={() => setView(view?.uid === l.card.uid ? null : l.card)}>
            <PhotoArch c={l.card} />
            <span className="t"><b>{who(l.card)}</b><small>{place(l.card)}</small>{l.for && <small>{_tj("Для: {0} (ты вали)", l.for)}</small>}</span>
          </button>
          {view?.uid === l.card.uid && <div>{PILLS.filter((k) => l.card.data[k]).map((k) => <span key={k} className="nko-pill">{show(k, l.card.data[k], l.card.gender)}</span>)}{l.card.about && <q className="nko-about">{l.card.about}</q>}</div>}
          {l.status === 'yes' ? (
            <div className="nko-shield">{_t("Ты ответил(а) «да».")} {l.card.contact ? _tj("Его контакт: {0}", l.card.contact) : _t("Он увидит твой контакт.")}</div>
          ) : (
            <div className="nko-two">
              <button type="button" className="nko-btn" onClick={() => act(l.id, 'yes')}>{_t("Да, открыть контакт")}</button>
              <button type="button" className="nko-gh" onClick={() => act(l.id, 'no')}>{_t("С уважением, нет")}</button>
            </div>
          )}
          {l.status !== 'yes' && !l.photo_ok && <button type="button" className="link-btn" onClick={() => act(l.id, 'photo')}>{_t("Пока только открыть ему моё фото")}</button>}
        </div>
      ))}
      {x.out.length > 0 && <small className="nko-lbl">{_t("Мой интерес")}</small>}
      {x.out.map((l) => (
        <div key={l.id} className={`nko-card${l.status === 'yes' ? ' nko-yes' : ''}`}>
          {l.status === 'yes' ? (
            <>
              <div className="nko-moon">🌙</div>
              <b className="nko-serif">{l.card.gender === 'f' ? _tj("{0} ответила «да»", who(l.card)) : _tj("{0} ответил «да»", who(l.card))}</b>
              <p className="nko-note">{_t("Контакт открыт. Дальше по сунне: истихара и встреча при махраме.")}</p>
              {l.card.contact && <div className="nko-shield">{_tj("Контакт: {0}", l.card.contact)}</div>}
              <a className="nko-gh" href="/nikah/tools">{_t("Истихара и вопросы для встречи")}</a>
            </>
          ) : (
            <div className="nko-pc flat"><PhotoArch c={l.card} /><span className="t"><b>{who(l.card)}</b><small>{place(l.card)}</small><small>{_t("ждём ответа")}</small></span></div>
          )}
        </div>
      ))}
      <div className="nko-tip">{_t("Правило сервиса: первая встреча при махраме или в людном месте, без уединения.")}</div>
    </div>
  );
}
