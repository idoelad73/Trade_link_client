// Mandatory text fields: spaces-only is not a value.
// (The browser's "required" accepts "   ", and a button click does not check it at all.)

/** True when the value is missing, not text, or only spaces. */
export const isBlank = (value) => typeof value !== 'string' || value.trim() === '';

/** US ZIP: exactly 5 digits. */
export const isZip = (value) => typeof value === 'string' && value.length === 5 && [...value].every((c) => c >= '0' && c <= '9');

/** US state: empty (optional) or a 2-letter code. */
export const isStateCode = (value) => {
  const s = String(value ?? '').trim();
  return s === '' || (s.length === 2 && [...s.toUpperCase()].every((c) => c >= 'A' && c <= 'Z'));
};

/** "12 Main St, Brooklyn, NY 11201" from whatever parts exist ('' when none). */
export function formatAddress({ address, city, state, zip } = {}) {
  const clean = (v) => (typeof v === 'string' ? v.trim() : '');
  const stateZip = [clean(state), clean(zip)].filter(Boolean).join(' ');
  return [clean(address), clean(city), stateZip].filter(Boolean).join(', ');
}
