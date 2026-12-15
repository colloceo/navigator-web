import type { ReactNode } from "react";
import { Camera, MapPinned, MessagesSquare } from "lucide-react";
import { APP_VERSION_LABEL } from "../../utils/appVersion";
import { RouteArt } from "../RouteArt";

export const FEATURES = [
  {
    icon: MapPinned,
    title: "Your jobs, in order",
    text: "See today's orders and new offers, with every stop on the map.",
  },
  {
    icon: Camera,
    title: "Proof at the door",
    text: "Take a photo or a signature right where you deliver.",
  },
  {
    icon: MessagesSquare,
    title: "Dispatch in your pocket",
    text: "Chat with dispatch and customers without leaving the job.",
  },
];

export function FeatureList({ className = "" }: { className?: string }) {
  return (
    <ul className={`space-y-3 ${className}`}>
      {FEATURES.map(({ icon: Icon, title, text }) => (
        <li
          key={title}
          className="flex gap-3.5 rounded-xl border border-line bg-sheet p-4 [@media(max-height:700px)]:p-3 lg:border-0 lg:bg-transparent lg:p-0"
        >
          <Icon
            className="mt-0.5 h-6 w-6 shrink-0 text-accent"
            aria-hidden="true"
          />
          <div>
            <p className="text-sm font-semibold text-ink lg:text-base">
              {title}
            </p>
            <p className="mt-0.5 text-[13px] leading-5 text-ink2 lg:text-sm">
              {text}
            </p>
          </div>
        </li>
      ))}
    </ul>
  );
}

/**
 * Frame for the signed-out screens.
 * Phone: full screen like the app. Tablet: a centred card. Desktop: brand panel on the left, form on the right.
 */
export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="fixed inset-0 overflow-y-auto overscroll-none bg-bg">
      <div className="flex min-h-full flex-col lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <aside className="hidden overflow-hidden border-r border-line bg-sheet lg:flex lg:flex-col lg:justify-between lg:gap-10 lg:p-12 xl:p-16">
          <div className="relative flex items-center gap-3">
            <img
              src="/brand/icon-192.png"
              alt=""
              className="h-11 w-11 rounded-xl"
            />
            <span className="text-lg font-bold text-ink">Silica Drive</span>
          </div>
          <div className="relative max-w-md">
            <RouteArt className="mb-8 w-full max-w-sm [@media(max-height:860px)]:hidden" />
            <h2 className="text-4xl font-bold leading-tight tracking-tight text-ink">
              Everything you need on the road.
            </h2>
            <p className="mt-4 text-base text-ink2">
              From first pickup to last drop: your orders, your route and your
              proof of delivery in one place.
            </p>
            <FeatureList className="mt-8 space-y-5" />
          </div>
          <p className="relative text-xs text-muted">
            Silica Drive {APP_VERSION_LABEL}
          </p>
        </aside>

        <main className="flex flex-1 flex-col px-5 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-[calc(1rem+env(safe-area-inset-top))] sm:justify-center sm:px-8 sm:py-10">
          <div className="mx-auto flex w-full max-w-md flex-1 flex-col *:my-auto sm:flex-none sm:rounded-2xl sm:border sm:border-line sm:bg-sheet sm:p-8 sm:shadow-xl sm:shadow-black/20 lg:border-0 lg:bg-transparent lg:p-0 lg:shadow-none">
            {children}
          </div>
          <p className="mt-4 text-center text-[11px] text-muted lg:hidden">
            Silica Drive {APP_VERSION_LABEL}
          </p>
        </main>
      </div>
    </div>
  );
}
