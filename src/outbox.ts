// Messages on their way (29.12.2026, Ильгиз: «не зависает ли»). What is sent is kept on the phone until the server has it:
// it survives another chat, a closed app and a lost connection. An answer that got lost on the way does not make a second
// message: before anything goes again, the chat is asked whether it is already there (src/chat.ts).
import { snapGet, snapPut } from './snap';
import { circleHit } from './circleHits';
import type { Msg } from './chat';

export interface OutMsg extends Msg {
  /** The last message of the server this phone knew when it was sent: mine can only come after it. */
  after: number;
  /** `after` is from an old copy: an older message of mine with the same words may stand after it, so the time counts too. */
  loose?: boolean;
  /** Counted as «did not go at once» (circleHits.ts). */
  cut?: boolean;
}
/** Being sent right now by this page. Anything else kept here did not go. */
const going = new Set<number>();
const key = (code: string) => `out.${code}`;
let lastId = 0;
/** Always under everything else in the chat, in the order of sending. */
export const outId = () => (lastId = Math.max(lastId + 1, 1e15 + Date.now()));
export const isOut = (id: number) => id >= 1e15;

export function outOf(code: string | undefined): OutMsg[] {
  return code ? (snapGet<OutMsg[]>(key(code)) ?? []).map((m) => (going.has(m.id) ? { ...m, pending: true, failed: false } : { ...m, pending: true, failed: true })) : [];
}
function put(code: string, l: OutMsg[], got?: Msg) {
  snapPut(key(code), l);
  window.dispatchEvent(new CustomEvent('lm-chat-out', { detail: { code, got } }));
}
export const outHas = (code: string, id: number) => outOf(code).some((m) => m.id === id);
export function outGo(code: string, m: OutMsg) { going.add(m.id); put(code, [...outOf(code).filter((x) => x.id !== m.id), m]); }
/** It did not go; `cut`: because of the connection, not because the server refused it. */
export function outFail(code: string, id: number, cut = false) {
  going.delete(id);
  put(code, outOf(code).map((m) => { if (m.id !== id || !cut || m.cut) return m; circleHit('unsent'); return { ...m, cut: true }; }));
}
export const outGoing = (id: number) => going.has(id);
/** Taken off this phone: thrown away by the person, or (`got`) it is on the server. */
export function outDone(code: string, id: number, got?: Msg) {
  going.delete(id);
  if (got && outOf(code).some((m) => m.id === id && m.cut)) circleHit('later');
  // the same words may wait here once more: this message of the server is not theirs
  put(code, outOf(code).filter((x) => x.id !== id).map((x) => (got && same(x, got) ? { ...x, after: Math.max(x.after, got.id) } : x)), got);
}

const same = (o: OutMsg, m: Msg) => m.uid === o.uid && !m.deleted && m.kind === o.kind && m.body === o.body && m.id > o.after && (!o.loose || Date.parse(m.at) > Date.parse(o.at) - 600_000);
export const outFind = (o: OutMsg, msgs: Msg[]) => msgs.find((m) => same(o, m));
/** Fresh messages from the server: those that were thought to be still on their way are taken off. */
export function outSettle(code: string, msgs: Msg[]) {
  const l = outOf(code).sort((a, b) => Number(a.failed) - Number(b.failed)); // what is being sent now is the likelier one
  const used = new Set<number>();
  for (const o of l) {
    const m = msgs.find((x) => !used.has(x.id) && same(o, x));
    if (m) { used.add(m.id); outDone(code, o.id, m); }
  }
}
