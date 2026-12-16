import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { ArrowLeft, Camera, Check, Loader2 } from 'lucide-react';
import { AuthLayout } from '../../components/layout/AuthLayout';
import { CodeInput } from '../../components/ui/CodeInput';
import { ErrorNote } from '../../components/ui/ErrorNote';
import { FieldError } from '../../components/ui/WarnNote';
import { LoadingSpinner } from '../../components/ui/LoadingSpinner';
import { isEmail, normalizePhone, useAuth } from '../../contexts/AuthContext';
import { ApiError, request } from '../../services/api';
import { uploadBase64 } from '../../services/files';
import type { Driver } from '../../types';
import { photoToBase64 } from '../../utils/image';
import { documentLabel } from '../../utils/reportLabels';

const CODE_LENGTH = 6;
const RESEND_SECONDS = 30;

/** What the app tells drivers for each sign-up refusal. */
function signupError(err: unknown): string {
  const status = err instanceof ApiError ? err.status : undefined;
  if (status === 403) return 'Sign-up is turned off for this organisation. Ask your dispatcher to add you.';
  if (status === 409) return 'An account already exists for that phone or email. Sign in instead.';
  if (status === 429) return 'Too many attempts. Wait a few minutes and try again.';
  if (status === 404) return "This server doesn't support driver sign-up yet. Ask your dispatcher to add you.";
  return (err as Error)?.message || 'Something went wrong.';
}

/** A refusal that is about the code itself (wrong or expired), not the details or the documents. */
function isCodeError(err: unknown): boolean {
  const status = err instanceof ApiError ? err.status : undefined;
  return (status === 400 || status === 401 || status === 422) && /code|otp|expired|invalid/i.test((err as Error)?.message ?? '');
}

type DetailErrors = { name?: string; identity?: string };

export function CreateAccountPage() {
  const { authConfig, authConfigReady, startSession } = useAuth();
  const navigate = useNavigate();
  const { selfSignup } = authConfig;
  const docs = selfSignup.requiresDocuments ? selfSignup.requiredDocuments : [];
  const allowEmail = authConfig.loginMethods.includes('email');
  const allowPhone = authConfig.loginMethods.includes('phone') || !allowEmail;

  const [stage, setStage] = useState<'details' | 'verify' | 'pending'>('details');
  const [name, setName] = useState('');
  const [identity, setIdentity] = useState('');
  const [code, setCode] = useState('');
  const [files, setFiles] = useState<Record<string, { data: string; preview: string }>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [detailErrors, setDetailErrors] = useState<DetailErrors>({});
  const [codeError, setCodeError] = useState<string | null>(null);
  const [docsError, setDocsError] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const nameRef = useRef<HTMLInputElement>(null);
  const identityRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  if (!authConfigReady) return <LoadingSpinner className="min-h-[100dvh]" />;
  if (!(selfSignup.enabled && selfSignup.method === 'button')) return <Navigate to="/sign-in" replace />;

  const value = identity.trim();
  const idBody = isEmail(value) ? { email: value } : { phone: normalizePhone(value) };
  const idValue = isEmail(value) ? value : normalizePhone(value);

  const identityLabel = allowEmail && allowPhone ? 'Phone number or email' : allowEmail ? 'Email' : 'Phone number';
  const identityPlaceholder = allowEmail && !allowPhone ? 'you@example.com' : '+254 7XX XXX XXX';
  // Phone only: the number pad. Email possible: the email keyboard, which still has digits and +.
  const identityInput = allowPhone && !allowEmail
    ? ({ type: 'tel', inputMode: 'tel', autoComplete: 'tel' } as const)
    : ({ type: 'text', inputMode: 'email', autoComplete: allowPhone ? 'username' : 'email' } as const);

  const checkDetails = (): DetailErrors => {
    const errors: DetailErrors = {};
    if (!name.trim()) errors.name = 'Enter your full name.';
    const looksLikePhone = value.replace(/\D/g, '').length >= 8;
    if (!value) errors.identity = allowEmail && allowPhone ? 'Enter your phone number or your email.' : allowEmail ? 'Enter your email.' : 'Enter your phone number.';
    else if (isEmail(value) ? !allowEmail : !looksLikePhone || !allowPhone)
      errors.identity = allowEmail && allowPhone
        ? 'Enter a phone number with the country code, like +254 712 345 678, or an email.'
        : allowEmail
          ? 'Enter an email, like you@example.com.'
          : 'Enter a phone number with the country code, like +254 712 345 678.';
    return errors;
  };

  const requestCode = async (e?: FormEvent) => {
    e?.preventDefault();
    const errors = checkDetails();
    setDetailErrors(errors);
    if (errors.name || errors.identity) {
      (errors.name ? nameRef : identityRef).current?.focus();
      if (stage !== 'details') setStage('details');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await request('drivers/signup/request-code', { method: 'POST', body: { identity: idValue } });
      setCooldown(RESEND_SECONDS);
      setCodeError(null);
      setStage('verify');
    } catch (err) {
      setError(signupError(err));
    } finally {
      setBusy(false);
    }
  };

  const submit = async (e?: FormEvent) => {
    e?.preventDefault();
    setError(null);
    const codeMissing = code.length !== CODE_LENGTH ? `Enter the ${CODE_LENGTH}-digit code we sent.` : null;
    const missing = docs.filter((d) => !files[d]);
    const docsMissing = missing.length ? `Add a photo of: ${missing.map(documentLabel).join(', ')}.` : null;
    setCodeError(codeMissing);
    setDocsError(docsMissing);
    if (codeMissing || docsMissing) return;
    setBusy(true);
    let uploading = true;
    try {
      const documents: Record<string, string> = {};
      for (const d of docs) {
        const uploaded = await uploadBase64(null, files[d].data, { file_name: `${d}-${Date.now()}.jpg`, type: `driver_onboard_document_${d}` });
        documents[d] = uploaded.id;
      }
      uploading = false;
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
      if (uploading) {
        // The code is still good: keep it, so the driver only has to try the photos again.
        setError(`A document photo didn't upload. Check your signal and try again. ${(err as Error)?.message ?? ''}`.trim());
      } else if (isCodeError(err)) {
        setCodeError('That code is wrong or has expired. Check it, or ask for a new one.');
        setCode('');
      } else {
        setError(signupError(err));
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthLayout>
      <div>
        {stage === 'verify' ? (
          <button type="button" onClick={() => setStage('details')} className="-ml-2 inline-flex min-h-[44px] items-center gap-1.5 rounded-lg px-2 text-sm text-ink2 hover:text-ink">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Change details
          </button>
        ) : (
          <Link to="/sign-in" className="-ml-2 inline-flex min-h-[44px] items-center gap-1.5 rounded-lg px-2 text-sm text-ink2 hover:text-ink">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back to sign in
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
              <input
                ref={nameRef}
                id="su-name"
                className={`field${detailErrors.name ? ' border-bad focus:ring-bad/50' : ''}`}
                autoComplete="name"
                autoCapitalize="words"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (detailErrors.name) setDetailErrors((d) => ({ ...d, name: undefined }));
                }}
                aria-invalid={detailErrors.name ? true : undefined}
                aria-describedby={detailErrors.name ? 'su-name-error' : undefined}
                autoFocus
              />
              <FieldError id="su-name-error" message={detailErrors.name} />
            </div>
            <div>
              <label className="label" htmlFor="su-identity">
                {identityLabel}
              </label>
              <input
                ref={identityRef}
                id="su-identity"
                className={`field${detailErrors.identity ? ' border-bad focus:ring-bad/50' : ''}`}
                {...identityInput}
                autoCapitalize="none"
                spellCheck={false}
                placeholder={identityPlaceholder}
                value={identity}
                onChange={(e) => {
                  setIdentity(e.target.value);
                  if (detailErrors.identity) setDetailErrors((d) => ({ ...d, identity: undefined }));
                }}
                aria-invalid={detailErrors.identity ? true : undefined}
                aria-describedby={detailErrors.identity ? 'su-identity-error' : undefined}
              />
              <FieldError id="su-identity-error" message={detailErrors.identity} />
            </div>
            {error && <ErrorNote message={error} />}
            <button type="submit" className="btn-primary w-full py-3" disabled={busy}>
              {busy && <Loader2 className="h-4 w-4 animate-spin" />} Send code
            </button>
          </form>
        )}

        {stage === 'verify' && (
          <form onSubmit={submit} className="mt-5 space-y-5 lg:mt-8" noValidate>
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-ink">Enter your code</h1>
              <p className="mt-1.5 text-sm text-ink2">
                We sent a code to <span className="font-semibold text-ink">{idValue}</span>.
              </p>
            </div>
            <div>
              <CodeInput
                length={CODE_LENGTH}
                value={code}
                onChange={(v) => {
                  setCode(v);
                  if (codeError) setCodeError(null);
                }}
                disabled={busy}
                invalid={!!codeError}
              />
              <div aria-live="polite">
                <FieldError id="su-code-error" message={codeError} />
              </div>
            </div>
            {docs.length > 0 && (
              <div className="space-y-2">
                <p className="label">Documents</p>
                {docs.map((d) => (
                  <DocPicker
                    key={d}
                    name={d}
                    value={files[d]?.preview}
                    missing={!!docsError && !files[d]}
                    onPick={(data, preview) => {
                      setFiles((prev) => ({ ...prev, [d]: { data, preview } }));
                      setDocsError(null);
                    }}
                  />
                ))}
                <div aria-live="polite">
                  <FieldError id="su-docs-error" message={docsError} />
                </div>
              </div>
            )}
            {error && <ErrorNote message={error} />}
            <button type="submit" className="btn-primary w-full py-3" disabled={busy}>
              {busy && <Loader2 className="h-4 w-4 animate-spin" />} Create account
            </button>
            <p className="text-center text-sm text-ink2">
              {cooldown > 0 ? (
                <>Didn't get it? Ask again in {cooldown}s.</>
              ) : (
                <button type="button" onClick={() => requestCode()} disabled={busy} className="min-h-[44px] px-2 font-semibold text-accent">
                  Send a new code
                </button>
              )}
            </p>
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

function DocPicker({ name, value, missing, onPick }: { name: string; value?: string; missing?: boolean; onPick: (data: string, preview: string) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(
    () => () => {
      if (value) URL.revokeObjectURL(value);
    },
    [value]
  );
  const label = documentLabel(name);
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
          setError(null);
          try {
            onPick(await photoToBase64(f), URL.createObjectURL(f));
          } catch (err) {
            setError((err as Error).message);
          }
        }}
      />
      <button
        type="button"
        onClick={() => ref.current?.click()}
        aria-label={`${value ? 'Retake' : 'Add'} photo: ${label}`}
        className={`flex w-full items-center gap-3 rounded-xl border bg-raised p-3 text-left hover:border-accent ${missing ? 'border-bad' : 'border-line'}`}
      >
        {value ? <img src={value} alt="" className="h-12 w-12 rounded-lg object-cover" /> : <Camera className="m-3 h-6 w-6 text-accent" aria-hidden="true" />}
        <span className="flex-1 text-sm font-semibold text-ink">{label}</span>
        <span className="text-xs font-semibold text-accent">{value ? 'Retake' : 'Add photo'}</span>
      </button>
      {error && <p className="mt-1.5 text-sm text-bad">{error}</p>}
    </div>
  );
}
