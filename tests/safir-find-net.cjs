// The fake Threads for «Ветки»: the web search and the posts of Treg answer from W, the rest is safir-comments-net.cjs.
const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
/** A real code of a post for the moment ms. */
const codeAt = (ms, salt = 0) => { let n = (BigInt(Math.round(ms) - 1314220021721) << 23n) + BigInt(salt), s = ''; while (n) { s = ABC[Number(n % 64n)] + s; n /= 64n; } return s; };
module.exports = function findNet(db) {
  const N = require('./safir-comments-net.cjs')(db), base = globalThis.fetch;
  const W = { posts: [], searches: [], reads: [], push: [], fail: false };
  const J = (x, status = 200) => new Response(JSON.stringify(x), { status, headers: { 'content-type': 'application/json', 'x-treg-cost-usd': '0.001' } });
  let salt = 1;
  /** A post: author, hours ago, text; more = fields of text_post_app_info. */
  W.add = (user, h, text, more = {}, said = []) => { const k = codeAt(Date.now() - h * 36e5, ++salt); W.posts.push({ k, user, text, more, said }); return k; };
  globalThis.fetch = async (u, o = {}) => {
    const url = new URL(String(u));
    if (url.hostname !== 'treg.to') return base(u, o);
    if (W.fail) return J({ error: 'x' }, 500);
    if (/web\.search$/.test(url.pathname)) { W.searches.push(JSON.parse(o.body).q); return J({ results: W.posts.map((p) => ({ url: `https://www.threads.com/@${p.user}/post/${p.k}?hl=en`, title: p.text.slice(0, 60), snippet: '' })) }); }
    const k = url.searchParams.get('url').split('/').pop(), p = W.posts.find((x) => x.k === k); W.reads.push(k);
    return J({ post: { caption: { text: p.text }, user: { username: p.user }, text_post_app_info: { is_reply: false, reply_control: 'everyone', direct_reply_count: 3, ...p.more } }, comments: p.said.map((text) => ({ caption: { text } })) });
  };
  return { N, W, codeAt };
};
