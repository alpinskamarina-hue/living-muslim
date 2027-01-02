// Start of «Сира» on its own address /sira (27.12.2026; open to everybody from 29.12.2026: src/sira.ts). The words for those who read
// without JavaScript: scripts/sira-page.mjs.
import './auth';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { SiraApp } from './components/SiraApp';
import { mapFirst, siraFiles } from './siraFiles';
import './styles.css';
import { _t, isEn } from './i18n';

// The map starts to load at once, before the screen is drawn.
void import('./siraMap3d').catch(() => { /* asked again by the map */ }); void mapFirst().then((f) => siraFiles(f)).catch(() => { /* the same */ });
document.body.classList.add('sira-on');
document.title = _t("Сира: жизнь Пророка Мухаммада ﷺ на живой карте");
// «Сира» installs as its own app: own name and icon, opens at /sira.
document.querySelector('link[rel="manifest"]')?.setAttribute('href', isEn ? '/sira-en.webmanifest' : '/sira.webmanifest');
document.querySelector('link[rel="apple-touch-icon"]')?.setAttribute('href', '/sira-icon-180.png');
document.querySelector('meta[name="apple-mobile-web-app-title"]')?.setAttribute('content', _t("Сира"));
document.querySelectorAll('meta[name="theme-color"]').forEach((m) => { m.removeAttribute('media'); m.setAttribute('content', '#0b1530'); });
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); (window as any).lmSiraInstall = e; window.dispatchEvent(new Event('lm:sirainstall')); });
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <SiraApp />
  </StrictMode>,
);
