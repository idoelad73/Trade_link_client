import { describe, it, expect } from 'vitest';
import { rateInRange } from '../hourlyRate.js';

// The hourly rate is stored as a whole number of dollars (Int32). The forms
// refuse cents instead of letting the server round or reject them.
describe('rateInRange — $1 to $1,000, whole dollars', () => {
  it.each([1, '1', 5, '62', 1000, '1000'])('%s is accepted', (v) => expect(rateInRange(v)).toBe(true));
  it.each([0, '0', 0.5, '62.50', 62.5, 99.99, 0.001, 1001, '1000.5', -5, '', null, undefined, 'abc'])('%s is refused', (v) => expect(rateInRange(v)).toBe(false));
});
