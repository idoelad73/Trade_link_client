import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, waitFor, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { server } from '../../../test/server.js';
import { API } from '../../../test/mocks/handlers.js';
import { renderWithProviders, setLang } from '../../../test/utils.jsx';

/**
 * O10 — a mandatory field made of spaces only passed the browser's "required"
 * check and was saved as a blank (the other side then saw an empty phone or
 * address). Both sign-up forms now refuse it, and send text without the
 * spaces around it.
 */

vi.mock('../../../components/Navbar', () => ({ default: () => null }));
const navigateSpy = vi.fn();
vi.mock('react-router-dom', async (orig) => ({ ...(await orig()), useNavigate: () => navigateSpy }));

const { default: TradeRegister }      = await import('../TradeRegister.jsx');
const { default: ContractorRegister } = await import('../ContractorRegister.jsx');

// Two long forms typed in full: allow for a busy machine
vi.setConfig({ testTimeout: 30000 });

const form = () => document.querySelector('form');
beforeEach(() => { navigateSpy.mockReset(); setLang('en'); });

// ── Trade pro ─────────────────────────────────────────────────────────────────
function captureTrade() {
  const seen = { calls: 0, fields: null };
  server.use(
    http.get(`${API}/address/autocomplete`, () => HttpResponse.json({ features: [] })),
    http.post(`${API}/auth/register/trade`, async ({ request }) => {
      seen.calls += 1;
      seen.fields = Object.fromEntries((await request.formData()).entries());
      return HttpResponse.json({ token: 'tok', user: { _id: 't1', fullName: 'John Smith', type: 'trade' } }, { status: 201 });
    }),
  );
  return seen;
}

async function fillTrade(user, { fullName = 'John Smith', phone = '5550100' } = {}) {
  await user.type(screen.getByPlaceholderText('John Smith'), fullName);
  const emails = screen.getAllByPlaceholderText('you@example.com');
  await user.type(emails[0], 'john@smith.test');
  await user.type(emails[1], 'john@smith.test');
  await user.type(screen.getByPlaceholderText('+1 (555) 000-0000'), phone);
  const pwds = document.querySelectorAll('input[type="password"]');
  await user.type(pwds[0], 'Passw0rd!');
  await user.type(pwds[1], 'Passw0rd!');
  const [trade, workType] = screen.getAllByRole('combobox');
  await user.selectOptions(trade, 'Electrician');
  await user.selectOptions(workType, 'self_employed');
  await user.type(screen.getByPlaceholderText('10001'), '10001');
  await user.type(screen.getByPlaceholderText('0'), '50');   // the hourly rate (whole dollars)
  for (const box of screen.getAllByRole('checkbox')) await user.click(box);   // Stripe agreement + Terms of Use
}

describe('O10 — trade sign-up', () => {
  it.each([
    ['phone',     { phone: '   ' },    'Please enter your phone number.'],
    ['full name', { fullName: '   ' }, 'Please enter your full name.'],
  ])('a %s made of spaces is refused; nothing is sent', async (_what, values, message) => {
    const seen = captureTrade();
    const user = userEvent.setup({ delay: null });
    renderWithProviders(<TradeRegister />);
    await fillTrade(user, values);

    fireEvent.submit(form());

    expect(await screen.findByText(message)).toBeInTheDocument();
    await new Promise((r) => setTimeout(r, 50));
    expect(seen.calls).toBe(0);
  });

  it('name and phone are sent without the spaces around them; the password is sent as typed', async () => {
    const seen = captureTrade();
    const user = userEvent.setup({ delay: null });
    renderWithProviders(<TradeRegister />);
    await fillTrade(user, { fullName: '  John Smith ', phone: ' 5550100  ' });

    fireEvent.submit(form());

    await waitFor(() => expect(seen.calls).toBe(1));
    expect(seen.fields).toMatchObject({ fullName: 'John Smith', phone: '5550100', password: 'Passw0rd!', zip: '10001' });
    expect(seen.fields.termsVersion).toBeTruthy();
  });
});

// ── Contractor ────────────────────────────────────────────────────────────────
function captureContractor() {
  const seen = { calls: 0, body: null };
  server.use(
    http.get(`${API}/address/autocomplete`, () => HttpResponse.json({ results: [] })),
    http.post(`${API}/auth/register/contractor`, async ({ request }) => {
      seen.calls += 1;
      seen.body = await request.json();
      return HttpResponse.json({ token: 'tok', user: { _id: 'c1', companyName: 'Smith Construction LLC', type: 'contractor' } }, { status: 201 });
    }),
  );
  return seen;
}

async function fillContractor(user, { companyName = 'Smith Construction LLC', phone = '5550100', address = '1 Main St, New York, NY' } = {}) {
  await user.type(screen.getByPlaceholderText('Smith Construction LLC'), companyName);
  await user.type(screen.getByPlaceholderText('+1 (555) 000-0000'), phone);
  await user.type(screen.getByPlaceholderText('123 Main St, New York, NY 10001'), address);
  const emails = screen.getAllByPlaceholderText('you@company.com');
  await user.type(emails[0], 'owner@smith.test');
  await user.type(emails[1], 'owner@smith.test');
  const pwds = document.querySelectorAll('input[type="password"]');
  await user.type(pwds[0], 'Passw0rd!');
  await user.type(pwds[1], 'Passw0rd!');
  await user.click(screen.getByRole('button', { name: /Residential Construction/i }));
  await user.click(screen.getByRole('checkbox'));                                 // Terms of Use
}

describe('O10 — contractor sign-up', () => {
  it.each([
    ['company name',   { companyName: '   ' }, 'Please enter your company name.'],
    ['phone',          { phone: '   ' },       'Please enter your phone number.'],
    ['office address', { address: '   ' },     'Please enter your office address.'],
  ])('a %s made of spaces is refused; nothing is sent', async (_what, values, message) => {
    const seen = captureContractor();
    const user = userEvent.setup({ delay: null });
    renderWithProviders(<ContractorRegister />);
    await fillContractor(user, values);

    fireEvent.submit(form());

    expect(await screen.findByText(message)).toBeInTheDocument();
    await new Promise((r) => setTimeout(r, 50));
    expect(seen.calls).toBe(0);
  });

  it('company, phone and address are sent without the spaces around them', async () => {
    const seen = captureContractor();
    const user = userEvent.setup({ delay: null });
    renderWithProviders(<ContractorRegister />);
    await fillContractor(user, { companyName: ' Smith Construction LLC ', phone: ' 5550100 ', address: ' 1 Main St, New York, NY ' });

    fireEvent.submit(form());

    await waitFor(() => expect(seen.calls).toBe(1));
    expect(seen.body).toMatchObject({ companyName: 'Smith Construction LLC', phone: '5550100', address: '1 Main St, New York, NY' });
    expect(seen.body.termsVersion).toBeTruthy();
  });
});
