// Start of the halal scanner's own page (/halal, /en/halal, /halal/<barcode>): only the scanner, not the whole app.
import './auth';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { HalalPage } from './components/HalalPage';
import './styles.css';
import './fx';

document.body.classList.add('hp-on');
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <HalalPage />
  </StrictMode>,
);
