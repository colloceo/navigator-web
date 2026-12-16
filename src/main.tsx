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
// 30 minutes while open; never with text typed into a field or a sheet or dialog open.
const UPDATE_CHECK_MS = 30 * 60 * 1000;
const midTask = () => {
  const el = document.activeElement as HTMLInputElement | null;
  const typing = !!el && ((/^(INPUT|TEXTAREA)$/.test(el.tagName) && !!el.value) || el.isContentEditable);
  return typing || !!document.querySelector('[role="dialog"]');
};
registerSW({
  immediate: true,
  onRegisteredSW(_url, registration) {
    if (!registration) return;
    const check = () => {
      if (navigator.onLine && !midTask()) void registration.update();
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
