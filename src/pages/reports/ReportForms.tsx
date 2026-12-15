import { useRef, useState, type FormEvent } from 'react';
import { Camera, Loader2, Trash2 } from 'lucide-react';
import { ErrorNote } from '../../components/ui/ErrorNote';
import { useApi, useAuth } from '../../contexts/AuthContext';
import { currentPoint } from '../../hooks/useLocation';
import { uploadBase64 } from '../../services/files';
import type { FuelReport, Issue } from '../../types';
import { titleize, underscore } from '../../utils/format';
import { photoToBase64 } from '../../utils/image';
import { ISSUE_CATEGORIES, ISSUE_PRIORITIES } from '../../utils/issues';
import { storage } from '../../utils/storage';

export type ReportKind = 'issue' | 'fuel';

const PHOTO_META: Record<ReportKind, { subject_type: string; type: string }> = {
  issue: { subject_type: 'issue', type: 'issue_photo' },
  fuel: { subject_type: 'fuel-report', type: 'fuel_report_photo' },
};

/** Report photos live on this device only, exactly as the phone app keeps them. */
export function reportPhotos(id: string): string[] {
  return storage.getMap<string[]>(`${id}_photos`) ?? [];
}

type Photo = { preview: string; data: string };

function PhotoPicker({ photos, setPhotos }: { photos: Photo[]; setPhotos: (fn: (p: Photo[]) => Photo[]) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const add = async (files: FileList | null) => {
    if (!files?.length) return;
    try {
      const next = await Promise.all(Array.from(files).map(async (f) => ({ data: await photoToBase64(f), preview: URL.createObjectURL(f) })));
      setPhotos((prev) => [...prev, ...next].slice(0, 6));
    } catch (err) {
      setError((err as Error).message);
    }
  };
  return (
    <div>
      <p className="label">Photos</p>
      <input ref={ref} type="file" accept="image/*" capture="environment" multiple className="hidden" onChange={(e) => add(e.target.files).finally(() => (e.target.value = ''))} />
      <div className="grid grid-cols-4 gap-2">
        {photos.map((p, i) => (
          <div key={i} className="relative aspect-square overflow-hidden rounded-lg border border-line">
            <img src={p.preview} alt={`Photo ${i + 1}`} className="h-full w-full object-cover" />
            <button type="button" aria-label={`Remove photo ${i + 1}`} onClick={() => setPhotos((prev) => prev.filter((_, j) => j !== i))} className="absolute right-1 top-1 rounded bg-black/60 p-1 text-white">
              <Trash2 className="h-3 w-3" />
            </button>
          </div>
        ))}
        {photos.length < 6 && (
          <button type="button" onClick={() => ref.current?.click()} className="flex aspect-square flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed border-line text-[11px] font-semibold text-ink2 hover:border-accent hover:text-accent">
            <Camera className="h-5 w-5" /> Add
          </button>
        )}
      </div>
      {error && <p className="mt-1 text-xs text-bad">{error}</p>}
    </div>
  );
}

function useSave(kind: ReportKind) {
  const api = useApi();
  const { token } = useAuth();
  return async (existingId: string | undefined, body: Record<string, unknown>, photos: Photo[]): Promise<{ id: string; photoError?: string }> => {
    const path = kind === 'issue' ? 'issues' : 'fuel-reports';
    const saved = existingId
      ? await api<{ id: string }>(`${path}/${existingId}`, { method: 'PUT', body })
      : await api<{ id: string }>(path, { method: 'POST', body: { ...body, location: await currentPoint() } });
    const id = saved?.id ?? existingId!;
    if (!photos.length) return { id };
    // As in the app: the report is saved even if a photo upload fails, and the driver is told.
    const urls = reportPhotos(id);
    let failed = 0;
    for (const [i, p] of photos.entries()) {
      try {
        const f = await uploadBase64(token, p.data, { file_name: `${PHOTO_META[kind].type}-${Date.now()}-${i}.jpg`, subject_id: id, ...PHOTO_META[kind] });
        if (f.url) urls.push(f.url);
      } catch {
        failed++;
      }
    }
    storage.setMap(`${id}_photos`, urls);
    return { id, photoError: failed ? `Report saved, but ${failed} photo${failed === 1 ? '' : 's'} failed to upload.` : undefined };
  };
}

export function IssueForm({ initial, onSaved }: { initial?: Issue; onSaved: (id: string, warning?: string) => void }) {
  const { driver } = useAuth();
  const save = useSave('issue');
  const initialType = Object.keys(ISSUE_CATEGORIES).find((t) => underscore(t) === initial?.type) ?? 'Vehicle';
  const [type, setType] = useState(initialType);
  const [category, setCategory] = useState(initial?.category ?? '');
  const [priority, setPriority] = useState(ISSUE_PRIORITIES.find((p) => underscore(p) === initial?.priority) ?? 'Low');
  const [report, setReport] = useState(initial?.report ?? '');
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!category || !report.trim()) {
      setError('Pick a category and describe what happened.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await save(
        initial?.id,
        { driver: driver?.id, type: underscore(type), category, priority: underscore(priority), status: initial?.status ?? 'pending', report: report.trim() },
        photos
      );
      onSaved(res.id, res.photoError);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="issue-type">
            Type
          </label>
          <select
            id="issue-type"
            className="field"
            value={type}
            onChange={(e) => {
              setType(e.target.value);
              setCategory('');
            }}
          >
            {Object.keys(ISSUE_CATEGORIES).map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="issue-category">
            Category
          </label>
          <select id="issue-category" className="field" value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">Choose…</option>
            {ISSUE_CATEGORIES[type].map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </div>
      </div>
      <div>
        <label className="label" htmlFor="issue-priority">
          Priority
        </label>
        <select id="issue-priority" className="field" value={priority} onChange={(e) => setPriority(e.target.value)}>
          {ISSUE_PRIORITIES.map((p) => (
            <option key={p}>{p}</option>
          ))}
        </select>
      </div>
      <div>
        <label className="label" htmlFor="issue-report">
          What happened?
        </label>
        <textarea id="issue-report" className="field min-h-28" value={report} onChange={(e) => setReport(e.target.value)} placeholder="Describe the issue" />
      </div>
      <PhotoPicker photos={photos} setPhotos={setPhotos} />
      {!initial && <p className="text-xs text-muted">Your current location is attached if you allow it.</p>}
      {error && <ErrorNote message={error} />}
      <button type="submit" className="btn-primary w-full py-3" disabled={busy}>
        {busy && <Loader2 className="h-4 w-4 animate-spin" />} {initial ? 'Save changes' : 'Send report'}
      </button>
    </form>
  );
}

export function FuelForm({ initial, onSaved }: { initial?: FuelReport; onSaved: (id: string, warning?: string) => void }) {
  const { driver } = useAuth();
  const save = useSave('fuel');
  const [odometer, setOdometer] = useState(initial?.odometer != null ? String(initial.odometer) : '');
  const [volume, setVolume] = useState(initial?.volume != null ? String(initial.volume) : '');
  const [unit, setUnit] = useState(initial?.metric_unit === 'gal' ? 'gal' : 'L');
  const [amount, setAmount] = useState(initial?.amount != null && initial.amount !== '' ? String(Number(initial.amount) / 100) : '');
  const [currency, setCurrency] = useState(initial?.currency ?? 'KES');
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!odometer || !volume || !amount) {
      setError('Odometer, volume and amount are all needed.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await save(
        initial?.id,
        {
          driver: driver?.id,
          odometer,
          volume,
          metric_unit: unit,
          // Money is stored in minor units, as the phone app sends it.
          amount: String(Math.round(Number(amount) * 100)),
          currency,
          status: initial?.status ?? 'draft',
        },
        photos
      );
      onSaved(res.id, res.photoError);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <div>
        <label className="label" htmlFor="fuel-odometer">
          Odometer
        </label>
        <input id="fuel-odometer" className="field" inputMode="numeric" value={odometer} onChange={(e) => setOdometer(e.target.value.replace(/[^\d.]/g, ''))} placeholder="e.g. 48210" />
      </div>
      <div className="grid grid-cols-[1fr_auto] gap-2">
        <div>
          <label className="label" htmlFor="fuel-volume">
            Volume
          </label>
          <input id="fuel-volume" className="field" inputMode="decimal" value={volume} onChange={(e) => setVolume(e.target.value.replace(/[^\d.]/g, ''))} placeholder="e.g. 40" />
        </div>
        <div>
          <label className="label" htmlFor="fuel-unit">
            Unit
          </label>
          <select id="fuel-unit" className="field" value={unit} onChange={(e) => setUnit(e.target.value)}>
            <option value="L">Litres</option>
            <option value="gal">Gallons</option>
          </select>
        </div>
      </div>
      <div className="grid grid-cols-[1fr_auto] gap-2">
        <div>
          <label className="label" htmlFor="fuel-amount">
            Amount paid
          </label>
          <input id="fuel-amount" className="field" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ''))} placeholder="e.g. 7200" />
        </div>
        <div>
          <label className="label" htmlFor="fuel-currency">
            Currency
          </label>
          <select id="fuel-currency" className="field" value={currency} onChange={(e) => setCurrency(e.target.value)}>
            {['KES', 'UGX', 'TZS', 'USD'].map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </div>
      </div>
      <PhotoPicker photos={photos} setPhotos={setPhotos} />
      {initial?.status && <p className="text-xs text-muted">Status: {titleize(initial.status)}</p>}
      {error && <ErrorNote message={error} />}
      <button type="submit" className="btn-primary w-full py-3" disabled={busy}>
        {busy && <Loader2 className="h-4 w-4 animate-spin" />} {initial ? 'Save changes' : 'Save fuel report'}
      </button>
    </form>
  );
}
