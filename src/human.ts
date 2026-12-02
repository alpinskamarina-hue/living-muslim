// «Я не робот» без капчи: невидимая проверка Cloudflare Turnstile, как на лендинге (landing/index.html, window.lmHuman).
// Supabase Auth проверяет токен при запросе кода (Authentication → Attack Protection). Ключ сайта публичный.
const KEY = '0x4AAAAAAGcf7NEcQTOoHCUX';

let ready: Promise<boolean> | null = null;
function load(): Promise<boolean> {
  if (ready) return ready;
  ready = new Promise((res) => {
    const w = window as any;
    if (w.turnstile) { res(true); return; }
    w.lmTsOnload = () => res(true);
    const s = document.createElement('script');
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?onload=lmTsOnload&render=explicit';
    s.async = true; s.onerror = () => res(false);
    document.head.appendChild(s);
    setTimeout(() => res(!!w.turnstile), 10000);
  });
  return ready;
}

let id: string | null = null;
let early: Promise<string> | null = null, earlyAt = 0;

/** One token, rendered into box (it shows a checkbox only if Cloudflare is unsure). Empty string if it could not be made. */
function make(box: HTMLElement): Promise<string> {
  return load().then((ok) => {
    const ts = (window as any).turnstile;
    if (!ok || !ts) return '';
    return new Promise<string>((res) => {
      if (id !== null) { try { ts.remove(id); } catch { /* */ } id = null; }
      let done = false;
      const fin = (t?: string) => { if (!done) { done = true; res(t || ''); } };
      try {
        id = ts.render(box, {
          sitekey: KEY, appearance: 'interaction-only', language: document.documentElement.lang || 'auto',
          callback: fin, 'error-callback': () => fin(''), 'expired-callback': () => fin(''),
        });
      } catch { fin(''); }
      setTimeout(() => fin(''), 60000);
    });
  });
}

/** Start making a token while the person types (valid 5 minutes, used once). */
export function warmHuman(box: HTMLElement | null) {
  if (!box || early) return;
  early = make(box); earlyAt = Date.now();
}

export function humanToken(box: HTMLElement | null): Promise<string> {
  if (!box) return Promise.resolve('');
  if (early && Date.now() - earlyAt < 240000) { const p = early; early = null; return p.then((t) => t || make(box)); }
  early = null;
  return make(box);
}
