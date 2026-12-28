// Crypto is not offered to people in Russia (28.12.2026, Ильгиз). Two signs, either one is enough: the time zone of the phone
// (known at once, and it holds behind a VPN) and the country of the connection, which only the server knows
// (/api/invest?op=crypto-where). The server refuses a new crypto payment from Russia too (api/_crypto.js).
// To look at it from another country: ?region=ru on any link of the app (?region=off takes it back).
import { useEffect, useState } from 'react';

const RU_TZ = new Set(['Europe/Kaliningrad', 'Europe/Moscow', 'W-SU', 'Europe/Kirov', 'Europe/Volgograd', 'Europe/Astrakhan', 'Europe/Samara', 'Europe/Saratov', 'Europe/Ulyanovsk',
  'Asia/Yekaterinburg', 'Asia/Omsk', 'Asia/Novosibirsk', 'Asia/Barnaul', 'Asia/Tomsk', 'Asia/Novokuznetsk', 'Asia/Krasnoyarsk', 'Asia/Irkutsk', 'Asia/Chita', 'Asia/Yakutsk', 'Asia/Khandyga',
  'Asia/Vladivostok', 'Asia/Ust-Nera', 'Asia/Magadan', 'Asia/Sakhalin', 'Asia/Srednekolymsk', 'Asia/Kamchatka', 'Asia/Anadyr']);
const KEY = 'lm.region';

const asRu = () => {
  try {
    const q = new URLSearchParams(location.search).get('region');
    if (q === 'ru') sessionStorage.setItem(KEY, 'ru'); else if (q === 'off') sessionStorage.removeItem(KEY);
    return sessionStorage.getItem(KEY) === 'ru';
  } catch { return false; }
};
const byPhone = () => { try { return RU_TZ.has(Intl.DateTimeFormat().resolvedOptions().timeZone); } catch { return false; } };
const local = asRu() || byPhone();

let asked: Promise<boolean> | undefined;
/** true: crypto may be offered. No answer from the server: the phone decides, and the server still guards the payment itself. */
const ask = () => (asked ??= fetch('/api/invest?op=crypto-where', { cache: 'no-store' }).then(async (r) => (r.ok ? (await r.json()).ru !== true : true)).catch(() => true));

let known: boolean | null = local ? false : null;
/** null while the server is asked: nothing about crypto is shown yet. */
export function useCryptoOk(): boolean | null {
  const [ok, setOk] = useState(known);
  useEffect(() => { if (known === null) void ask().then((v) => { known = v; setOk(v); }); }, []);
  return ok;
}
