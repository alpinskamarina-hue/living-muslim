// «YouTube и TikTok» in the week of Сафир (api/_safir_ext.js). Run: node tests/unit-safir-ext.mjs
import assert from 'node:assert/strict';
import { extAct, extClean, extDue, extMerge } from '../api/_safir_ext.js';
const now = Date.parse('2027-01-04T18:00:00Z');
const a = { net: 'yt', lang: 'ru', t: 'Рамадан  близко', k: 'ролик 3:20', at: '2027-01-04T17:00:00Z', url: 'https://youtu.be/okU1JzDKtpc' };
assert.equal(extClean(a).id, 'okU1JzDKtpc'); assert.equal(extClean(a).t, 'Рамадан близко');
assert.equal(extClean({ ...a, url: 'javascript:alert(1)' }).url, ''); assert.equal(extClean({ ...a, url: 'https://evil.com/youtu.be/' }).url, '');
assert.equal(extClean({ ...a, net: 'ig' }), null); assert.equal(extClean({ ...a, at: 'x' }), null); assert.equal(extClean({ ...a, t: ' ' }), null);
const tt = { net: 'tt', t: 'Где кибла?', at: '2027-01-07T17:00:00Z' };
let l = extMerge([], [tt, a], [], now);
assert.deepEqual(l.map((x) => x.net), ['yt', 'tt']);
assert.equal(extMerge(l, [{ ...a, t: 'Новое' }], [], now).length, 2); // the same video = corrected, not twice
assert.equal(extMerge(l, [], ['okU1JzDKtpc'], now).length, 1);
assert.equal(extMerge(l, [], [], now + 70 * 86400e3).length, 0);
assert.deepEqual(extDue(l, now).map((x) => x.id), ['okU1JzDKtpc']);
// due by the real clock
let st = [{ ...extClean(a), at: new Date(Date.now() - 36e5).toISOString() }];
const deps = { who: 'owner', read: async () => st, save: async (x) => { st = x; } };
await extAct({ act: 'ext_chk' }, { ...deps, look: async () => { throw new Error('private'); } }); assert.equal(st[0].ok, undefined);
await extAct({ act: 'ext_chk' }, { ...deps, look: async () => ({}) }); assert.equal(st[0].ok, true);
assert.equal((await extAct({ act: 'ext_set', del: [st[0].id] }, { ...deps, who: 'member' })).error, 'owner'); assert.equal(st.length, 1);
console.log('ok unit-safir-ext');
