import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { ApiError, request, type RequestOptions } from '../../services/api';

/** The marketplace extension's driver API: the signed-in rider's own earnings and cash. Amounts are minor units. */
export const MARKETPLACE_BASE = '/api/marketplace/v1';

export type PayScheme = {
  name: string;
  currency: string;
  base_fee: number;
  per_km_fee: number;
  included_km: number;
  extra_pickup_fee: number;
  minimum_fee: number;
  peak_multiplier: number;
  tip_share_percent: number;
  wait_grace_minutes?: number;
  wait_per_minute?: number;
  bonuses?: { deliveries: number; amount: number; period: 'day' | 'week' }[];
  guarantee?: { per_hour: number; windows?: { days?: number[]; start: string; end: string }[] } | null;
};

export type WalletSummary = {
  id: string;
  currency: string;
  balance: number;
  held: number;
  available: number;
  status: string;
  is_frozen: boolean;
};

export type WalletBreakdownLine = {
  code: string;
  label: string;
  amount: number | null;
  signed_amount: number | null;
  direction: 'credit' | 'debit' | 'info';
  detail?: string | null;
};

export type WalletTransaction = {
  id: string;
  type: string;
  direction: 'credit' | 'debit';
  amount: number;
  signed_amount: number;
  balance_after: number | null;
  currency: string;
  description: string | null;
  reference: string | null;
  breakdown?: WalletBreakdownLine[];
  created_at: string | null;
};

export type WithdrawalItem = {
  id: string;
  amount: number;
  currency: string;
  method: string;
  status: string;
  reference: string | null;
  error: string | null;
  paid_at: string | null;
  created_at: string | null;
};

export type WalletData = {
  wallet: WalletSummary | null;
  transactions: WalletTransaction[];
  withdrawals: WithdrawalItem[];
  payout_method: string;
  payout_account: Record<string, string> | null;
  payout_settings: { min_withdrawal: number; withdrawals_enabled: boolean };
};

export type RiderRatingSummary = {
  average: number | null;
  count: number;
};

export type RiderReview = {
  id: string;
  rating: number;
  content: string | null;
  tags: string[];
  customer_name: string;
  order_id: string | null;
  created_at: string | null;
};

export type RiderReviewsData = {
  average: number | null;
  count: number;
  counts: Record<string, number>;
  top_tags: { tag: string; count: number }[];
  reviews: RiderReview[];
};

export type EarningsSummary = {
  currency: string;
  today: { total: number; deliveries: number };
  week: { total: number; deliveries: number };
  unsettled: number;
  pending_payout: number;
  cash_on_hand: number;
  last_payout: { amount: number; paid_at: string | null; reference: string | null } | null;
  settlement_cycle: 'daily' | 'weekly' | 'monthly';
  pay_scheme: PayScheme | null;
  wallet?: WalletSummary | null;
  rating?: RiderRatingSummary;
  payout_method?: string;
  payout_account?: Record<string, string> | null;
  payout_settings?: { min_withdrawal: number; withdrawals_enabled: boolean };
};

export type Earning = {
  id: string;
  kind?: 'delivery' | 'bonus' | 'guarantee';
  label?: string | null;
  order: string | null;
  currency: string;
  distance_m: number;
  pickups: number;
  wait_minutes?: number;
  base: number;
  distance: number;
  extra_pickups: number;
  peak: number;
  wait?: number;
  tip: number;
  top_up: number;
  total: number;
  status: 'available' | 'in_settlement' | 'settled' | 'void';
  earned_at: string | null;
};

export type RiderSettlement = {
  id: string;
  period_start: string | null;
  period_end: string | null;
  deliveries: number;
  earned: number;
  tips: number;
  cash_held: number;
  net: number;
  currency: string;
  status: 'draft' | 'approved' | 'paid';
  paid_at: string | null;
  reference: string | null;
};

export type CashEntry = {
  id: string;
  order: string | null;
  type: 'collected' | 'remitted';
  amount: number;
  currency: string;
  status: 'open' | 'settled';
  notes: string | null;
  mismatch: boolean;
  occurred_at: string | null;
};

export type CashCollectedResult = { collected: number; due: number; mismatch: boolean; cash_on_hand: number; currency: string };

/** Marketplace driver API (`/api/marketplace/v1/driver/...`) with the signed-in driver's token. */
export function useMp() {
  const { token } = useAuth();
  return useCallback(
    <T = any,>(path: string, options: Omit<RequestOptions, 'token' | 'base'> = {}) =>
      request<T>(`driver/${path.replace(/^\/+/, '')}`, { ...options, token, base: MARKETPLACE_BASE }),
    [token]
  );
}

// Whether the rider's organisation runs a marketplace, asked once per sign-in.
const availability = new Map<string, Promise<boolean>>();

function checkAvailability(token: string): Promise<boolean> {
  let pending = availability.get(token);
  if (!pending) {
    pending = request('driver/summary', { token, base: MARKETPLACE_BASE })
      .then(() => true)
      .catch((err) => {
        // 403/404: not a marketplace rider; offline or a server error: ask again next time.
        if (err instanceof ApiError && (err.status === 403 || err.status === 404)) return false;
        availability.delete(token);
        return false;
      });
    availability.set(token, pending);
  }
  return pending;
}

/** True when the earnings and cash screens apply to this rider; false while unknown. */
export function useMarketplaceRider(): boolean {
  const { token } = useAuth();
  const [available, setAvailable] = useState(false);
  useEffect(() => {
    if (!token) {
      setAvailable(false);
      return;
    }
    let live = true;
    checkAvailability(token).then((value) => live && setAvailable(value));
    return () => {
      live = false;
    };
  }, [token]);
  return available;
}
