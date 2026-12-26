// A fake internet for the tests of «Комментарии»: the networks answer from `N`, Supabase is the local base (lmtest).
module.exports = function fakeNet(db) {
  const N = { calls: [], ig: [], fb: [], reel: {}, th: [], conv: {}, yt: [], fail: {}, ai: null, n: 0 };
  const J = (x, status = 200) => new Response(JSON.stringify(x), { status, headers: { 'content-type': 'application/json' } });
  let chain = Promise.resolve();
  const rpc = (fn, a) => { const p = chain.then(async () => { const k = Object.keys(a); return (await db.query(`select to_json(public.${fn}(${k.map((x, i) => `${x} => $${i + 1}`).join(', ')})) r`, k.map((x) => (a[x] !== null && typeof a[x] === 'object' ? JSON.stringify(a[x]) : a[x])))).rows[0].r; }); chain = p.catch(() => {}); return p; };
  const real = globalThis.fetch;
  globalThis.fetch = async (u, o = {}) => {
    const url = new URL(String(u)), m = o.method || 'GET', path = url.pathname.replace(/^\/v[\d.]+/, '');
    if (/supabase\.co$/.test(url.hostname)) { try { return J(await rpc(url.pathname.split('/').pop(), JSON.parse(o.body))); } catch (e) { return J({ message: e.message }, /does not exist/.test(e.message) ? 404 : 400); } }
    const net = /graph\.(facebook|instagram)/.test(url.hostname) ? (/\/(1|1_\d+|900\d*)(\/|$)/.test(path) || /fbc/.test(path) ? 'fb' : 'ig') : /threads/.test(url.hostname) ? 'th' : /googleapis/.test(url.hostname) ? 'yt' : /telegram/.test(url.hostname) ? 'tg' : '';
    if (!net) return real(u, o);
    let body = {}; try { body = typeof o.body === 'string' ? JSON.parse(o.body) : Object.fromEntries(o.body || []); } catch { /* */ }
    N.calls.push({ net, m, path, body, q: Object.fromEntries(url.searchParams) });
    const f = N.fail[`${net} ${m}`]; if (f === 'timeout') throw Object.assign(new Error('The operation was aborted due to timeout'), { name: 'TimeoutError' });
    if (f) return J(net === 'tg' ? { ok: false, description: f } : { error: { message: f } }, 400);
    if (net === 'tg') {
      const me = path.split('/').pop();
      return J({ ok: true, result: me === 'getMe' ? { id: 77 } : me === 'getChat' ? (body.chat_id === '@living_muslim' ? { id: -1001, username: 'living_muslim', ...(N.group ? { linked_chat_id: -1002 } : {}) } : { id: -1002, title: 'Обсуждение' }) : me === 'getChatMember' ? { status: N.group, can_delete_messages: true } : { message_id: 5000 + ++N.n } });
    }
    if (m === 'GET') {
      if (/\/me\/permissions$/.test(path)) return N.may ? J({ data: N.may.map((permission) => ({ permission, status: 'granted' })) }) : J({ error: { message: 'x' } }, 400);
      if (/\/media$/.test(path)) return J({ data: N.ig });
      if (/published_posts$/.test(path)) return J({ data: N.fb });
      if (net === 'fb' && /\/comments$/.test(path)) return J(N.reel[path.split('/')[1]] || { data: [] });
      if (/\/threads$/.test(path)) return J({ data: N.th });
      if (/conversation$/.test(path)) return J({ data: N.conv[path.split('/')[1]] || [] });
      if (/commentThreads$/.test(path)) return J({ items: N.yt });
      return J({ status: 'FINISHED' });
    }
    return m === 'POST' && /setModeration/.test(path) ? new Response(null, { status: 204 }) : J({ id: `${net}-ans-${++N.n}`, success: true });
  };
  // the model: N.ai(list of comments in the prompt) → the tool's input
  N.client = { messages: { create: async (p) => { N.prompt = p; const t = p.messages.at(-1).content; const input = N.ai(typeof t === 'string' ? t : JSON.stringify(t), p.tools[0].name); return { content: [{ type: 'tool_use', name: p.tools[0].name, input }], usage: {} }; } } };
  return N;
};
