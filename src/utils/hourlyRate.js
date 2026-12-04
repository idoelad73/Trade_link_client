// The same rule as the server (utils/hourlyRate.js acceptableHourlyRate):
// $1 to $1,000 an hour, dollars and cents. The number fields carry min="1" but
// nothing enforced it — the form is saved by a button, not a browser submit —
// so 0.001 went through and the booking deposit rounded to $0.00.
export const MIN_HOURLY_RATE = 1;
export const MAX_HOURLY_RATE = 1000;

export function rateInRange(value) {
  if (value === '' || value === null || value === undefined) return false;
  const n = Number(value);
  if (!Number.isFinite(n) || n < MIN_HOURLY_RATE || n > MAX_HOURLY_RATE) return false;
  return Math.abs(n * 100 - Math.round(n * 100)) < 1e-6;
}
