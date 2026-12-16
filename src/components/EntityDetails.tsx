import type { Entity } from '../types';
import { sentence } from '../utils/reportLabels';
import { statusLabel } from '../utils/statusLabels';
import { Badge } from './ui/Badge';

type Row = [string, string | null | undefined];

function Rows({ rows, breakAll = false, framed = true }: { rows: Row[]; breakAll?: boolean; framed?: boolean }) {
  return (
    <dl className={`divide-y divide-line ${framed ? "rounded-xl border border-line" : ""}`}>
      {rows
        .filter(([, v]) => v)
        .map(([label, value]) => (
          <div key={label} className="flex justify-between gap-4 px-4 py-2.5 text-sm">
            <dt className="text-ink2">{label}</dt>
            <dd className={`min-w-0 text-right font-medium text-ink ${breakAll ? 'break-all' : 'break-words'}`}>{value}</dd>
          </div>
        ))}
    </dl>
  );
}

function png(value?: string | null): string | null {
  if (!value) return null;
  return value.startsWith('data:') || value.startsWith('http') ? value : `data:image/png;base64,${value}`;
}

/** An item on the order: photo, codes and the details the app's Entity screen shows. */
export function EntityDetails({ entity }: { entity: Entity }) {
  const qr = png(entity.tracking_number?.qr_code);
  const barcode = png(entity.tracking_number?.barcode);
  const dims = [entity.length, entity.width, entity.height].every((v) => v != null && v !== '')
    ? `${entity.length} × ${entity.width} × ${entity.height} ${entity.dimensions_unit ?? ''}`.trim()
    : null;
  const rows: Row[] = [
    ['Tracking number', entity.tracking_number?.tracking_number],
    ['SKU', entity.sku],
    ['Type', entity.type ? sentence(entity.type) : null],
    ['Size', dims],
    ['Weight', entity.weight != null && entity.weight !== '' ? `${entity.weight} ${entity.weight_unit ?? ''}`.trim() : null],
  ];
  // System IDs mean nothing at the door; keep them for when dispatch asks, folded away.
  const dispatchRows: Row[] = [
    ['ID', entity.id],
    ['Internal ID', entity.internal_id],
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-start gap-4">
        {entity.photo_url && !/placeholder/i.test(entity.photo_url) && (
          <img src={entity.photo_url} alt="" className="h-20 w-20 shrink-0 rounded-xl border border-line object-cover" />
        )}
        <div className="min-w-0 flex-1">
          <p className="text-lg font-bold text-ink">{entity.name || 'Item'}</p>
          {entity.description && <p className="text-sm text-ink2">{entity.description}</p>}
          {entity.tracking_number?.status_code && (
            <div className="mt-2">
              <Badge>{statusLabel(entity.tracking_number.status_code)}</Badge>
            </div>
          )}
        </div>
      </div>

      {(qr || barcode) && (
        <div className="flex flex-wrap items-center justify-center gap-4 rounded-xl bg-white p-4">
          {qr && <img src={qr} alt="QR code" className="h-32 w-32" />}
          {barcode && <img src={barcode} alt="Barcode" className="h-20 max-w-full" />}
        </div>
      )}

      {rows.some(([, v]) => v) && <Rows rows={rows} />}

      {dispatchRows.some(([, v]) => v) && (
        <details className="group rounded-xl border border-line">
          <summary className="flex min-h-[44px] cursor-pointer list-none items-center justify-between px-4 text-sm font-semibold text-ink2 hover:text-ink [&::-webkit-details-marker]:hidden">
            For dispatch
            <span className="text-xs font-medium group-open:hidden">Show</span>
            <span className="hidden text-xs font-medium group-open:inline">Hide</span>
          </summary>
          <div className="border-t border-line">
            <Rows rows={dispatchRows} breakAll framed={false} />
          </div>
        </details>
      )}
    </div>
  );
}
