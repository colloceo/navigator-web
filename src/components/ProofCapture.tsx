import { useEffect, useRef, useState } from 'react';
import { Camera, CloudOff, Loader2, QrCode, RotateCcw, Signature, Trash2 } from 'lucide-react';
import { useApi } from '../contexts/AuthContext';
import type { Activity } from '../types';
import { photoToBase64, stripDataUrl } from '../utils/image';
import { SignaturePad, type SignaturePadHandle } from './SignaturePad';
import { ErrorNote } from './ui/ErrorNote';

type Method = 'photo' | 'signature' | 'scan';

/** Whether the browser thinks it has a connection. */
function useOnline() {
  const [online, setOnline] = useState(() => navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);
  return online;
}

export function proofMethodOf(activity: Activity): Method {
  const value = String(activity.pod_method ?? '').toLowerCase();
  if (value === 'photo') return 'photo';
  if (value === 'signature') return 'signature';
  return 'scan';
}

const TITLES: Record<Method, { icon: typeof Camera; text: string }> = {
  photo: { icon: Camera, text: 'Take a photo of the delivered items.' },
  signature: { icon: Signature, text: 'Ask the recipient to sign below.' },
  scan: { icon: QrCode, text: "Enter the code printed on the parcel's label." },
};

/**
 * Captures proof of delivery and hands back the proof id. Proof goes to the server
 * before the status change, so an order is never marked delivered without it.
 */
export function ProofCapture({ orderId, activity, onCaptured }: { orderId: string; activity: Activity; onCaptured: (proofId: string | undefined) => void }) {
  const api = useApi();
  const method = proofMethodOf(activity);
  const [photos, setPhotos] = useState<{ preview: string; data: string }[]>([]);
  const [code, setCode] = useState('');
  const [signatureEmpty, setSignatureEmpty] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const padRef = useRef<SignaturePadHandle>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const { icon: Icon, text } = TITLES[method];
  const online = useOnline();

  const addPhotos = async (files: FileList | null) => {
    if (!files?.length) return;
    setError(null);
    try {
      const next = await Promise.all(
        Array.from(files).map(async (file) => {
          const data = await photoToBase64(file);
          return { data, preview: `data:image/jpeg;base64,${data}` };
        })
      );
      setPhotos((prev) => [...prev, ...next].slice(0, 6));
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const ready = method === 'photo' ? photos.length > 0 : method === 'signature' ? !signatureEmpty : code.trim().length > 0;

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      let result: { id?: string } | null = null;
      if (method === 'photo') {
        result = await api(`orders/${orderId}/capture-photo`, { method: 'POST', body: { photos: photos.map((p) => p.data) } });
      } else if (method === 'signature') {
        const png = padRef.current?.toPng();
        if (!png) throw new Error('Add a signature first.');
        result = await api(`orders/${orderId}/capture-signature`, { method: 'POST', body: { signature: stripDataUrl(png), remarks: 'Captured in Silica Drive web' } });
      } else {
        result = await api(`orders/${orderId}/capture-qr`, { method: 'POST', body: { code: code.trim() } });
      }
      onCaptured(result?.id);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      {!online && (
        <p role="status" className="flex items-start gap-2 rounded-lg bg-warn/10 px-3 py-2 text-sm font-semibold text-warn">
          <CloudOff className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          Proof needs signal to send. Photos and signatures are not saved for later, so wait for signal before you finish this step.
        </p>
      )}
      <div className="flex items-center gap-3 rounded-xl bg-accent/10 p-3 text-sm text-ink">
        <Icon className="h-5 w-5 shrink-0 text-accent" />
        <span>
          <span className="font-semibold">{activity._resolved_status ?? activity.status ?? 'This step'}</span> needs proof. {text}
        </span>
      </div>

      {method === 'photo' && (
        <div>
          <input ref={fileRef} type="file" accept="image/*" capture="environment" multiple className="hidden" onChange={(e) => addPhotos(e.target.files).finally(() => (e.target.value = ''))} />
          <div className="grid grid-cols-3 gap-2">
            {photos.map((p, i) => (
              <div key={i} className="relative aspect-square overflow-hidden rounded-lg border border-line">
                <img src={p.preview} alt={`Proof photo ${i + 1}`} className="h-full w-full object-cover" />
                <button
                  type="button"
                  aria-label={`Remove photo ${i + 1}`}
                  onClick={() => setPhotos((prev) => prev.filter((_, j) => j !== i))}
                  className="absolute right-1 top-1 rounded-md bg-black/60 p-1 text-white"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
            {photos.length < 6 && (
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="flex aspect-square flex-col items-center justify-center gap-1.5 rounded-lg border-2 border-dashed border-line text-xs font-semibold text-ink2 hover:border-accent hover:text-accent"
              >
                <Camera className="h-6 w-6" />
                {photos.length ? 'Add another' : 'Take photo'}
              </button>
            )}
          </div>
        </div>
      )}

      {method === 'signature' && (
        <div>
          <SignaturePad ref={padRef} onChange={setSignatureEmpty} />
          <button type="button" onClick={() => padRef.current?.clear()} className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-ink2 hover:text-ink">
            <RotateCcw className="h-3.5 w-3.5" /> Clear
          </button>
        </div>
      )}

      {method === 'scan' && (
        <div>
          <label htmlFor="proof-code" className="label">
            Parcel code
          </label>
          <input id="proof-code" className="field font-mono" value={code} onChange={(e) => setCode(e.target.value)} autoCapitalize="characters" spellCheck={false} placeholder="e.g. SLC-8K2M4" />
          <p className="mt-1.5 text-xs text-muted">Scanning with the camera needs the phone app; here you type the code.</p>
        </div>
      )}

      {error && <ErrorNote message={error} />}

      <button type="button" className="btn-primary w-full py-3" disabled={!ready || busy} onClick={submit}>
        {busy && <Loader2 className="h-4 w-4 animate-spin" />}
        {busy ? 'Saving proof…' : 'Save proof and continue'}
      </button>
    </div>
  );
}
