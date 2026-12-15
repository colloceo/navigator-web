import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { CodeInput } from '../../components/ui/CodeInput';
import { ErrorNote } from '../../components/ui/ErrorNote';
import { isEmail, useAuth, type OtpChannel } from '../../contexts/AuthContext';
import { AuthLayout } from '../../components/layout/AuthLayout';

const CODE_LENGTH = 6;
const RESEND_SECONDS = 30;

function looksLikePhone(value: string): boolean {
  if (!/^\+?[\d\s()-]+$/.test(value.trim())) return false;
  const digits = value.replace(/\D/g, '');
  return digits.length >= 7 && digits.length <= 15;
}

export function SignInPage() {
  const { authConfig, requestCode, verifyCode } = useAuth();
  const navigate = useNavigate();
  const allowEmail = authConfig.loginMethods.includes('email');
  const allowPhone = authConfig.loginMethods.includes('phone');

  const [identity, setIdentity] = useState('');
  const [channel, setChannel] = useState<OtpChannel | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const [lastTried, setLastTried] = useState<string | null>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const label = allowEmail && allowPhone ? 'Phone number or email' : allowEmail ? 'Email' : 'Phone number';
  const placeholder = allowEmail && !allowPhone ? 'you@example.com' : '+254 7XX XXX XXX';

  const send = async (e?: FormEvent) => {
    e?.preventDefault();
    const value = identity.trim();
    const valid = (allowEmail && isEmail(value)) || (allowPhone && looksLikePhone(value));
    if (!valid) {
      setError(allowPhone && !allowEmail ? 'Enter your phone number with the country code, e.g. +254…' : `Enter a valid ${label.toLowerCase()}.`);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      setChannel(await requestCode(value));
      setCode('');
      setLastTried(null);
      setCooldown(RESEND_SECONDS);
    } catch (err) {
      setError((err as Error).message || 'Could not send a code.');
    } finally {
      setBusy(false);
    }
  };

  const verify = async (value: string) => {
    if (busy || value.length !== CODE_LENGTH || value === lastTried) return;
    setLastTried(value);
    setBusy(true);
    setError(null);
    try {
      await verifyCode(identity, value);
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setError((err as Error).message || 'That code did not work.');
      setCode('');
    } finally {
      setBusy(false);
    }
  };

  const onCodeChange = (value: string) => {
    setCode(value);
    if (error) setError(null);
    if (value.length < CODE_LENGTH) setLastTried(null);
    if (value.length === CODE_LENGTH) void verify(value);
  };

  return (
    <AuthLayout>
      <div>
        {channel ? (
          <button type="button" onClick={() => setChannel(null)} className="-ml-2 inline-flex items-center gap-1.5 rounded-lg px-2 py-2 text-sm text-ink2 hover:text-ink">
            <ArrowLeft className="h-4 w-4" /> Change {isEmail(identity) ? 'email' : 'number'}
          </button>
        ) : (
          <Link to="/welcome" className="-ml-2 inline-flex items-center gap-1.5 rounded-lg px-2 py-2 text-sm text-ink2 hover:text-ink">
            <ArrowLeft className="h-4 w-4" /> Back
          </Link>
        )}

        <img src="/brand/icon-192.png" alt="" className="mt-6 h-12 w-12 rounded-xl lg:hidden" />

        {!channel ? (
          <form onSubmit={send} className="mt-5 lg:mt-8" noValidate>
            <h1 className="text-2xl font-bold tracking-tight text-ink">Sign in</h1>
            <p className="mt-1.5 text-sm text-ink2">We'll send you a {CODE_LENGTH}-digit code. Use the {label.toLowerCase()} your organisation has on file.</p>
            <label htmlFor="identity" className="label mt-7">
              {label}
            </label>
            <input
              id="identity"
              className="field"
              type={allowEmail && !allowPhone ? 'email' : 'text'}
              inputMode={allowEmail ? 'email' : 'tel'}
              autoComplete={allowEmail && !allowPhone ? 'email' : 'tel'}
              autoCapitalize="none"
              spellCheck={false}
              placeholder={placeholder}
              value={identity}
              onChange={(e) => setIdentity(e.target.value)}
              autoFocus
            />
            {error && (
              <div className="mt-4">
                <ErrorNote message={error} />
              </div>
            )}
            <button type="submit" disabled={busy || !identity.trim()} className="btn-primary mt-6 w-full py-3">
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              {busy ? 'Sending code…' : 'Send code'}
            </button>
            {authConfig.selfSignup.enabled && authConfig.selfSignup.method === 'button' && (
              <p className="mt-5 text-center text-sm text-ink2">
                New driver?{' '}
                <Link to="/create-account" className="font-semibold text-accent">
                  Create an account
                </Link>
              </p>
            )}
          </form>
        ) : (
          <div className="mt-5 lg:mt-8">
            <h1 className="text-2xl font-bold tracking-tight text-ink">Enter your code</h1>
            <p className="mt-1.5 text-sm text-ink2">
              {/* The server picks the channel (SMS, falling back to email), so say what it actually used. */}
              {channel === 'email' ? 'We emailed a code' : 'We texted a code'} to <span className="font-semibold text-ink">{identity.trim()}</span>.
            </p>
            <div className="mt-7">
              <CodeInput length={CODE_LENGTH} value={code} onChange={onCodeChange} disabled={busy} invalid={!!error} />
            </div>
            {error && (
              <div className="mt-4">
                <ErrorNote message={error} />
              </div>
            )}
            <button type="button" onClick={() => verify(code)} disabled={busy || code.length !== CODE_LENGTH} className="btn-primary mt-6 w-full py-3">
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              {busy ? 'Checking…' : 'Verify and sign in'}
            </button>
            <p className="mt-5 text-center text-sm text-ink2">
              {cooldown > 0 ? (
                <>Didn't get it? You can ask again in {cooldown}s.</>
              ) : (
                <button type="button" onClick={() => send()} disabled={busy} className="font-semibold text-accent">
                  Send a new code
                </button>
              )}
            </p>
          </div>
        )}
      </div>
    </AuthLayout>
  );
}
