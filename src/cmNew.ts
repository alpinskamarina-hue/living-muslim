// New comments under the posts of my circles (28.12.2026, Ильгиз; supabase/comments-new.sql): a number on «Посты», on the post
// itself, on the circle in «Чаты» and on the bottom bar. It goes out when the comments of that post are opened.
import { useEffect, useState } from 'react';
import { cloudMe, isCloud, meRpc, myCircles, serverHas } from './cloud';

/** {circle: {post: how many}} */
type CmNew = Record<string, Record<string, number>>;
let last: CmNew = {};
const subs = new Set<(x: CmNew) => void>();
const put = (x: CmNew) => { if (JSON.stringify(x) !== JSON.stringify(last)) { last = x; subs.forEach((f) => f(x)); } };

let readyP: Promise<boolean> | null = null;
const ready = () => (readyP ??= serverHas('lm_cm_new', { p_uid: null, p_token: null }).then((v) => { if (!v) readyP = null; return v; }));
/** Only circles of the kind «Своё» have «Посты» (Circle.tsx postCircle). */
const withPosts = () => new Set(myCircles().filter((c) => c.kind === 'other').map((c) => c.code));

let turn = 0;
async function load() {
  if (!isCloud || !cloudMe() || document.visibilityState !== 'visible') return;
  const own = withPosts();
  if (!own.size) { put({}); return; }
  if (!(await ready())) return;
  const t = ++turn;
  const r = await meRpc<CmNew | null>('lm_cm_new').catch(() => null);
  if (r && t === turn) put(Object.fromEntries(Object.entries(r).filter(([c]) => own.has(c))));
}

/** Once in App: asks the server every minute while the app is on the screen. */
export function useCmPoll() {
  useEffect(() => {
    if (!isCloud) return;
    const f = () => void load();
    f();
    const t = setInterval(f, 60000);
    document.addEventListener('visibilitychange', f);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', f); };
  }, []);
}

export function useCmNew(): CmNew {
  const [x, setX] = useState(last);
  useEffect(() => { setX(last); subs.add(setX); return () => { subs.delete(setX); }; }, []);
  return x;
}
export const cmSum = (x: CmNew, code?: string): number =>
  (code !== undefined ? [x[code] ?? {}] : Object.values(x)).reduce((a, p) => a + Object.values(p).reduce((b, n) => b + n, 0), 0);

const told = new Map<number, number>();
/** The comments of this post are on the screen, the newest is `top`. */
export async function cmSeen(code: string, id: number, top: number) {
  if (!top || (told.get(id) ?? 0) >= top || !cloudMe()) return;
  told.set(id, top);
  turn++; // an answer already on its way does not know about this
  if (last[code]?.[id]) {
    const { [id]: _gone, ...rest } = last[code] as Record<number, number>;
    put({ ...last, [code]: rest });
  }
  if (!(await ready())) { told.delete(id); return; }
  if (!(await meRpc<boolean>('lm_cm_seen', { p_id: id, p_last: top }).catch(() => false))) told.delete(id);
}
