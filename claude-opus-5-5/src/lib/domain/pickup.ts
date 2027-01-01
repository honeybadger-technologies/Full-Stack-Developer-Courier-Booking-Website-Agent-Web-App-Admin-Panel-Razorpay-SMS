export const PICKUP_SLOTS = {
  morning: "Morning (9am–12pm)",
  afternoon: "Afternoon (12pm–4pm)",
  evening: "Evening (4pm–7pm)",
} as const;
export type PickupSlot = keyof typeof PICKUP_SLOTS;

export const MAX_DAYS_AHEAD = 14;

/** Calendar date (YYYY-MM-DD) and hour in India for an instant. */
export function istParts(at: Date): { date: string; hour: number; weekday: number } {
  const ist = new Date(at.getTime() + 330 * 60_000);
  return {
    date: ist.toISOString().slice(0, 10),
    hour: ist.getUTCHours(),
    weekday: ist.getUTCDay(),
  };
}

export function todayIST(now = new Date()): string {
  return istParts(now).date;
}

function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

const isSunday = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay() === 0;

/** Bookable pickup dates: today before the cutoff, otherwise from tomorrow; no Sundays. */
export function pickupDates(now: Date, cutoffHour: number): string[] {
  const { date, hour } = istParts(now);
  const first = hour < cutoffHour ? date : addDays(date, 1);
  const dates: string[] = [];
  for (let i = 0; i < MAX_DAYS_AHEAD; i++) {
    const d = addDays(first, i);
    if (!isSunday(d)) dates.push(d);
  }
  return dates;
}

export function isPickupDateAllowed(date: string, now: Date, cutoffHour: number): boolean {
  return pickupDates(now, cutoffHour).includes(date);
}

export function isServiceablePincode(pincode: string, prefixes: string[]): boolean {
  return /^[1-9]\d{5}$/.test(pincode) && prefixes.some((p) => p && pincode.startsWith(p));
}
