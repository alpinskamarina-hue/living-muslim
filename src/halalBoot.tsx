// Start of the halal scanner's own page (/halal, /en/halal, /halal/<barcode>): only the scanner, not the whole app.
import './auth';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { HalalPage } from './components/HalalPage';
import './styles.css';
import './fx';
import { svcAssistant } from './svcAi';
import { authMe } from './auth';
import { _t } from './i18n';

document.body.classList.add('hp-on');
if (!authMe()) svcAssistant(_t("Халяль-сканер"), 'halal');
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <HalalPage />
  </StrictMode>,
);
