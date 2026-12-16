import { BellRing } from 'lucide-react';
import { needsInstallForPush, usePush } from '../usePush';

/** Asks once for notifications, explaining what the driver will get. Hidden once they are on. */
export function PushCard() {
  const { state, error, enable } = usePush();
  if (state === 'on' || state === 'working' || state === 'unavailable') return null;

  let text = 'Get a buzz when a child is marked not riding, a parent messages you, or the school changes your trip.';
  if (state === 'unsupported') {
    text = needsInstallForPush()
      ? 'On iPhone, add this app to your Home Screen (Share, then Add to Home Screen) to get trip alerts.'
      : "This browser can't show alerts. Keep the app open during trips; alerts still show inside it.";
  } else if (state === 'denied') {
    text = 'Notifications are blocked for this app. Turn them on in your browser settings to get trip alerts.';
  }

  return (
    <section className="mx-4 mt-4 rounded-2xl border-2 border-black bg-accent p-4 text-black">
      <div className="flex items-start gap-3">
        <BellRing className="mt-0.5 h-6 w-6 shrink-0" aria-hidden="true" />
        <div>
          <h2 className="text-[17px] font-bold">Turn on trip alerts</h2>
          <p className="mt-1 text-[15px]">{text}</p>
        </div>
      </div>
      {state === 'off' && (
        <button type="button" onClick={enable} className="mt-3 min-h-[52px] w-full rounded-xl bg-black text-[16px] font-bold text-white">
          Turn on alerts
        </button>
      )}
      {error && <p className="mt-2 text-[14px] font-semibold">{error}</p>}
    </section>
  );
}
