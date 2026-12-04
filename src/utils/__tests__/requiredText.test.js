import { describe, it, expect } from 'vitest';
import { isBlank, isZip, isStateCode, formatAddress } from '../requiredText.js';

describe('requiredText — mandatory fields and addresses', () => {
  it('isBlank: missing, not text, or spaces only', () => {
    for (const v of [undefined, null, '', '   ', '\t\n', 5, {}]) expect(isBlank(v)).toBe(true);
    for (const v of ['a', ' 555 ', '0']) expect(isBlank(v)).toBe(false);
  });

  it('isZip: exactly five digits', () => {
    for (const v of ['10001', '00501']) expect(isZip(v)).toBe(true);
    for (const v of ['', '1000', '100011', '1000a', ' 10001', '10001-1234', undefined, 10001]) expect(isZip(v)).toBe(false);
  });

  it('isStateCode: empty or two letters', () => {
    for (const v of ['', '  ', 'NY', 'ny', undefined, null]) expect(isStateCode(v)).toBe(true);
    for (const v of ['N', 'NYC', 'N1', 'New York']) expect(isStateCode(v)).toBe(false);
  });

  it('formatAddress joins the parts that exist', () => {
    expect(formatAddress({ address: '12 Main St', city: 'Brooklyn', state: 'NY', zip: '11201' })).toBe('12 Main St, Brooklyn, NY 11201');
    expect(formatAddress({ address: '', city: 'Brooklyn', state: 'NY', zip: '11201' })).toBe('Brooklyn, NY 11201');
    expect(formatAddress({ zip: '11201' })).toBe('11201');
    expect(formatAddress({ address: ' 12 Main St ', city: '  ' })).toBe('12 Main St');
    expect(formatAddress({})).toBe('');
    expect(formatAddress()).toBe('');
  });
});
