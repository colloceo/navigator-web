import { Link } from 'react-router-dom';
import { AuthLayout, FeatureList } from '../../components/layout/AuthLayout';
import { InstallBanner } from '../../components/layout/InstallBanner';

export function WelcomePage() {
  return (
    <AuthLayout>
      <div className="flex flex-1 flex-col pt-6 [@media(max-height:700px)]:pt-2 sm:pt-0">
        <div className="flex flex-col items-center text-center lg:items-start lg:text-left">
          <img
            src="/brand/icon-192.png"
            alt=""
            className="h-20 w-20 rounded-[22px] shadow-lg shadow-black/30 [@media(max-height:700px)]:h-14 [@media(max-height:700px)]:w-14 [@media(max-height:700px)]:rounded-2xl lg:hidden"
          />
          <h1 className="mt-5 text-3xl font-bold tracking-tight text-ink [@media(max-height:700px)]:mt-3 [@media(max-height:700px)]:text-2xl lg:mt-0">
            <span className="lg:hidden">Silica Drive</span>
            <span className="hidden lg:inline">Welcome, driver</span>
          </h1>
          <p className="mt-2 text-[15px] text-ink2 lg:hidden">Everything you need on the road, from first pickup to last drop.</p>
          <p className="mt-2 hidden text-[15px] text-ink2 lg:block">Sign in to see your orders for today.</p>
        </div>

        <FeatureList className="mt-8 [@media(max-height:700px)]:mt-5 [@media(max-height:700px)]:space-y-2 lg:hidden" />

        <div className="mt-auto pt-8 [@media(max-height:700px)]:pt-5 sm:mt-8 sm:pt-0">
          <Link to="/sign-in" className="btn-primary w-full py-3.5 text-[15px]">
            Sign in
          </Link>
          <p className="mt-4 text-center text-xs leading-5 text-muted lg:text-left">
            For drivers your organisation has added. No password: we send you a one-time code.
          </p>
        </div>
      </div>
      <InstallBanner placement="top" />
    </AuthLayout>
  );
}
