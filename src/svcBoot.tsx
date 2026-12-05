// Start of a service's own page (/prayer, /qibla, /zakat, /test/…): only that service, not the whole app.
import './auth';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { SvcPage, svcName, svcRoute } from './components/SvcPage';
import { svcAssistant } from './svcAi';
import './styles.css';
import './fx';

const route = svcRoute() ?? { s: 'prayer' as const };
document.body.classList.add('hp-on');
// «Спроси помощника» is itself the assistant: no second one there.
if (route.s !== 'ask') svcAssistant(svcName(route.s), route.s);
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <SvcPage route={route} />
  </StrictMode>,
);
