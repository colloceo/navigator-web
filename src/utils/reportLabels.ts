import { underscore } from './format';
import { ISSUE_PRIORITIES, ISSUE_TYPES, LEGACY_PRIORITIES } from './issues';
import type { Tone } from './orderStatus';

/** "in_progress" → "In progress": the fallback for any code without a plain-word label. */
export function sentence(value?: string | null): string {
  if (!value) return '';
  const words = value.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** Issue type as stored (`vehicle`, `payload_cargo`) → what the driver reads. */
export function issueTypeLabel(stored?: string | null): string {
  if (!stored) return '';
  return ISSUE_TYPES.find((t) => underscore(t.value) === stored)?.label ?? sentence(stored);
}

/** Issue category as stored (the phone app's wording) → what the driver reads. */
export function issueCategoryLabel(stored?: string | null): string {
  if (!stored) return '';
  for (const t of ISSUE_TYPES) {
    const hit = t.categories.find((c) => c.value === stored);
    if (hit) return hit.label;
  }
  return sentence(stored);
}

/** Priority as stored (`low`, `critical`, `scheduled_maintenance`) → what the driver reads. */
export function priorityLabel(stored?: string | null): string {
  if (!stored) return '';
  return [...ISSUE_PRIORITIES, ...LEGACY_PRIORITIES].find((p) => underscore(p.value) === stored)?.label ?? sentence(stored);
}

/** One colour per priority, used by the list and the detail page alike. */
export function priorityTone(stored?: string | null): Tone {
  if (stored === 'critical' || stored === 'high') return 'bad';
  if (stored === 'medium') return 'warn';
  return 'muted';
}

const REPORT_STATUS: Record<string, string> = {
  pending: 'Waiting for review',
  draft: 'Draft',
  submitted: 'Sent',
  in_progress: 'Being looked at',
  investigating: 'Being looked at',
  backlogged: 'Waiting for review',
  approved: 'Approved',
  rejected: 'Not approved',
  declined: 'Not approved',
  resolved: 'Resolved',
  fixed: 'Resolved',
  closed: 'Closed',
  canceled: 'Cancelled',
  cancelled: 'Cancelled',
};

/** Where an issue or fuel report stands, in plain words. */
export function reportStatusLabel(stored?: string | null): string {
  if (!stored) return '';
  return REPORT_STATUS[stored.toLowerCase()] ?? sentence(stored);
}

const DOCUMENTS: Record<string, string> = {
  drivers_license: 'Driving licence',
  driver_license: 'Driving licence',
  driving_license: 'Driving licence',
  drivers_licence: 'Driving licence',
  license: 'Driving licence',
  licence: 'Driving licence',
  national_id: 'National ID card',
  id_card: 'ID card',
  identity_card: 'ID card',
  passport: 'Passport',
  psv_badge: 'PSV badge',
  good_conduct: 'Certificate of good conduct',
  certificate_of_good_conduct: 'Certificate of good conduct',
  insurance: 'Insurance certificate',
  vehicle_insurance: 'Insurance certificate',
  logbook: 'Vehicle logbook',
  vehicle_logbook: 'Vehicle logbook',
  kra_pin: 'KRA PIN certificate',
  profile_photo: 'Photo of yourself',
  selfie: 'Photo of yourself',
};

/** A sign-up document's key (`drivers_license`) → its everyday name. */
export function documentLabel(key: string): string {
  return DOCUMENTS[underscore(key)] ?? sentence(key);
}
