import { useEffect, useState } from 'react';
import { openSignIn } from '../emailAsk';
import { Ic, IcT } from './LIcon';
import { BizPick } from './BizCircle';
import { BIZ_DEFAULT, rememberBizPick } from '../biz';
import { ProGate } from './Plan';
import { limitOf } from '../plan';
import { callGuard, getProfile, reopen, saveProfile, nicksReady, signupName, cloudMe, createCircle, rootOf, circleTitle, SUFFIX_MAX, inviteLink, joinCircle, leaveCircle, pendingInvite, pendingInviteMeta, setName, myCircles, kindOf, CIRCLE_KINDS, KIND_INFO, type CircleKind } from '../cloud';
import { _t, _tj, LANG, ownState } from '../i18n';
import { authMe, signInUrl } from '../auth';
import { ShareRow } from './ShareRow';
import { Ava, cachedProfile, InviteInbox } from './Nick';
import { circleSize } from '../circleInvite';
import { setNewPic, useFacePic, usePicsReady, type Pic } from '../circlePic';
import { CircleFace, PicBlock } from './CirclePic';
import { dayKey, plural } from '../dates';
import { useNickMissing } from '../nickPick';
import type { AppState } from '../types';
import { openSet, useOpenReady } from '../openCircles';
import { openTopicSet, SUBJECTS, teachCircleAsked, teachCircleDone, teacherMe, topicOfSubject, type Subject } from '../sisCircles';
import { FindCircle, CommonCircle } from './OpenCircles';
import { pendingTogether, takePendingTogether } from '../together';
import { refJoinedCircle } from '../refLink';
import { TgInvite } from './Together';
import { videoReady, videoSet } from '../room';

function InboxIfReady() {
  const [ok, setOk] = useState(false);
  useEffect(() => { nicksReady().then(setOk); }, []);
  return ok ? <InviteInbox /> : null;
}

/** Create a circle (title + kind) or join one by invite. First visit, or «+ Новый круг». */
/** What people usually add after the root, as a hint. */
const OWN_HINT: Partial<Record<CircleKind, string>> = {
  umrah: _t("с братьями"), family: _t("Каримовы"), brothers: _t("с работы"), sisters: _t("из мечети"), biz: _t("мойка, кафе, партнёры"), startup: _t("халяль-доставка"),
  friends: _t("со школы"), masjid: _t("по субботам"), study: _t("арабский A1"), work: _t("офис"), other: _t("Например: Бег по утрам"),
};

export function CloudSetup({ onCancel }: { onCancel?: () => void } = {}) {
  const me = cloudMe();
  const meta = pendingInviteMeta();
  const mineCodes = myCircles().map((c) => c.code);
  const inv = pendingInvite();
  const [app] = useState<AppState | null>(() => { try { const s = JSON.parse(localStorage.getItem('qadam.v1') || 'null') as AppState | null; return s && ownState(s); } catch { return null; } });
  const sex = app?.settings?.me === 'm' || app?.settings?.me === 'f' ? app.settings.me : '';
  const [name, setN] = useState(me?.name || app?.settings?.name || signupName());
  const [naming, setNaming] = useState(name.trim().length < 2); // the name is known: one line with «Изменить»
  const [code, setCode] = useState(inv && !mineCodes.includes(inv) ? inv : '');
  const [title, setTitle] = useState('');
  const [month, setMonth] = useState('');
  // A checked teacher came from «Создать круг для учениц»: the kind «Учёба», open to sisters with her theme at once.
  const [teach] = useState(teachCircleAsked);
  const [subs, setSubs] = useState<Subject[]>([]);
  const [sub, setSub] = useState<Subject | ''>('');
  const [show, setShow] = useState(true); // «Показать в «Найти круг»»
  useEffect(() => { if (teach) void teacherMe().then((r) => { const l = SUBJECTS.filter((x) => r?.subjects.includes(x.k)).map((x) => x.k); setSubs(l); setSub(l[0] ?? ''); }); }, [teach]);
  const [kind, setKind] = useState<CircleKind>(teach ? 'study' : sex === 'f' ? 'sisters' : 'brothers');
  const [pick, setPick] = useState<number[]>(BIZ_DEFAULT);
  const picsOn = usePicsReady();
  const [pic, setPic] = useState<Pic>('');
  const [canVid, setCanVid] = useState(false);
  const [vid, setVid] = useState(false); // «Дополнительно» → «Камера и показ экрана»
  useEffect(() => { void videoReady().then(setCanVid); }, []);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const ok = name.trim().length >= 2;
  const full = mineCodes.length >= limitOf('circles');
  const k = kindOf(kind)!;
  // the four most common kinds on top, the rest one tap away
  const top: CircleKind[] = ['family', sex === 'f' ? 'sisters' : 'brothers', 'friends', 'study'];
  const kinds = CIRCLE_KINDS.filter((x) => !x.old);
  const rest = kinds.filter((x) => !top.includes(x.id) && !(sex && (x.id === 'brothers' || x.id === 'sisters')));
  const [more, setMore] = useState(false);
  const [typing, setTyping] = useState(false); // «У меня есть код приглашения»
  const invited = Boolean(code && code === inv);
  // Joined by a link without a nick: it is offered inside the circle, a moment later (Circle.tsx).
  const noNick = useNickMissing() && invited;
  const [size, setSize] = useState(0);
  useEffect(() => { if (invited) void circleSize(code).then(setSize); }, [invited, code]);
  const face = useFacePic(invited ? code : '');
  const inviteTg = invited ? pendingTogether() : null;
  const umrahCall = (() => { try { return Boolean(sessionStorage.getItem('lm.umrahGo')); } catch { return false; } })();
  const run = async (fn: () => Promise<boolean | string>, joining = true) => {
    if (!ok) { setNaming(true); setErr(_t("Напиши имя, хотя бы две буквы.")); return; }
    setBusy(true); setErr('');
    try {
      const r = await fn();
      if (r && (joining ? invited && meta.kind === 'biz' : kind === 'biz') && pick.length) rememberBizPick(pick);
      if (r && !joining) { try { if (kind !== 'umrah') sessionStorage.setItem('lm.made', String(r)); } catch { /* */ } }
      if (r && invited && noNick) { try { sessionStorage.setItem('lm.nickAfter', '1'); } catch { /* */ } }
      if (r && invited) { takePendingTogether(code, dayKey(new Date())); refJoinedCircle(); }
      if (r) { try { sessionStorage.setItem('lm.tab', 'circle'); sessionStorage.setItem('lm.autojoin', '1'); } catch { /* */ } if (callGuard.live()) reopen(); else location.reload(); return; }
      setErr(_t("Круг с таким кодом не найден. Проверь ссылку."));
    } catch {
      setErr(_t("Нет связи с сервером. Проверь интернет и попробуй ещё раз."));
    }
    setBusy(false);
  };

  const join = () => { void run(() => joinCircle(name, code, meta.title, meta.kind)); };

  // A newcomer with no circle sees the common circle and open circles first (supabase/open-circles.sql).
  const openOn = useOpenReady() && !onCancel && !invited;
  const [mode, setMode] = useState<'find' | 'new'>('find');
  const [common, setCommon] = useState(false);
  const today = dayKey(new Date());
  useEffect(() => { if (!common) return; history.pushState({ lmCommon: 1 }, ''); window.scrollTo(0, 0); const f = (e: Event) => { e.stopImmediatePropagation(); setCommon(false); }; window.addEventListener('popstate', f, true); return () => window.removeEventListener('popstate', f, true); }, [common]);
  if (openOn && common) return <CommonCircle today={today} onBack={() => history.back()} onFind={() => { history.back(); setMode('find'); }} />;
  if (openOn && mode === 'find') {
    return (
      <div className="page wa-list oc-first">
        <div className="wa-lt"><h1>{_t("Круги")}</h1></div>
        <div className="oc-seg" role="tablist">
          <button type="button" role="tab" aria-selected={false} onClick={() => setMode('new')}>{_t("Создать свой")}</button>
          <button type="button" role="tab" aria-selected>{_t("Найти круг")}</button>
        </div>
        <InboxIfReady />
        <FindCircle today={today} sex={sex} onCommon={() => setCommon(true)} />
      </div>
    );
  }

  const errBox = err && <div className="warn" role="alert">{err}</div>;

  // ---------- by a link: who calls, where, and one button ----------
  if (invited) {
    const by = meta.by && !inviteTg ? meta.by : '';
    const kd = kindOf(meta.kind);
    return (
      <div className="page cinv cinv-link">
        {onCancel && <button type="button" className="link-btn pro-back" onClick={onCancel}><IcT t={mineCodes.length ? _t("← Мои круги") : _t("← Круг")} /></button>}
        <div className="cinv-by">
          {by ? <Ava name={by} size={84} /> : <CircleFace pic={face} kind={kd?.id} cls="cinv-ok" />}
          <h1>{by ? _t("{0} зовёт тебя", by) : umrahCall ? _t("Тебя зовут на умру") : _t("Тебя зовут в круг")}</h1>
          {by && <p>{umrahCall ? _t("на умру") : _t("в круг")}</p>}
        </div>
        {inviteTg && <TgInvite t={inviteTg} />}
        <div className="cl-inv">
          <CircleFace pic={face} kind={kd?.id} cls="cl-face" />
          <span><b>{meta.title || _t("Круг друзей")}</b><small>{[kd?.ru, size ? `${size} ${plural(size, _t("человек"), _t("человека"), _t("человек"))}` : ''].filter(Boolean).join(' · ') || _t("Круг")}</small></span>
        </div>
        {umrahCall && <p className="page-sub">{_tj("Поездка собирается в круге «{0}». Вступи в круг, и сразу откроется поездка: даты, задачи и общий чат.", meta.title || _t("Круг друзей"))}</p>}
        <div className="join cl-setup">
          {full ? <ProGate k="circles" have={mineCodes.length} /> : <>
            <label className="cl-f">
              <span>{_t("Как тебя зовут")}</span>
              <input value={name} maxLength={40} autoComplete="given-name" placeholder={_t("Имя")} onChange={(e) => setN(e.target.value)} />
            </label>
            {meta.kind === 'biz' && <BizPick pick={pick} setPick={setPick} />}
            <p className="cinv-priv"><Ic e="lock" cls="lead" />{_t("В круге видно только итог дня: сколько намазов и привычек отмечено.")}</p>
          </>}
        </div>
        <div className="cinv-foot">
          {errBox}
          {!full && <button type="button" className="pri-btn big-btn" disabled={busy} onClick={join}>{busy ? _t("Вступаю…") : _t("Вступить в круг")}</button>}
          {!authMe() && <a className="link-btn" href={signInUrl} onClick={openSignIn}>{_t("Уже есть аккаунт? Войти")}</a>}
          <button type="button" className="link-btn cinv-dim" onClick={() => { setCode(''); try { sessionStorage.removeItem('lm.invite'); } catch { /* */ } }}>{_t("Нет, создать свой")}</button>
        </div>
      </div>
    );
  }

  // ---------- a new circle on one screen ----------
  const kindBtn = (id: CircleKind) => {
    const x = kindOf(id)!;
    return (
      <button key={id} type="button" aria-pressed={kind === id} className={id === 'biz' ? 'biz' : id === 'startup' ? 'su' : undefined} onClick={() => setKind(id)}>
        <i><Ic e={x.ic} /></i><b>{x.ru}</b><small>{KIND_INFO[id].sub}</small>
      </button>
    );
  };
  return (
    <div className="page cinv">
      {onCancel && <button type="button" className="link-btn pro-back" onClick={onCancel}><IcT t={mineCodes.length ? _t("← Мои круги") : _t("← Круг")} /></button>}
      {openOn && <button type="button" className="link-btn pro-back" onClick={() => setMode('find')}><IcT t={_t("← Найти готовый круг")} /></button>}
      <h1 className="page-h">{teach ? _t("Круг для учениц") : _t("Новый круг")}</h1>
      {!onCancel && <InboxIfReady />}
      {full ? <ProGate k="circles" have={mineCodes.length} /> : (
        <div className="join cl-setup">
          {teach && subs.length > 0 && <>
            <div className="cinv-lbl cl-teach">{_t("Чему учишь в этом круге?")}</div>
            <div className="sc-chips">{SUBJECTS.filter((x) => subs.includes(x.k)).map((x) => <button key={x.k} type="button" aria-pressed={sub === x.k} onClick={() => setSub(x.k)}>{x.l()}</button>)}</div>
          </>}
          {!teach && <div className="cinv-lbl">{_t("Для кого круг?")}</div>}
          {!teach && <div className="cl-kinds">{top.map(kindBtn)}{more && rest.map((x) => kindBtn(x.id))}</div>}
          {!teach && !more && <button type="button" className="link-btn cinv-more" aria-expanded={false} onClick={() => setMore(true)}>{_t("Ещё: умра, бизнес, стартап, мечеть, своё ›")}</button>}
          <label className="cl-f">
            <span>{_t("Как назвать")}</span>
            <span className={`cl-name${rootOf(kind) ? ' has-root' : ''}`}>
              {rootOf(kind) && <em className="cl-root">{rootOf(kind)} ·</em>}
              <input value={title} maxLength={SUFFIX_MAX(kind)} placeholder={OWN_HINT[kind] ?? k.ru} onChange={(e) => setTitle(e.target.value)} />
            </span>
          </label>
          {picsOn && <PicBlock kind={kind} title={circleTitle(kind, title)} own={title} pic={pic} setPic={setPic} name={name} />}
          {kind === 'biz' && <BizPick pick={pick} setPick={setPick} />}
          {kind === 'umrah' && (
            <label className="cl-f">
              <span>{_t("Когда примерно")}</span>
              <input value={month} maxLength={40} placeholder={_t("Например: март 2027")} onChange={(e) => setMonth(e.target.value)} />
            </label>
          )}
          {teach && (
            <div className="dm-grp vroom-ask"><label className="dm-tg"><span>{_t("Показать в «Найти круг»")}<small>{_t("сёстры увидят круг со значком, каждую принимаешь ты сама")}</small></span>
              <input type="checkbox" role="switch" checked={show} onChange={(e) => setShow(e.target.checked)} /></label></div>
          )}
          {naming ? (
            <label className="cl-f">
              <span>{_t("Как тебя будут видеть в кругу")}</span>
              <input value={name} maxLength={40} placeholder={_t("Имя")} onChange={(e) => setN(e.target.value)} />
            </label>
          ) : (
            <div className="cinv-me">
              <Ava pick={cachedProfile()?.avatar} color={cachedProfile()?.color} photo={cachedProfile()?.photo} name={name} size={34} />
              <span>{_t("В круге тебя увидят как")} <b>{name}</b></span>
              <button type="button" className="link-btn" onClick={() => setNaming(true)}>{_t("Изменить")}</button>
            </div>
          )}
          {canVid && (
            <details className="cinv-extra vroom-own">
              <summary><b>{_t("Дополнительно")}</b></summary>
              <div className="dm-grp vroom-ask"><label className="dm-tg"><span>{_t("Камера и показ экрана")}<small>{_t("созвоны как в Zoom, можно включить и потом")}</small></span>
                <input type="checkbox" role="switch" checked={vid} onChange={(e) => setVid(e.target.checked)} /></label></div>
            </details>
          )}
          <p className="cinv-priv"><Ic e="lock" cls="lead" />{kind === 'biz' ? _t("Суммы денег в круге не видны никогда.") : _t("Видно только итог дня: сколько намазов и привычек. Названия и заметки остаются у тебя.")}</p>
        </div>
      )}
      <div className="cinv-foot">
        {errBox}
        {!full && <button type="button" className="pri-btn big-btn" disabled={busy} onClick={() => run(async () => {
          const c = await createCircle(name, circleTitle(kind, title), kind);
          if (c && picsOn && pic) await setNewPic(c, pic);
          if (c && vid) await videoSet(c, true, 'all');
          if (c && teach) {
            teachCircleDone();
            if (show) {
              if (sex === 'f' && !(await getProfile().catch(() => null))?.gender) await saveProfile({ gender: 'f' }, name).catch(() => '');
              const r = await openSet(c, { about: '', rules: [], who: 'sisters', join: 'ask', lang: LANG, city: '', max: 30, helpers: [] });
              if (r === 'ok') {
                const t = sub ? topicOfSubject(sub) : '';
                if (t) await openTopicSet(c, t);
                try { sessionStorage.setItem('lm.madeOpen', c); } catch { /* */ }
              } else alert(_t("Круг создан, но в «Найти круг» пока не показан. Включи «Открытый круг» в «Данных круга»."));
            }
          }
          // An umrah circle: after the reload the trip is made and the umrah screen opens on «Позвать».
          if (c && kind === 'umrah') { try { sessionStorage.setItem('lm.umNew', JSON.stringify({ title: circleTitle(kind, title), month: month.trim() })); sessionStorage.setItem('lm.umrahGo', '1'); } catch { /* */ } }
          return c;
        }, false)}>{busy ? _t("Создаю…") : kind === 'umrah' ? _t("Собрать поездку") : _t("Создать круг")}</button>}
        {full ? null : typing ? (
          <div className="cl-row">
            <input autoFocus aria-label={_t("Код круга")} placeholder={_t("например k7m2p9xq")} value={code} onChange={(e) => setCode(e.target.value.replace(/.*\/circle\/([a-z0-9]+).*/i, '$1').replace(/.*[?&]c=/, '').replace(/&.*/, '').trim())} />
            <button type="button" className="pri-btn" disabled={busy || code.length < 6} onClick={() => run(() => joinCircle(name, code))}>{_t("Вступить")}</button>
          </div>
        ) : <button type="button" className="link-btn" onClick={() => setTyping(true)}>{_t("У меня есть код приглашения")}</button>}
      </div>
    </div>
  );
}

/** The invite message and link for a circle. */
export function inviteText(code: string) {
  const by = cloudMe()?.name?.trim().slice(0, 30);
  const url = inviteLink(code, by ? { by } : {});
  const c = myCircles().find((x) => x.code === code);
  return { url, text: _t("Присоединяйся к {0} в Living Muslim: {1}", c?.title ? _t("кругу «{0}»", c.title) : _t("моему кругу"), url) };
}

/** Opens the share sheet with the invite link (or copies it). */
export async function shareInvite(code: string) {
  const { url: link, text } = inviteText(code);
  try {
    if (navigator.share) { await navigator.share({ title: 'Living Muslim', text, url: link }); return true; }
    await navigator.clipboard.writeText(text); alert(_t("Ссылка скопирована. Отправь её в мессенджер."));
  } catch { /* cancelled */ }
  return false;
}

/** Invite link + name change + leaving the circle, shown under the members list. */
export function CloudInvite({ isOwner, leave = true }: { isOwner: boolean; leave?: boolean }) {
  const me = cloudMe();
  const [editing, setEditing] = useState(false);
  const [name, setN] = useState(me?.name ?? '');
  if (!me?.circle) return null;

  return (
    <div className="invite">
      <b>{isOwner ? _t("Пригласи близких") : _t("Пригласить ещё кого-то")}</b>
      <p>{_t("Отправь эту ссылку. Человек откроет её, напишет имя и нажмёт «Вступить».")}</p>
      <ShareRow {...inviteText(me.circle)} />
      <p>
        {_t("Тебя видят как ")}<b>{me.name || _t("Участник")}</b>.{' '}
        {!editing && <button type="button" className="link-btn" onClick={() => setEditing(true)}>{_t("Изменить имя")}</button>}
      </p>
      {editing && (
        <div className="cl-row">
          <input value={name} maxLength={40} onChange={(e) => setN(e.target.value)} aria-label={_t("Имя")} />
          <button type="button" className="pri-btn" disabled={name.trim().length < 2} onClick={async () => { try { await setName(name.trim()); location.reload(); } catch { /* keep editing */ } }}>{_t("Сохранить")}</button>
        </div>
      )}
      {leave && <button type="button" className="link-btn" onClick={async () => { if (confirm(_t("Покинуть этот круг? Твой итог исчезнет у друзей."))) { await leaveCircle(); location.reload(); } }}>{_t("Покинуть круг")}</button>}
    </div>
  );
}
