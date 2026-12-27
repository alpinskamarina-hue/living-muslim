// Start of «Сира» on its own address /sira (27.12.2026). Closed for now: src/sira.ts, supabase/sira.sql.
import './auth';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { SiraApp } from './components/SiraApp';
import './styles.css';

document.body.classList.add('sira-on');
document.title = 'Сира';
const robots = document.createElement('meta');
robots.name = 'robots'; robots.content = 'noindex, nofollow';
document.head.appendChild(robots);
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <SiraApp />
  </StrictMode>,
);
