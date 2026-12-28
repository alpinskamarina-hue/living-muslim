// Start of «Сира» on its own address /sira (27.12.2026). Closed for now: src/sira.ts, supabase/sira.sql.
import './auth';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { SiraApp } from './components/SiraApp';
import { mapFirst, siraFiles } from './siraFiles';
import { siraMine } from './siraTile';
import './styles.css';

// The person was let in before: the map starts to load at once, while the server is asked (SiraApp.tsx).
if (siraMine()) { void import('./siraMap3d').catch(() => { /* asked again by the map */ }); void mapFirst().then((f) => siraFiles(f)).catch(() => { /* the same */ }); }
document.body.classList.add('sira-on');
document.title = 'Сира';
const robots = document.createElement('meta');
robots.name = 'robots'; robots.content = 'noindex, nofollow';
document.head.appendChild(robots);
// «Сира» installs as its own app: own name and icon, opens at /sira.
document.querySelector('link[rel="manifest"]')?.setAttribute('href', '/sira.webmanifest');
document.querySelector('link[rel="apple-touch-icon"]')?.setAttribute('href', '/sira-icon-180.png');
document.querySelector('meta[name="apple-mobile-web-app-title"]')?.setAttribute('content', 'Сира');
document.querySelectorAll('meta[name="theme-color"]').forEach((m) => { m.removeAttribute('media'); m.setAttribute('content', '#0b1530'); });
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); (window as any).lmSiraInstall = e; window.dispatchEvent(new Event('lm:sirainstall')); });
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <SiraApp />
  </StrictMode>,
);
