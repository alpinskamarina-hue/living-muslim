// The assistant on a service's own page (05.12): the same widget as on the landing, told which service this is.
export function svcAssistant(name: string, key = '') {
  if (document.querySelector('script[data-lm-ai]')) return;
  const sc = document.createElement('script');
  sc.src = '/guest-ai.js'; sc.defer = true;
  sc.dataset.page = 'service'; sc.dataset.name = name; if (key) sc.dataset.svc = key; sc.dataset.lmAi = '1';
  document.body.appendChild(sc);
}
