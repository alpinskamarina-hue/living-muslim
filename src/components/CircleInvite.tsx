// Creating a circle ends with «Круг создан», calling people is one tap per person, and the circle shows who is awaited
// (27.12.2026, mockup /mnt/project-files/circle-invite/mockup.png). Server part: supabase/circle-invite.sql.
import { useEffect, useState } from 'react';
import { circleMates, kindOf, realCircles, sendInvite, type CircleRef, type Found } from '../cloud';
import { cancelInvite, remindInvite, useCirclePeople, whenText, type CirclePeople, type Waiting } from '../circleInvite';

import { _t } from '../i18n';
import { inviteText } from './CloudCircle';
import { Ic } from './LIcon';
import { Ava, cachedProfile, refreshProfile, SEND_ERR, useNickSearch } from './Nick';
import { ShareRow } from './ShareRow';
import { CircleFace } from './CirclePic';
import { useCirclePic } from '../circlePic';

/** Right after «Создать круг»: it exists, and the next step is to call people. */
export function CircleMade({ circle, nicks, onFind, onOpen }: { circle: CircleRef; nicks: boolean; onFind: () => void; onOpen: () => void }) {
  const pic = useCirclePic(circle.code);
  const opened = (() => { try { return sessionStorage.getItem('lm.madeOpen') === circle.code; } catch { return false; } })();
  return (
    <div className="page cinv cinv-made">
      <div className="cinv-ok" aria-hidden="true">{pic ? <CircleFace pic={pic} cls="cinv-pic" /> : <Ic e={kindOf(circle.kind)?.ic ?? '👥'} />}<i><Ic e="check" /></i></div>
      <h1 role="status">{_t("Круг создан")}</h1>
      <b className="cinv-name">{circle.title}</b>
      <p>{opened ? _t("Круг открыт: его видно в «Найти круг» со значком «проверенная учительница». Просьбы войти придут тебе.") : _t("Пока в нём только ты. Осталось позвать людей.")}</p>
      {pic && <small className="cinv-note">{_t("Приглашённый увидит эту же картинку, когда откроет ссылку.")}</small>}
      <div className="cinv-lbl">{_t("Отправить ссылку")}</div>
      <ShareRow {...inviteText(circle.code)} />
      {nicks && (
        <button type="button" className="cinv-find" onClick={onFind}>
          <i><Ic e="search" /></i><span><b>{_t("Найти по нику")}</b><small>{_t("если человек уже в Living Muslim")}</small></span><em aria-hidden="true">›</em>
        </button>
      )}
      <button type="button" className="link-btn cinv-later" onClick={onOpen}>{_t("Позже, открыть круг")}</button>
    </div>
  );
}

/** «Позвать в круг»: a tap on «Позвать» sends the invitation, the row says «Отправлено», the screen stays for the next person. */
export function InvitePeople({ code, onBack }: { code: string; onBack: () => void }) {
  const cur = realCircles().find((c) => c.code === code);
  const title = (c: string) => realCircles().find((x) => x.code === c)?.title || _t("Круг");
  const s = useNickSearch();
  const { data, reload } = useCirclePeople(code);
  const [mates, setMates] = useState<Found[]>([]);
  const [sent, setSent] = useState<Record<string, string>>({}); // uid → '…' while sending, then the answer
  const [mine, setMine] = useState(cachedProfile());
  useEffect(() => { refreshProfile().then((ch) => ch && setMine(cachedProfile())); }, []);
  useEffect(() => { circleMates(code).then(setMates); }, [code]);

  const waiting = new Set(data?.wait.map((w) => w.uid));
  const called = Object.values(sent).filter((r) => r === 'ok').length;
  const send = async (f: Found) => {
    setSent((x) => ({ ...x, [f.uid]: '…' }));
    const r = await sendInvite(code, f.uid);
    setSent((x) => ({ ...x, [f.uid]: r }));
    if (r === 'ok') reload();
  };

  const row = (x: Found) => {
    const r = sent[x.uid];
    const why = r && r !== '…' && r !== 'ok' && r !== 'already_in' ? SEND_ERR[r] ?? SEND_ERR.error
      : !r && x.can === 'closed' ? _t("Сейчас не принимает приглашения") : !r && x.can === 'circles_only' ? _t("Принимает только от людей из своих кругов. Отправь ссылку") : '';
    const other = x.shared.find((c) => c !== code);
    return (
      <div key={x.uid} className="cinv-row">
        <Ava pick={x.avatar} color={x.color} photo={x.photo} name={x.name || x.nick} size={42} />
        <span><b>{x.name || _t("Без имени")}</b><small>{x.nick ? `@${x.nick}` : ''}{other ? `${x.nick ? ' · ' : ''}${_t("вместе в «{0}»", title(other))}` : ''}</small>{why && <small className="bad" role="alert">{why}</small>}</span>
        {x.shared.includes(code) || r === 'already_in' ? <em>{_t("Уже в круге")}</em>
          : r === 'ok' || waiting.has(x.uid) ? <em className="sent" role="status"><Ic e="check" /> {_t("Отправлено")}</em>
            : x.can !== 'ok' ? <em><Ic e="lock" /></em>
              : <button type="button" className="pri-btn" disabled={r === '…'} aria-label={_t("Позвать: {0}", x.name || x.nick)} onClick={() => send(x)}>{r === '…' ? '…' : _t("Позвать")}</button>}
      </div>
    );
  };
  const list = s.list ?? (s.found && typeof s.found === 'object' ? [s.found] : null);

  return (
    <div className="page cinv">
      <button type="button" className="link-btn pro-back" onClick={onBack}><Ic e="←" cls="lead" />{cur?.title || _t("Круг")}</button>
      <h1 className="page-h">{_t("Позвать в круг")}</h1>
      <form className="nk-search" onSubmit={(e) => { e.preventDefault(); void s.search(); }}>
        <span aria-hidden="true">@</span>
        <input value={s.q} autoCapitalize="none" autoCorrect="off" spellCheck={false} aria-label={_t("Ник")} placeholder={_t("Ник, например omar")} onChange={(e) => s.setQ(e.target.value)} />
        {s.old ? <button type="submit" disabled={s.busy || s.n.length < 3}>{_t("Найти")}</button> : s.looking ? <i className="nk-spin" aria-label={_t("Ищу")} /> : null}
      </form>
      {s.found === 'error' ? <div className="nk-none">{_t("Не получилось найти. Проверь интернет и попробуй ещё раз.")}</div>
        : s.found === 'none' || (list && !list.length && !s.looking) ? <div className="nk-none">{_t("Пока никого на ")}<b>@{s.n}</b>{_t(". Попробуй другие буквы или отправь ссылку. Скрытые из поиска не показываются.")}</div> : null}
      {list && list.length > 0 && <div className="cinv-rows">{list.map(row)}</div>}
      {s.n.length < 2 && mates.length > 0 && <>
        <div className="cinv-lbl">{_t("Из твоих кругов")}</div>
        <div className="cinv-rows">{mates.slice(0, 12).map(row)}</div>
      </>}
      <div className="cinv-lbl">{_t("Кого нет в приложении")}</div>
      <ShareRow {...inviteText(code)} />
      <p className="tiny nk-note">{_t("Человек увидит приглашение в приложении и сам решит, вступать или нет.")}</p>
      {!mine?.nick && <p className="tiny nk-note">{_t("У тебя пока нет ника. Его можно задать в Профиль → Изменить, тогда тебя тоже смогут найти.")}</p>}
      <div className="cinv-foot"><button type="button" className="pri-btn big-btn" onClick={onBack}>{called ? _t("Готово · приглашений: {0}", called) : _t("Готово")}</button></div>
    </div>
  );
}

function WaitRow({ w, reload }: { w: Waiting; reload: () => void }) {
  const [st, setSt] = useState<'' | 'busy' | 'ok' | 'bad'>('');
  const again = w.last !== w.at;
  const remind = async () => {
    setSt('busy');
    const r = await remindInvite(w.id);
    setSt(r === 'ok' ? 'ok' : r === 'error' ? 'bad' : '');
    if (r !== 'error') reload();
  };
  const cancel = async () => {
    if (!confirm(_t("Отменить приглашение? У {0} оно исчезнет.", w.name || _t("человека")))) return;
    if (await cancelInvite(w.id)) reload(); else setSt('bad');
  };
  return (
    <div className="cinv-row">
      <Ava pick={w.avatar} color={w.color} photo={w.photo} name={w.name || w.nick || '?'} size={42} />
      <span>
        <b>{w.name || w.nick || _t("Без имени")}</b>
        <small>{w.by ? _t("позвал(а) {0}, {1}", w.by, whenText(w.at)) : again ? _t("напоминание {0}", whenText(w.last)) : _t("приглашение {0}", whenText(w.at))}</small>
        <button type="button" className="link-btn" onClick={cancel}>{_t("Отменить")}</button>
        {st === 'bad' && <small className="bad" role="alert">{_t("Не получилось. Проверь интернет и попробуй ещё раз.")}</small>}
      </span>
      {w.can && st !== 'ok' ? <button type="button" className="pri-btn" disabled={st === 'busy'} onClick={remind}>{_t("Напомнить")}</button>
        : <em className="wait" role={st === 'ok' ? 'status' : undefined}><Ic e="clock" /> {st === 'ok' ? _t("Напомнили") : _t("Ждём")}</em>}
    </div>
  );
}

/** In the circle: how many are in, who is still awaited, «Позвать ещё». */
export function WhoWeAwait({ people, inN, reload, onInvite }: { people: CirclePeople | null; inN: number; reload: () => void; onInvite?: () => void }) {
  if (!people) return null;
  const w = people.wait;
  return (
    <div className="cinv-who">
      <div className="cinv-cnt">
        <div><b>{inN}</b><small>{_t("в круге")}</small></div>
        <div className={w.length ? 'on' : undefined}><b>{w.length}</b><small>{_t("ждём ответа")}</small></div>
      </div>
      {w.length > 0 && <>
        <div className="cinv-lbl">{_t("Приглашены")}</div>
        <div className="cinv-rows">{w.map((x) => <WaitRow key={x.id} w={x} reload={reload} />)}</div>
      </>}
      <p className="tiny">{_t("Кто открыл ссылку, но не вступил, мы не видим. Как только вступит, появится здесь.")}</p>
      {onInvite && <button type="button" className="pri-btn big-btn" onClick={onInvite}><Ic e="invite" cls="lead" />{_t("Позвать ещё")}</button>}
    </div>
  );
}
