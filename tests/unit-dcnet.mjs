// api/_dcnet.js: servers are told from homes, phones and VPN services. Run: node tests/unit-dcnet.mjs
import { isServerNet } from '../api/_dcnet.js';
let fails = 0;
const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fails++; };
for (const [n, ip] of [['Amazon', '3.80.1.1'], ['Google Cloud', '34.72.1.1'], ['Azure', '20.42.1.1'], ['Hetzner', '88.198.1.1'], ['OVH', '51.38.1.1'], ['DigitalOcean', '159.65.1.1'], ['a mapped address', '::ffff:3.80.1.1'],
  ['the first of a list', '3.80.1.1, 10.0.0.1'], ['Hetzner, IPv6', '2a01:4f8:1:2::1'], ['Amazon, IPv6', '2600:1f18::1']]) ok(isServerNet(ip), `server: ${n}`);
for (const [n, ip] of [['Comcast', '73.1.1.1'], ['T-Mobile US', '172.56.1.1'], ['KPN', '77.160.1.1'], ['A1 Bulgaria', '46.10.1.1'], ['MTS', '95.24.1.1'], ['iCloud Private Relay (Akamai)', '172.225.10.1'],
  ['iCloud Private Relay (Fastly)', '146.75.166.1'], ['iCloud Private Relay (Cloudflare)', '104.28.10.1'], ['Comcast, IPv6', '2601:40::1'], ['KPN, IPv6', '2a02:a440::1'], ['nothing', ''], ['undefined', undefined], ['not an address', 'abc'],
  ['a wrong address', '1.2.3'], ['a wrong IPv6', '1:2:3'], ['this computer', '127.0.0.1'], ['this computer, IPv6', '::1'], ['above all', '255.255.255.255']]) ok(!isServerNet(ip), `not a server: ${n}`);
const t = performance.now(); for (let i = 0; i < 1e4; i++) isServerNet('88.198.1.1'); ok(performance.now() - t < 200, 'ten thousand checks are quick');

// The counter itself: the reason goes to the database, the address does not.
const sent = []; globalThis.fetch = async (u, o) => { sent.push({ u: String(u), b: o.body }); return { status: 200, ok: true }; };
const { default: hit } = await import('../api/hit.js');
const call = async (ip, body = {}, h = {}) => { sent.length = 0; const res = { setHeader() {}, status() { return this; }, end() {} };
  await hit({ method: 'POST', query: {}, headers: { host: 'living-muslim.app', 'user-agent': 'Mozilla/5.0', 'x-real-ip': ip, 'x-vercel-ip-country': 'US', 'x-vercel-ip-city': 'Dallas', ...h }, body: { vid: 'abcdefgh12', page: 'prayer', act: 1, on: 1, ...body } }, res);
  return { why: JSON.parse(sent.find((x) => x.u.endsWith('lm_hit3')).b).p.why, online: sent.some((x) => x.u.endsWith('lm_online_ping')), leak: sent.some((x) => x.b.includes(ip)) }; };
let r = await call('3.80.1.1'); ok(r.why === 'net' && r.online && !r.leak, 'a server: reason «net», the address is not sent on');
r = await call('73.1.1.1'); ok(r.why === '' && r.online && !r.leak, 'a home: no reason, the address is not sent on');
r = await call('3.80.1.1', { wd: 1 }); ok(r.why === 'robot' && !r.online, 'an automated browser keeps its own reason');
r = await call('3.80.1.1', { me: 1 }); ok(r.why === 'me', "the owner's phone too");
console.log(fails ? `${fails} FAILED` : 'ALL OK'); process.exit(fails ? 1 : 0);
