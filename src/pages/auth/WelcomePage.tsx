import { Link } from 'react-router-dom';
import { Camera, MapPinned, MessagesSquare } from 'lucide-react';
import { APP_VERSION_LABEL } from '../../utils/appVersion';

const POINTS = [
  { icon: MapPinned, title: 'Your jobs, in order', text: "See today's orders and new offers, with every stop on the map." },
  { icon: Camera, title: 'Proof at the door', text: 'Take a photo or a signature right where you deliver.' },
  { icon: MessagesSquare, title: 'Dispatch in your pocket', text: 'Chat with dispatch and customers without leaving the job.' },
];

export function WelcomePage() {
  return (
    <div className="flex min-h-[100dvh] flex-col bg-bg px-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))] pt-[calc(2.5rem+env(safe-area-inset-top))]">
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col">
        <div className="flex flex-col items-center text-center">
          <img src="/brand/icon-192.png" alt="" className="h-20 w-20 rounded-[22px] shadow-lg shadow-black/30" />
          <h1 className="mt-5 text-3xl font-bold tracking-tight text-ink">Silica Drive</h1>
          <p className="mt-2 text-[15px] text-ink2">Everything you need on the road, from first pickup to last drop.</p>
        </div>

        <ul className="mt-9 space-y-3">
          {POINTS.map(({ icon: Icon, title, text }) => (
            <li key={title} className="flex gap-3.5 rounded-xl border border-line bg-sheet p-4">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-accent/15 text-accent">
                <Icon className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-semibold text-ink">{title}</p>
                <p className="mt-0.5 text-[13px] leading-5 text-ink2">{text}</p>
              </div>
            </li>
          ))}
        </ul>

        <div className="mt-auto pt-10">
          <Link to="/sign-in" className="btn-primary w-full py-3.5 text-[15px]">
            Sign in
          </Link>
          <p className="mt-4 text-center text-xs leading-5 text-muted">
            For drivers your organisation has added. No password: we send you a one-time code.
          </p>
          <p className="mt-6 text-center text-[11px] text-muted">Silica Drive {APP_VERSION_LABEL}</p>
        </div>
      </div>
    </div>
  );
}
