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
// Look for one when the app opens, whenever it comes back to the foreground, and every
// 2 minutes while open; if text is typed into a field or a sheet/dialog is open, queue
// the check and apply it as soon as the user finishes.
const UPDATE_CHECK_MS = 2 * 60 * 1000;
const DEFERRED_RETRY_MS = 5 * 1000;
const midTask = () => {
  const el = document.activeElement as HTMLInputElement | null;
  const typing = !!el && ((/^(INPUT|TEXTAREA)$/.test(el.tagName) && !!el.value) || el.isContentEditable);
  return typing || !!document.querySelector('[role="dialog"]');
};
registerSW({
  immediate: true,
  onRegisteredSW(_url, registration) {
    if (!registration) return;
    let deferred = false;
    let retryTimer: number | undefined;
    const check = () => {
      if (!navigator.onLine) return;
      if (midTask()) {
        deferred = true;
        if (!retryTimer) {
          retryTimer = window.setInterval(() => {
            if (!deferred) {
              clearInterval(retryTimer);
              retryTimer = undefined;
              return;
            }
            if (navigator.onLine && !midTask()) {
              deferred = false;
              clearInterval(retryTimer);
              retryTimer = undefined;
              void registration.update();
            }
          }, DEFERRED_RETRY_MS);
        }
        return;
      }
      deferred = false;
      void registration.update();
    };
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') check();
    });
    setInterval(check, UPDATE_CHECK_MS);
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
