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
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <HqApp />
  </StrictMode>,
);
