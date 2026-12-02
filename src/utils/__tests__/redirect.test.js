import { describe, it, expect } from 'vitest';
import { goToStripe } from '../redirect.js';

// The address comes from an API response. Only Stripe's own hosted pages are
// allowed; anything else is refused before any navigation happens.
describe('goToStripe', () => {
  it.each([
    ['another site',                         'https://evil.example/phish'],
    ['a look-alike host',                    'https://connect.stripe.com.evil.example/x'],
    ['Stripe\'s host as a path',             'https://evil.example/https://connect.stripe.com/'],
    ['plain http',                           'http://connect.stripe.com/setup/c/acct_1/abc'],
    ['a javascript: address',                'javascript:alert(1)'],
    ['a relative address',                   '/dashboard/trade'],
    ['a credentials trick',                  'https://connect.stripe.com@evil.example/x'],
    ['nothing',                              undefined],
    ['not text',                             { href: 'https://connect.stripe.com/x' }],
  ])('refuses %s', (_name, url) => {
    expect(goToStripe(url)).toBe(false);
  });
});
