/** Booking rules. NULL always means "not confirmed by TC Tacos": the server asks Tony instead of guessing. */
import type { Queryable } from '../db/client.ts';
import { getBusinessSettings, type Row } from '../db/tables.ts';

export type Policy = Row<'booking_policy'>;
export interface Rules { policy: Policy; settings: Row<'business_settings'> }

/** Checkout needs some expiry. Used until TC Tacos sets `hold_duration_minutes`. */
export const DEFAULT_HOLD_MINUTES = 60;
/** Only to show an end time when neither the customer nor TC Tacos gave one. Never published as a promise. */
export const FALLBACK_EVENT_MINUTES = 180;

export async function loadRules(tx: Queryable): Promise<Rules> {
  const [policy] = await tx.query<Policy>('select * from app.booking_policy where id');
  return { policy, settings: await getBusinessSettings(tx) };
}
