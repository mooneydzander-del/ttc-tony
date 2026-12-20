/**
 * Durable events. Every state change writes an event in the SAME
 * transaction (outbox pattern), so an event exists exactly when the
 * change does. `idempotency_key` makes a repeated emit a no-op.
 *
 * Payloads hold ids and amounts only. Never names, contact details,
 * addresses or message text: events may be delivered to n8n.
 */
import type { Queryable } from '../db/client.ts';
import type { Row } from '../db/tables.ts';

export const EVENT_TYPES = [
  'request.received', 'request.closed', 'quote.sent', 'quote.accepted', 'quote.declined', 'contract.signed',
  'payment.succeeded', 'payment.failed', 'payment.refunded', 'booking.created', 'booking.confirmed', 'booking.attention',
  'booking.rescheduled', 'booking.cancelled', 'booking.completed', 'message.received', 'message.sent', 'commission.earned', 'commission.reversed', 'commission.payout_recorded', 'commission.payout_failed', 'commission.payout_voided',
] as const;
export type EventType = (typeof EVENT_TYPES)[number];
export type AutomationEvent = Row<'automation_events'>;

export async function emit(tx: Queryable, type: EventType, aggregate: string, id: string, payload: Record<string, string | number | boolean | null> = {}, key = `${type}:${id}`): Promise<void> {
  await tx.query(
    `insert into app.automation_events (event_type, aggregate_type, aggregate_id, payload, idempotency_key)
     values ($1, $2, $3, $4::jsonb, $5) on conflict (idempotency_key) do nothing`,
    [type, aggregate, id, JSON.stringify(payload), key]);
}
