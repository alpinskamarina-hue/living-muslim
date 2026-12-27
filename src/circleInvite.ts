// Who is in a circle, who is still awaited, reminders (supabase/circle-invite.sql, 27.12.2026).
// Until that SQL is on the server every call answers «nothing», and the screens simply show less.
import { useCallback, useEffect, useState } from 'react';
import { cloudRpc, isCloud, isDm, meRpc, type CircleKind } from './cloud';
import type { AvatarPick } from './avatar';
import { dayKey } from './dates';
import type { Msg } from './chat';
import { _t, LOC } from './i18n';

export interface Waiting {
  id: string; uid: string; name: string; nick: string | null; avatar: AvatarPick; color: string; photo: string;
  at: string; last: string; mine: boolean; by: string | null; can: boolean;
}
export interface CirclePeople { in: { uid: string; how: string; at: string }[]; wait: Waiting[] }

/** null: not loaded yet, or the server does not have it. */
export function useCirclePeople(code?: string): { data: CirclePeople | null; reload: () => void } {
  const [data, setData] = useState<CirclePeople | null>(null);
  const reload = useCallback(() => {
    if (!isCloud || !code || isDm(code)) { setData(null); return; }
    meRpc<CirclePeople | null>('lm_circle_people', { p_code: code }).then(setData).catch(() => setData(null));
  }, [code]);
  useEffect(() => {
    setData(null);
    reload();
    const f = () => { if (document.visibilityState === 'visible') reload(); };
    document.addEventListener('visibilitychange', f);
    return () => document.removeEventListener('visibilitychange', f);
  }, [reload]);
  return { data, reload };
}

/** 'ok' | 'early' | 'gone' | 'error' */
export const remindInvite = (id: string) => meRpc<string>('lm_invite_remind', { p_id: id }).catch(() => 'error');
export const cancelInvite = (id: string) => meRpc<boolean>('lm_invite_cancel', { p_id: id }).catch(() => false);
/** How many people are in the circle of an invitation link; 0 when unknown. */
export const circleSize = (code: string) => cloudRpc<number | null>('lm_circle_size', { p_code: code }).then((n) => n ?? 0).catch(() => 0);

/** «сегодня в 14:40», «вчера», «24 дек.» */
export function whenText(iso: string): string {
  const d = new Date(iso);
  const day = dayKey(d);
  if (day === dayKey(new Date())) return _t("сегодня в {0}", d.toLocaleTimeString(LOC, { hour: '2-digit', minute: '2-digit' }));
  if (day === dayKey(new Date(Date.now() - 864e5))) return _t("вчера");
  return d.toLocaleDateString(LOC, { day: 'numeric', month: 'short' });
}

type Sex = '' | 'm' | 'f';
/** How a person came: «вступил по ссылке», «принял приглашение»… '' for those who joined before it was written down. */
export function howText(how: string, sex: Sex = ''): string {
  if (how === 'made') return sex === 'f' ? _t("создала круг") : sex === 'm' ? _t("создал круг") : _t("создаёт круг");
  if (how === 'nick') return sex === 'f' ? _t("приняла приглашение") : sex === 'm' ? _t("принял приглашение") : _t("теперь в круге, по приглашению");
  if (how === 'link') return sex === 'f' ? _t("вступила по ссылке") : sex === 'm' ? _t("вступил по ссылке") : _t("теперь в круге, по ссылке");
  if (how === 'left') return sex === 'f' ? _t("вышла из круга") : sex === 'm' ? _t("вышел из круга") : _t("больше не в круге");
  if (how === 'own') return sex === 'f' ? _t("передала круг") : sex === 'm' ? _t("передал круг") : _t("передаёт круг");
  if (how === 'open') return sex === 'f' ? _t("вступила в круг") : sex === 'm' ? _t("вступил в круг") : _t("теперь в круге");
  return '';
}
export const isJoin = (m?: Msg | null) => m?.kind === 'event' && m.ref?.t === 'join';
/** The line in the chat and in the list of chats. */
export function joinText(m: Msg, mine: boolean, name: string, mySex: Sex = '', kind?: CircleKind): string {
  const g = (mine && mySex) || (m.ref?.g as Sex) || (kind === 'brothers' ? 'm' : kind === 'sisters' ? 'f' : '');
  // the one who left is no longer among the members: the line itself knows the name
  const who = m.ref?.n && ['left', 'own'].includes(String(m.ref.k)) ? String(m.ref.n) : name;
  if (m.ref?.k === 'own') return `${mine ? _t("Ты") : who} ${howText('own', g)}. ${_t("Теперь хозяин: {0}", String(m.ref.tn || _t("Участник")))}`;
  if (mine && !g) return m.ref?.k === 'left' ? _t("Ты больше не в круге") : m.ref?.k === 'made' ? _t("Круг создан") : _t("Ты теперь в круге");
  return `${mine ? _t("Ты") : who} ${howText(m.ref?.k || 'open', g) || m.body}`;
}
