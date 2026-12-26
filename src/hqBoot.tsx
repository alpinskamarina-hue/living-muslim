// Start of the team's «Штаб» on its own address /hq (07.12.2026): only the Штаб, not the habits app.
import './auth';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { HqApp } from './components/HqApp';
import './styles.css';
import './fx';

document.body.classList.add('hqx-on', 'lm-owner');
const robots = document.createElement('meta');
robots.name = 'robots'; robots.content = 'noindex, nofollow';
document.head.appendChild(robots);
// «Штаб» installs as its own app (26.12.2026): own name, navy icon, opens at /hq.
document.querySelector('link[rel="manifest"]')?.setAttribute('href', '/hq.webmanifest');
document.querySelector('link[rel="apple-touch-icon"]')?.setAttribute('href', '/hq-icon-180.png');
document.querySelector('meta[name="apple-mobile-web-app-title"]')?.setAttribute('content', 'Штаб');
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); (window as any).lmHqInstall = e; window.dispatchEvent(new Event('lm:hqinstall')); });
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <HqApp />
  </StrictMode>,
);
