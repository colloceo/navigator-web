import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { ArrowLeft, Camera, Check, Loader2 } from 'lucide-react';
import { AuthLayout } from '../../components/layout/AuthLayout';
import { CodeInput } from '../../components/ui/CodeInput';
import { ErrorNote } from '../../components/ui/ErrorNote';
import { LoadingSpinner } from '../../components/ui/LoadingSpinner';
import { isEmail, normalizePhone, useAuth } from '../../contexts/AuthContext';
import { ApiError, request } from '../../services/api';
import { uploadBase64 } from '../../services/files';
import type { Driver } from '../../types';
import { titleize } from '../../utils/format';
import { photoToBase64 } from '../../utils/image';

const CODE_LENGTH = 6;

/** What the app tells drivers for each sign-up refusal. */
function signupError(err: unknown): string {
  const status = err instanceof ApiError ? err.status : undefined;
  if (status === 403) return 'Sign-up is turned off for this organisation. Ask your dispatcher to add you.';
  if (status === 409) return 'An account already exists for that phone or email. Sign in instead.';
  if (status === 429) return 'Too many attempts. Wait a few minutes and try again.';
  if (status === 404) return "This server doesn't support driver sign-up yet. Ask your dispatcher to add you.";
  return (err as Error)?.message || 'Something went wrong.';
}

export function CreateAccountPage() {
  const { authConfig, authConfigReady, startSession } = useAuth();
  const navigate = useNavigate();
  const { selfSignup } = authConfig;
  const docs = selfSignup.requiresDocuments ? selfSignup.requiredDocuments : [];

  const [stage, setStage] = useState<'details' | 'verify' | 'pending'>('details');
  const [name, setName] = useState('');
  const [identity, setIdentity] = useState('');
  const [code, setCode] = useState('');
  const [files, setFiles] = useState<Record<string, { data: string; preview: string }>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!authConfigReady) return <LoadingSpinner className="min-h-[100dvh]" />;
  if (!(selfSignup.enabled && selfSignup.method === 'button')) return <Navigate to="/sign-in" replace />;

  const value = identity.trim();
  const idBody = isEmail(value) ? { email: value } : { phone: normalizePhone(value) };
  const idValue = isEmail(value) ? value : normalizePhone(value);

  const requestCode = async (e?: FormEvent) => {
    e?.preventDefault();
    if (!name.trim()) return setError('Enter your full name.');
    if (!isEmail(value) && value.replace(/\D/g, '').length < 8) return setError('Enter your phone number with the country code, or your email.');
    setBusy(true);
    setError(null);
    try {
      await request('drivers/signup/request-code', { method: 'POST', body: { identity: idValue } });
      setStage('verify');
    } catch (err) {
      setError(signupError(err));
    } finally {
      setBusy(false);
    }
  };

  const submit = async (e?: FormEvent) => {
    e?.preventDefault();
    if (code.length !== CODE_LENGTH) return setError(`Enter the ${CODE_LENGTH}-digit code.`);
    const missing = docs.filter((d) => !files[d]);
    if (missing.length) return setError(`Add a photo of: ${missing.map((d) => titleize(d)).join(', ')}.`);
    setBusy(true);
    setError(null);
    try {
      const documents: Record<string, string> = {};
      for (const d of docs) {
        const uploaded = await uploadBase64(null, files[d].data, { file_name: `${d}-${Date.now()}.jpg`, type: `driver_onboard_document_${d}` });
        documents[d] = uploaded.id;
      }
      const driver = await request<Driver>('drivers/signup', {
        method: 'POST',
        body: { identity: idValue, code, name: name.trim(), ...idBody, ...(docs.length ? { documents } : {}) },
      });
      if (driver?.status === 'inactive' || !driver?.token) {
        setStage('pending');
        return;
      }
      startSession(driver);
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setError(signupError(err));
      setCode('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthLayout>
      <div>
        {stage === 'verify' ? (
          <button type="button" onClick={() => setStage('details')} className="-ml-2 inline-flex items-center gap-1.5 rounded-lg px-2 py-2 text-sm text-ink2 hover:text-ink">
            <ArrowLeft className="h-4 w-4" /> Change details
          </button>
        ) : (
          <Link to="/sign-in" className="-ml-2 inline-flex items-center gap-1.5 rounded-lg px-2 py-2 text-sm text-ink2 hover:text-ink">
            <ArrowLeft className="h-4 w-4" /> Back to sign in
          </Link>
        )}

        {stage === 'details' && (
          <form onSubmit={requestCode} className="mt-5 space-y-4 lg:mt-8" noValidate>
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-ink">Create your driver account</h1>
              <p className="mt-1.5 text-sm text-ink2">We'll send a code to check it's you.</p>
            </div>
            <div>
              <label className="label" htmlFor="su-name">
                Full name
              </label>
              <input id="su-name" className="field" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
            </div>
            <div>
              <label className="label" htmlFor="su-identity">
                Phone number or email
              </label>
              <input id="su-identity" className="field" inputMode="email" autoCapitalize="none" spellCheck={false} placeholder="+254 7XX XXX XXX" value={identity} onChange={(e) => setIdentity(e.target.value)} />
            </div>
            {error && <ErrorNote message={error} />}
            <button type="submit" className="btn-primary w-full py-3" disabled={busy}>
              {busy && <Loader2 className="h-4 w-4 animate-spin" />} Send code
            </button>
          </form>
        )}

        {stage === 'verify' && (
          <form onSubmit={submit} className="mt-5 space-y-5 lg:mt-8">
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-ink">Enter your code</h1>
              <p className="mt-1.5 text-sm text-ink2">
                We sent a code to <span className="font-semibold text-ink">{idValue}</span>.
              </p>
            </div>
            <CodeInput length={CODE_LENGTH} value={code} onChange={(v) => setCode(v)} disabled={busy} invalid={!!error} />
            {docs.length > 0 && (
              <div className="space-y-2">
                <p className="label">Documents</p>
                {docs.map((d) => (
                  <DocPicker key={d} name={d} value={files[d]?.preview} onPick={(data, preview) => setFiles((prev) => ({ ...prev, [d]: { data, preview } }))} />
                ))}
              </div>
            )}
            {error && <ErrorNote message={error} />}
            <button type="submit" className="btn-primary w-full py-3" disabled={busy}>
              {busy && <Loader2 className="h-4 w-4 animate-spin" />} Create account
            </button>
            <button type="button" onClick={() => requestCode()} disabled={busy} className="w-full text-center text-sm font-semibold text-accent">
              Send a new code
            </button>
          </form>
        )}

        {stage === 'pending' && (
          <div className="mt-8">
            <Check className="h-10 w-10 text-ok" aria-hidden="true" />
            <h1 className="mt-4 text-2xl font-bold tracking-tight text-ink">Account created</h1>
            <p className="mt-2 text-sm text-ink2">Your organisation needs to approve it before you can sign in. You'll be able to sign in once they do.</p>
            <Link to="/sign-in" className="btn-primary mt-6 w-full py-3">
              Back to sign in
            </Link>
          </div>
        )}
      </div>
    </AuthLayout>
  );
}

function DocPicker({ name, value, onPick }: { name: string; value?: string; onPick: (data: string, preview: string) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(
    () => () => {
      if (value) URL.revokeObjectURL(value);
    },
    [value]
  );
  return (
    <div>
      <input
        ref={ref}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f) return;
          try {
            onPick(await photoToBase64(f), URL.createObjectURL(f));
          } catch (err) {
            setError((err as Error).message);
          }
        }}
      />
      <button type="button" onClick={() => ref.current?.click()} className="flex w-full items-center gap-3 rounded-xl border border-line bg-raised p-3 text-left hover:border-accent">
        {value ? <img src={value} alt="" className="h-12 w-12 rounded-lg object-cover" /> : <Camera className="m-3 h-6 w-6 text-accent" />}
        <span className="flex-1 text-sm font-semibold text-ink">{titleize(name)}</span>
        <span className="text-xs font-semibold text-accent">{value ? 'Retake' : 'Add photo'}</span>
      </button>
      {error && <p className="mt-1 text-xs text-bad">{error}</p>}
    </div>
  );
}
