import { useState } from 'react';
import { Loader2, MapPin } from 'lucide-react';
import { AuthLayout } from '../../components/layout/AuthLayout';
import { useAuth } from '../../contexts/AuthContext';
import { useDriverLocation } from '../../contexts/LocationContext';
import { config } from '../../utils/config';

/** Shown until the browser lets us read location, as the phone app requires it before anything else. */
export function LocationPermissionPage() {
  const { permission, request } = useDriverLocation();
  const { signOut } = useAuth();
  const [busy, setBusy] = useState(false);
  const denied = permission === 'denied';
  const unsupported = permission === 'unsupported';

  const ask = async () => {
    setBusy(true);
    await request();
    setBusy(false);
  };

  return (
    <AuthLayout>
      <div className="flex flex-1 flex-col justify-center py-6 sm:py-0">
        <MapPin className="mx-auto h-10 w-10 text-accent" aria-hidden="true" />
        <h1 className="mt-5 text-2xl font-bold tracking-tight text-ink">{denied ? 'Location is blocked' : 'Allow your location'}</h1>
        <p className="mt-2 text-sm leading-6 text-ink2">
          {unsupported
            ? "This browser can't share your location, so Silica Drive can't show your route or tell dispatch where you are. Try Chrome or Safari on your phone."
            : denied
              ? "Your browser is blocking location for this site. Open the site settings (the icon next to the address), allow Location, then tap Try again."
              : 'Dispatch and your customers see where you are while you are online, and the map uses it to guide you. Location is only shared while this page is open.'}
        </p>
        {!unsupported && (
          <button type="button" className="btn-primary mt-7 w-full py-3" disabled={busy} onClick={ask}>
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            {denied ? 'Try again' : 'Allow location'}
          </button>
        )}
        <a href={config('PRIVACY_URL', 'https://silica.ke/privacy')} target="_blank" rel="noreferrer" className="mt-3 inline-flex min-h-[44px] items-center justify-center self-center px-2 text-center text-sm font-semibold text-accent">
          Privacy policy
        </a>
        <button type="button" onClick={signOut} className="mt-3 min-h-[44px] self-center px-3 text-center text-sm text-ink2 hover:text-ink">
          Sign out
        </button>
      </div>
    </AuthLayout>
  );
}
