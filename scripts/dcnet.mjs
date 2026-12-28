// Networks of data centres for the visit counter (api/hit.js): writes api/_dcnet.js. Run by hand once in a few months:
//   node scripts/dcnet.mjs
// Source: github.com/X4BNet/lists_vpn (MIT; address data by IPLocate.io, CC BY-SA 4.0). Its «datacenter» list also holds
// VPN services and iCloud Private Relay, where people are, so everything from its «vpn» list is taken out.
import { writeFileSync } from 'node:fs';

const SRC = 'https://raw.githubusercontent.com/X4BNet/lists_vpn/main/output';
const get = async (p) => { const r = await fetch(`${SRC}/${p}`); if (!r.ok) throw new Error(`${p}: ${r.status}`); return (await r.text()).split('\n').map((l) => l.trim()).filter(Boolean); };

const v4 = (a) => a.split('.').reduce((n, x) => n * 256n + BigInt(x), 0n);
/** The first 64 bits of an IPv6 address: nothing in the list is narrower. */
const v6 = (a) => {
  const [h, t] = a.split('::');
  const l = h ? h.split(':') : [], r = t ? t.split(':') : [];
  const g = t === undefined ? l : [...l, ...Array(8 - l.length - r.length).fill('0'), ...r];
  return g.slice(0, 4).reduce((n, x) => n * 65536n + BigInt(parseInt(x || '0', 16)), 0n);
};
const ranges = (lines, num, bits) => {
  const all = lines.map((l) => { const [a, m] = l.split('/'); const size = 1n << BigInt(Math.max(0, bits - Number(m ?? bits))); const s = num(a) / size * size; return [s, s + size]; })
    .sort((x, y) => (x[0] < y[0] ? -1 : x[0] > y[0] ? 1 : 0));
  const out = [];
  for (const [s, e] of all) { const p = out[out.length - 1]; if (p && s <= p[1]) { if (e > p[1]) p[1] = e; } else out.push([s, e]); }
  return out;
};
/** a without b; both sorted and merged. */
const minus = (a, b) => {
  const out = []; let j = 0;
  for (let [s, e] of a) {
    while (j < b.length && b[j][1] <= s) j++;
    for (let k = j; k < b.length && b[k][0] < e; k++) { if (b[k][0] > s) out.push([s, b[k][0]]); if (b[k][1] > s) s = b[k][1]; }
    if (s < e) out.push([s, e]);
  }
  return out;
};
/** Distances between the borders, 7 bits in a byte. */
const pack = (rs) => {
  const b = []; let at = 0n;
  for (const x of rs.flat()) { let d = x - at; at = x; do { const c = Number(d & 127n); d >>= 7n; b.push(d ? c | 128 : c); } while (d); }
  return Buffer.from(b).toString('base64');
};

const [d4, p4, d6, p6] = await Promise.all(['datacenter/ipv4.txt', 'vpn/ipv4.txt', 'datacenter/ipv6.txt', 'vpn/ipv6.txt'].map(get));
const r4 = minus(ranges(d4, v4, 32), ranges(p4, v4, 32));
const r6 = minus(ranges(d6, v6, 64), ranges(p6, v6, 64));
if (r4.length < 5000 || r6.length < 1000) throw new Error('the lists look broken');
writeFileSync(new URL('../api/_dcnet.js', import.meta.url), `// Made by scripts/dcnet.mjs on ${new Date().toISOString().slice(0, 10)}, do not edit. Networks of data centres without VPN services:
// ${r4.length} ranges of IPv4, ${r6.length} of IPv6. Source: github.com/X4BNet/lists_vpn (MIT), IP address data powered by IPLocate.io
// (https://www.iplocate.io), CC BY-SA 4.0; this adapted list is under CC BY-SA 4.0 too.
const V4 = '${pack(r4)}';
const V6 = '${pack(r6)}';

const open = (s, Arr, num) => {
  const b = Buffer.from(s, 'base64'), out = []; let at = 0n, d = 0n, sh = 0n;
  for (const c of b) { d |= BigInt(c & 127) << sh; if (c & 128) sh += 7n; else { at += d; out.push(num(at)); d = 0n; sh = 0n; } }
  return Arr.from(out);
};
let t4, t6;
/** The borders are start, end, start, end…: inside a range when an odd number of them is not above the address. */
const inside = (t, x) => { let lo = 0, hi = t.length; while (lo < hi) { const m = (lo + hi) >> 1; if (t[m] <= x) lo = m + 1; else hi = m; } return lo % 2 === 1; };

/** Is this address a server in a data centre? The address is only compared here and is not kept anywhere. */
export function isServerNet(ip) {
  const a = String(ip || '').split(',')[0].trim().toLowerCase().replace(/^::ffff:(?=\\d+\\.)/, '');
  if (/^\\d{1,3}(\\.\\d{1,3}){3}$/.test(a)) {
    t4 ??= open(V4, Float64Array, Number);
    return inside(t4, a.split('.').reduce((n, x) => n * 256 + Number(x), 0));
  }
  if (!/^[0-9a-f:]+$/.test(a) || !a.includes(':')) return false;
  const [h, t] = a.split('::');
  const l = h ? h.split(':') : [], r = t ? t.split(':') : [];
  const g = t === undefined ? l : [...l, ...Array(Math.max(0, 8 - l.length - r.length)).fill('0'), ...r];
  if (g.length !== 8) return false;
  t6 ??= open(V6, Array, (n) => n);
  return inside(t6, g.slice(0, 4).reduce((n, x) => n * 65536n + BigInt(parseInt(x || '0', 16)), 0n));
}
`);
console.log(`api/_dcnet.js: ${r4.length} ranges of IPv4, ${r6.length} of IPv6`);
