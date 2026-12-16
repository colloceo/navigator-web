import React, { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Download, PlusSquare, Share, X } from 'lucide-react';
import { storage } from '../../utils/storage';

const DISMISSED_KEY = 'install_banner_dismissed_at';
const SNOOZE_MS = 14 * 24 * 60 * 60 * 1000;
const SHOW_DELAY_MS = 2500;

function isStandalone(): boolean {
  return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
}

function isIOS(): boolean {
  const ua = window.navigator.userAgent;
  // iPadOS reports itself as a Mac; touch support gives it away.
  return /iphone|ipad|ipod/i.test(ua) || (window.navigator.platform === 'MacIntel' && window.navigator.maxTouchPoints > 1);
}

function recentlyDismissed(): boolean {
  const at = Number(storage.getString(DISMISSED_KEY));
  return !!at && Date.now() - at < SNOOZE_MS;
}

type Placement = 'tabs' | 'under-header' | 'top';

/** Phone position: above the bottom tabs, under the dashboard's floating header, or at the top. */
const PHONE_POSITION: Record<Placement, string> = {
  tabs: 'bottom-[calc(4rem+env(safe-area-inset-bottom))]',
  'under-header': 'top-[calc(4.75rem+env(safe-area-inset-top))]',
  top: 'top-[calc(0.75rem+env(safe-area-inset-top))]',
};

export const InstallBanner: React.FC<{ placement?: Placement }> = ({ placement }) => {
  const location = useLocation();
  // The dashboard's trip card fills the bottom of the screen, so the card goes up top there.
  const where: Placement = placement ?? (location.pathname === '/dashboard' ? 'under-header' : 'tabs');
  const [promptEvent, setPromptEvent] = useState<BeforeInstallPromptEvent | null>(() => window.__silicaInstallPrompt ?? null);
  const [ready, setReady] = useState(false);
  const [hidden, setHidden] = useState(() => isStandalone() || recentlyDismissed());
  const ios = isIOS();

  useEffect(() => {
    const onPrompt = () => setPromptEvent(window.__silicaInstallPrompt ?? null);
    const onInstalled = () => {
      window.__silicaInstallPrompt = undefined;
      setHidden(true);
    };
    window.addEventListener('silica:installprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    const timer = setTimeout(() => setReady(true), SHOW_DELAY_MS);
    return () => {
      window.removeEventListener('silica:installprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
      clearTimeout(timer);
    };
  }, []);

  // iOS never fires beforeinstallprompt, so it gets instructions instead of an Install button.
  const canShow = ready && !hidden && (ios || !!promptEvent) && !/^\/(chat|orders|reports)\/./.test(location.pathname);
  if (!canShow) return null;

  const dismiss = () => {
    storage.setString(DISMISSED_KEY, String(Date.now()));
    setHidden(true);
  };

  const install = async () => {
    if (!promptEvent) return;
    await promptEvent.prompt();
    const { outcome } = await promptEvent.userChoice;
    window.__silicaInstallPrompt = undefined;
    setPromptEvent(null);
    if (outcome === 'accepted') setHidden(true);
    else dismiss();
  };

  return (
    <div
      role="region"
      aria-label="Install Silica Drive"
      className={`fixed z-30 inset-x-2.5 ${PHONE_POSITION[where]} lg:inset-x-auto lg:top-auto lg:right-6 lg:bottom-6 lg:w-96 rounded-xl border border-line bg-raised shadow-lg shadow-black/20 p-3.5`}
    >
      <div className="flex items-start gap-3">
        <img src="/brand/icon-192.png" alt="" className="w-11 h-11 rounded-[10px] shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-ink">Install Silica Drive</p>
          {ios ? (
            <p className="text-xs leading-[18px] text-ink2 mt-0.5">
              Tap <Share className="inline w-3.5 h-3.5 -mt-0.5 text-accent" aria-label="Share" /> in your browser, then{' '}
              <span className="font-semibold text-ink">
                Add to Home Screen <PlusSquare className="inline w-3.5 h-3.5 -mt-0.5" aria-hidden="true" />
              </span>
              .
            </p>
          ) : (
            <p className="text-xs leading-[18px] text-ink2 mt-0.5">
              Keep your jobs one tap away: add Silica Drive to your home screen.
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={dismiss}
          aria-label="Dismiss"
          className="icon-btn -mt-2.5 -mr-2.5 shrink-0 text-muted"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      {!ios && (
        <div className="flex justify-end gap-2 mt-3">
          <button
            type="button"
            onClick={dismiss}
            className="min-h-[44px] px-3.5 py-2 rounded text-sm font-semibold text-ink2 hover:bg-card lg:min-h-[36px] lg:text-xs"
          >
            Not now
          </button>
          <button
            type="button"
            onClick={install}
            className="inline-flex min-h-[44px] items-center gap-1.5 px-3.5 py-2 rounded bg-accent hover:bg-accent/90 text-on-accent text-sm font-semibold lg:min-h-[36px] lg:text-xs"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            Install
          </button>
        </div>
      )}
    </div>
  );
};
