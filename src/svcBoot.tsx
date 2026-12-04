// Start of a service's own page (/prayer, /qibla, /zakat, /test/…): only that service, not the whole app.
import './auth';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { SvcPage, svcRoute } from './components/SvcPage';
import './styles.css';
import './fx';

const route = svcRoute() ?? { s: 'prayer' as const };
document.body.classList.add('hp-on');
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <SvcPage route={route} />
  </StrictMode>,
);
