import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import { registerSW } from 'virtual:pwa-register';
import App from './App';

const SPLASH_MIN_MS = 800;

// Chrome fires this once, early; keep it so the install banner can show the real prompt later.
window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  window.__silicaInstallPrompt = event as BeforeInstallPromptEvent;
  window.dispatchEvent(new Event('silica:installprompt'));
});

// autoUpdate: once a newer build's service worker takes over, the page reloads into it.
// Checks run on open and when the driver comes back to the app, never mid-task on a timer.
registerSW({
  immediate: true,
  onRegisteredSW(_url, registration) {
    if (!registration) return;
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') void registration.update();
    });
  },
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);

const splash = document.getElementById('splash');
if (splash) {
  const wait = Math.max(0, SPLASH_MIN_MS - performance.now());
  setTimeout(() => {
    splash.classList.add('splash-hide');
    splash.addEventListener('transitionend', () => splash.remove(), { once: true });
    setTimeout(() => splash.remove(), 500);
  }, wait);
}
