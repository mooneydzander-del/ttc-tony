/** Business-local dates and times (America/Los_Angeles), DST-safe. */
import { BUSINESS_TIMEZONE, businessDate } from '../api/validate.ts';

const PARTS = new Intl.DateTimeFormat('en-US', {
  timeZone: BUSINESS_TIMEZONE, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
});

function offsetMs(at: number): number {
  const p = Object.fromEntries(PARTS.formatToParts(new Date(at)).map((x) => [x.type, x.value]));
  return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - Math.floor(at / 1000) * 1000;
}

/** '2027-06-15' + '17:00' in the business timezone -> ISO UTC instant. */
export function localInstant(date: string, time: string): string {
  const [h, m] = time.split(':').map(Number);
  const wall = Date.parse(`${date}T00:00:00Z`) + (h * 60 + m) * 60_000;
  let at = wall - offsetMs(wall);
  at = wall - offsetMs(at);                                  // second pass settles days when clocks change
  return new Date(at).toISOString();
}

export const today = (now = new Date()): string => businessDate(now.toISOString());

/** Calendar arithmetic on YYYY-MM-DD. */
export function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}
export const daysBetween = (from: string, to: string): number => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
export const weekday = (date: string): number => new Date(`${date}T00:00:00Z`).getUTCDay();

/** The whole local day as [start, end). */
export const dayBounds = (date: string): [string, string] => [localInstant(date, '00:00'), localInstant(addDays(date, 1), '00:00')];

export function localTime(iso: string): string {
  return new Intl.DateTimeFormat('en-GB', { timeZone: BUSINESS_TIMEZONE, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(iso));
}
export function formatDate(date: string, lang: 'en' | 'es'): string {
  return new Intl.DateTimeFormat(lang === 'es' ? 'es-US' : 'en-US', { timeZone: 'UTC', weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }).format(new Date(`${date}T00:00:00Z`));
}
export function formatTime(iso: string, lang: 'en' | 'es'): string {
  return new Intl.DateTimeFormat(lang === 'es' ? 'es-US' : 'en-US', { timeZone: BUSINESS_TIMEZONE, hour: 'numeric', minute: '2-digit' }).format(new Date(iso));
}
export function formatMoney(cents: number): string {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: cents % 100 ? 2 : 0 }).format(cents / 100);
}
