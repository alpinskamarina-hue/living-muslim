// «@» in the chats of circles, as in WhatsApp and Telegram (28.12.2026, Ильгиз): «@» opens the people of the circle, the one
// chosen is called by nick. Whoever has no nick is called by name, then the message carries the beginning of their id (ref.mn),
// so that two people with one name are not mixed up. The server finds the same people: supabase/chat-mentions.sql.
import type { CirclePerson } from './cloud';
import type { MsgRef } from './chat';
import { same } from './translit';

export const MEN_NAMES = 6;
const short = (uid: string) => uid.slice(0, 8);

/** What is being typed after «@» right before the cursor; null when nobody is being called. */
export function menQuery(text: string, at: number): { from: number; q: string } | null {
  const m = /(?:^|[^\p{L}\p{N}_.@])@([\p{L}\p{N}_.-]{0,24})$/u.exec(text.slice(0, at));
  return m ? { from: at - m[1].length - 1, q: m[1] } : null;
}

/** The people who fit, those who wrote last first. «Кар» finds «Karina» and @karina_s. */
export function menFind(people: CirclePerson[], q: string, recent: string[]): CirclePerson[] {
  const s = same(q), low = q.toLowerCase();
  const rank = (p: CirclePerson) => {
    if (!q) return 1;
    if (p.nick.toLowerCase().startsWith(low)) return 3;
    if (s && same(p.name).split(/\s+/).some((w) => w.startsWith(s))) return 2;
    return p.nick && s && same(p.nick).includes(s) ? 1 : 0;
  };
  const when = (p: CirclePerson) => { const i = recent.indexOf(p.uid); return i < 0 ? 1e6 : i; };
  return people.filter((p) => p.nick || p.name.trim()).map((p) => ({ p, r: rank(p) })).filter((x) => x.r)
    .sort((a, b) => b.r - a.r || when(a.p) - when(b.p) || a.p.name.localeCompare(b.p.name)).map((x) => x.p);
}

/** How a person is called in the text. */
export const menWord = (p: CirclePerson) => `@${p.nick || p.name.trim()}`;

/** The mark for people without a nick, only for those whose name is still in the text. */
export function menRef(body: string, picked: CirclePerson[]): Pick<MsgRef, 'mn'> | null {
  const l = [...new Set(picked.filter((p) => !p.nick && body.includes(menWord(p))).map((p) => short(p.uid)))].slice(0, MEN_NAMES);
  return l.length ? { mn: l } : null;
}

export type Piece = string | { t: string; uid: string };
/** The text in pieces: words and the people called in it. */
export function menSplit(body: string, ref: MsgRef | null | undefined, people: CirclePerson[]): Piece[] {
  if (!body.includes('@') || !people.length) return [body];
  // longer names first: «@Юсуф Али» is not «@Юсуф»
  const named = (ref?.mn ?? []).map((k) => people.find((p) => !p.nick && short(p.uid) === k)).filter((p): p is CirclePerson => Boolean(p)).sort((a, b) => b.name.length - a.name.length);
  const out: Piece[] = [];
  let from = 0;
  for (let i = body.indexOf('@'); i >= 0; i = body.indexOf('@', i + 1)) {
    if (i < from || (i && /[\p{L}\p{N}_.@]/u.test(body[i - 1]))) continue;
    const rest = body.slice(i);
    let hit = named.find((p) => rest.startsWith(menWord(p)) && !/^[\p{L}\p{N}_]/u.test(rest.slice(menWord(p).length)));
    let len = hit ? menWord(hit).length : 0;
    if (!hit) {
      const nick = /^@([a-z0-9_.]+)/i.exec(rest)?.[1].replace(/[._]+$/, '').toLowerCase();
      hit = nick ? people.find((p) => p.nick.toLowerCase() === nick) : undefined;
      len = hit ? nick!.length + 1 : 0;
    }
    if (!hit) continue;
    if (i > from) out.push(body.slice(from, i));
    out.push({ t: body.slice(i, i + len), uid: hit.uid });
    from = i + len;
  }
  if (from < body.length) out.push(body.slice(from));
  return out;
}
export const menCalls = (body: string, ref: MsgRef | null | undefined, people: CirclePerson[], uid: string) => menSplit(body, ref, people).some((x) => typeof x !== 'string' && x.uid === uid);
