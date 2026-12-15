import type { Entity } from '../types';
import { titleize } from '../utils/format';
import { Badge } from './ui/Badge';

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
  const rows: [string, string | null | undefined][] = [
    ['ID', entity.id],
    ['Internal ID', entity.internal_id],
    ['Tracking number', entity.tracking_number?.tracking_number],
    ['SKU', entity.sku],
    ['Type', entity.type ? titleize(entity.type) : null],
    ['Dimensions', dims],
    ['Weight', entity.weight != null && entity.weight !== '' ? `${entity.weight} ${entity.weight_unit ?? ''}`.trim() : null],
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
              <Badge>{titleize(entity.tracking_number.status_code)}</Badge>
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

      <dl className="divide-y divide-line rounded-xl border border-line">
        {rows
          .filter(([, v]) => v)
          .map(([label, value]) => (
            <div key={label} className="flex justify-between gap-4 px-4 py-2.5 text-sm">
              <dt className="text-muted">{label}</dt>
              <dd className="min-w-0 break-all text-right font-medium text-ink">{value}</dd>
            </div>
          ))}
      </dl>
    </div>
  );
}
