import './auth';
import './cloud';
import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './styles.css';
import './fx';
import { soft } from './cloud';
import { snapReady } from './snap';

/** Another circle opens by building the app anew inside the same page (24.12.2026): before, the whole page was reloaded. */
function Root() {
  const [n, setN] = useState(0);
  useEffect(() => { soft.go = () => { window.scrollTo(0, 0); setN((x) => x + 1); }; return () => { soft.go = null; }; }, []);
  useEffect(() => { soft.moving = false; }, [n]); // after the old app has gone and the new one stands
  return <App key={n} />;
}

// the copies of «Круг» on this phone first (150 ms at most), so the first screen can use them
void snapReady.then(() => createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Root />
  </StrictMode>,
));
