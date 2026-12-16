import { useEffect, useRef, useState, type FormEvent, type RefObject } from 'react';
import { Camera, Loader2, Trash2 } from 'lucide-react';
import { ErrorNote } from '../../components/ui/ErrorNote';
import { FieldError } from '../../components/ui/WarnNote';
import { useApi, useAuth } from '../../contexts/AuthContext';
import { currentPoint } from '../../hooks/useLocation';
import { uploadBase64 } from '../../services/files';
import type { FuelReport, Issue } from '../../types';
import { underscore } from '../../utils/format';
import { photoToBase64 } from '../../utils/image';
import { ISSUE_PRIORITIES, ISSUE_TYPES, LEGACY_PRIORITIES } from '../../utils/issues';
import { reportStatusLabel } from '../../utils/reportLabels';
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
            {/* The whole top corner is the tap area (44 px); the dark chip is only what shows. */}
            <button
              type="button"
              aria-label={`Remove photo ${i + 1}`}
              onClick={() => setPhotos((prev) => prev.filter((_, j) => j !== i))}
              className="absolute right-0 top-0 flex h-11 w-11 items-start justify-end p-1"
            >
              <span className="rounded-md bg-black/70 p-1.5 text-white">
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
            </button>
          </div>
        ))}
        {photos.length < 6 && (
          <button type="button" onClick={() => ref.current?.click()} className="flex aspect-square flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed border-line text-xs font-semibold text-ink2 hover:border-accent hover:text-accent">
            <Camera className="h-5 w-5" aria-hidden="true" /> Add photo
          </button>
        )}
      </div>
      {error && <p className="mt-1.5 text-sm text-bad">{error}</p>}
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

type FieldErrors = Record<string, string>;

/** Moves focus to the first field that needs fixing, so screen readers and keyboards land on it. */
function focusFirst(order: [string, RefObject<HTMLElement | null>][], errors: FieldErrors) {
  const first = order.find(([key]) => errors[key]);
  first?.[1].current?.focus();
}

/** Props that tie an input to its error message for assistive tech. */
function invalidProps(id: string, error?: string) {
  return error ? { 'aria-invalid': true as const, 'aria-describedby': `${id}-error` } : {};
}

function errorClass(error?: string) {
  return error ? ' border-bad focus:ring-bad/50' : '';
}

export function IssueForm({ initial, onSaved, onDirtyChange }: { initial?: Issue; onSaved: (id: string, warning?: string) => void; onDirtyChange?: (dirty: boolean) => void }) {
  const { driver } = useAuth();
  const save = useSave('issue');
  const initialType = ISSUE_TYPES.find((t) => underscore(t.value) === initial?.type)?.value ?? ISSUE_TYPES[0].value;
  const [type, setType] = useState(initialType);
  const [category, setCategory] = useState(initial?.category ?? '');
  // Old reports may carry a priority drivers can no longer pick; keep it selectable when editing.
  const legacy = LEGACY_PRIORITIES.find((p) => underscore(p.value) === initial?.priority);
  const priorities = legacy ? [...ISSUE_PRIORITIES, legacy] : ISSUE_PRIORITIES;
  const [priority, setPriority] = useState(priorities.find((p) => underscore(p.value) === initial?.priority)?.value ?? 'Low');
  const [report, setReport] = useState(initial?.report ?? '');
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const dirty = photos.length > 0 || report !== (initial?.report ?? "") || category !== (initial?.category ?? "");
  useEffect(() => onDirtyChange?.(dirty), [dirty]); // eslint-disable-line react-hooks/exhaustive-deps
  const categoryRef = useRef<HTMLSelectElement>(null);
  const reportRef = useRef<HTMLTextAreaElement>(null);

  const categories = ISSUE_TYPES.find((t) => t.value === type)?.categories ?? [];
  // A category saved by another app that isn't in our list still shows when editing.
  const unknownCategory = category && !categories.some((c) => c.value === category) ? category : null;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const errors: FieldErrors = {};
    if (!category) errors.category = 'Choose what kind of problem it is.';
    if (!report.trim()) errors.report = 'Say what happened, so dispatch can help.';
    setFieldErrors(errors);
    if (Object.keys(errors).length) {
      focusFirst([['category', categoryRef], ['report', reportRef]], errors);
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
    <form onSubmit={submit} className="space-y-4" noValidate>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="issue-type">
            What is it about?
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
            {ISSUE_TYPES.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="issue-category">
            What kind of problem?
          </label>
          <select
            ref={categoryRef}
            id="issue-category"
            className={`field${errorClass(fieldErrors.category)}`}
            value={category}
            onChange={(e) => {
              setCategory(e.target.value);
              setFieldErrors(({ category: _c, ...rest }) => rest);
            }}
            {...invalidProps('issue-category', fieldErrors.category)}
          >
            <option value="">Choose one</option>
            {unknownCategory && <option value={unknownCategory}>{unknownCategory}</option>}
            {categories.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
          <FieldError id="issue-category-error" message={fieldErrors.category} />
        </div>
      </div>
      <div>
        <label className="label" htmlFor="issue-priority">
          How urgent is it?
        </label>
        <select id="issue-priority" className="field" value={priority} onChange={(e) => setPriority(e.target.value)}>
          {priorities.map((p) => (
            <option key={p.value} value={p.value}>
              {p.label}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label className="label" htmlFor="issue-report">
          What happened?
        </label>
        <textarea
          ref={reportRef}
          id="issue-report"
          className={`field min-h-28${errorClass(fieldErrors.report)}`}
          value={report}
          onChange={(e) => {
            setReport(e.target.value);
            if (e.target.value.trim()) setFieldErrors(({ report: _r, ...rest }) => rest);
          }}
          placeholder="For example: flat tyre on Waiyaki Way near the Mall. Waiting for help, the goods are safe."
          {...invalidProps('issue-report', fieldErrors.report)}
        />
        <FieldError id="issue-report-error" message={fieldErrors.report} />
      </div>
      <PhotoPicker photos={photos} setPhotos={setPhotos} />
      {!initial && <p className="text-sm text-ink2">Your current location is sent with the report if you allow it.</p>}
      {error && <ErrorNote message={error} />}
      <button type="submit" className="btn-primary w-full py-3" disabled={busy}>
        {busy && <Loader2 className="h-4 w-4 animate-spin" />} {initial ? 'Save changes' : 'Send report'}
      </button>
    </form>
  );
}

const CURRENCIES = ['KES', 'UGX', 'TZS', 'USD'];

export function FuelForm({ initial, onSaved, onDirtyChange }: { initial?: FuelReport; onSaved: (id: string, warning?: string) => void; onDirtyChange?: (dirty: boolean) => void }) {
  const { driver } = useAuth();
  const save = useSave('fuel');
  const [odometer, setOdometer] = useState(initial?.odometer != null ? String(initial.odometer) : '');
  const [volume, setVolume] = useState(initial?.volume != null ? String(initial.volume) : '');
  const [unit, setUnit] = useState(initial?.metric_unit === 'gal' ? 'gal' : 'L');
  const [amount, setAmount] = useState(initial?.amount != null && initial.amount !== '' ? String(Number(initial.amount) / 100) : '');
  const [currency, setCurrency] = useState(initial?.currency || driver?.currency || 'KES');
  const currencies = CURRENCIES.includes(currency) ? CURRENCIES : [currency, ...CURRENCIES];
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const dirty =
    photos.length > 0 ||
    odometer !== (initial?.odometer != null ? String(initial.odometer) : "") ||
    volume !== (initial?.volume != null ? String(initial.volume) : "") ||
    amount !== (initial?.amount != null && initial.amount !== "" ? String(Number(initial.amount) / 100) : "");
  useEffect(() => onDirtyChange?.(dirty), [dirty]); // eslint-disable-line react-hooks/exhaustive-deps
  const odometerRef = useRef<HTMLInputElement>(null);
  const volumeRef = useRef<HTMLInputElement>(null);
  const amountRef = useRef<HTMLInputElement>(null);

  const positive = (v: string) => v !== '' && Number.isFinite(Number(v)) && Number(v) > 0;
  const clear = (key: string) => setFieldErrors(({ [key]: _x, ...rest }) => rest);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const errors: FieldErrors = {};
    if (!positive(odometer)) errors.odometer = 'Enter the odometer reading in km.';
    if (!positive(volume)) errors.volume = `Enter how much fuel you put in, in ${unit === 'gal' ? 'gallons' : 'litres'}.`;
    if (!positive(amount)) errors.amount = 'Enter what you paid.';
    setFieldErrors(errors);
    if (Object.keys(errors).length) {
      focusFirst([['odometer', odometerRef], ['volume', volumeRef], ['amount', amountRef]], errors);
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
    <form onSubmit={submit} className="space-y-4" noValidate>
      <div>
        <label className="label" htmlFor="fuel-odometer">
          Odometer (km)
        </label>
        <input
          ref={odometerRef}
          id="fuel-odometer"
          className={`field${errorClass(fieldErrors.odometer)}`}
          inputMode="numeric"
          value={odometer}
          onChange={(e) => {
            setOdometer(e.target.value.replace(/[^\d.]/g, ''));
            clear('odometer');
          }}
          placeholder="For example 48210"
          {...invalidProps('fuel-odometer', fieldErrors.odometer)}
        />
        <FieldError id="fuel-odometer-error" message={fieldErrors.odometer} />
      </div>
      <div className="grid grid-cols-[1fr_auto] gap-2">
        <div>
          <label className="label" htmlFor="fuel-volume">
            Fuel added
          </label>
          <input
            ref={volumeRef}
            id="fuel-volume"
            className={`field${errorClass(fieldErrors.volume)}`}
            inputMode="decimal"
            value={volume}
            onChange={(e) => {
              setVolume(e.target.value.replace(/[^\d.]/g, ''));
              clear('volume');
            }}
            placeholder="For example 40"
            {...invalidProps('fuel-volume', fieldErrors.volume)}
          />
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
      <FieldError id="fuel-volume-error" message={fieldErrors.volume} />
      <div className="grid grid-cols-[1fr_auto] gap-2">
        <div>
          <label className="label" htmlFor="fuel-amount">
            Amount paid
          </label>
          <input
            ref={amountRef}
            id="fuel-amount"
            className={`field${errorClass(fieldErrors.amount)}`}
            inputMode="decimal"
            value={amount}
            onChange={(e) => {
              setAmount(e.target.value.replace(/[^\d.]/g, ''));
              clear('amount');
            }}
            placeholder="For example 7200"
            {...invalidProps('fuel-amount', fieldErrors.amount)}
          />
        </div>
        <div>
          <label className="label" htmlFor="fuel-currency">
            Currency
          </label>
          <select id="fuel-currency" className="field" value={currency} onChange={(e) => setCurrency(e.target.value)}>
            {currencies.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </div>
      </div>
      <FieldError id="fuel-amount-error" message={fieldErrors.amount} />
      <PhotoPicker photos={photos} setPhotos={setPhotos} />
      {initial?.status && <p className="text-sm text-ink2">Status: {reportStatusLabel(initial.status)}</p>}
      {error && <ErrorNote message={error} />}
      <button type="submit" className="btn-primary w-full py-3" disabled={busy}>
        {busy && <Loader2 className="h-4 w-4 animate-spin" />} {initial ? 'Save changes' : 'Save fuel report'}
      </button>
    </form>
  );
}
