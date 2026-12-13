import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { screen, waitFor, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { server } from '../../../test/server.js';
import { API } from '../../../test/mocks/handlers.js';
import { renderWithProviders } from '../../../test/utils.jsx';
import { swalFire, swalCall } from '../../../test/mocks/swal.js';

/**
 * Trade sign-up form:
 *   N17 — picking an address suggestion switched Location Sharing on by itself
 *         and sent the suggestion's map point as if it were the user's GPS;
 *   N20 — when the server could not find the address, nobody was told;
 *   N21 — an hourly rate under $1 was sent to the server.
 * These drive the real form and look at what reaches the register endpoint.
 */

vi.mock('../../../components/Navbar', () => ({ default: () => null }));
const navigateSpy = vi.fn();
vi.mock('react-router-dom', async (orig) => ({ ...(await orig()), useNavigate: () => navigateSpy }));

const { default: TradeRegister } = await import('../TradeRegister.jsx');

const SUGGESTION = {
  type: 'Feature',
  geometry: { type: 'Point', coordinates: [-73.9897, 40.7411] },
  properties: { housenumber: '175', street: 'Fifth Avenue', city: 'New York', state: 'New York', postcode: '10010' },
};

function captureRegister(answer = {}) {
  const seen = { calls: 0, fields: null };
  server.use(
    http.get(`${API}/address/autocomplete`, () => HttpResponse.json({ features: [SUGGESTION] })),
    http.post(`${API}/auth/register/trade`, async ({ request }) => {
      seen.calls += 1;
      seen.fields = Object.fromEntries((await request.formData()).entries());
      return HttpResponse.json(
        { token: 'tok', user: { _id: 't1', fullName: 'John Smith', type: 'trade' }, ...answer },
        { status: 201 },
      );
    }),
  );
  return seen;
}

const addressInput = () => screen.getByPlaceholderText('123 Main St');
const rateInput    = () => screen.getByPlaceholderText('0');   // whole dollars since the rate became an Int32
const zipInput     = () => screen.getByPlaceholderText('10001');
const sharingSwitch = () => screen.getByRole('button', { name: /allow location sharing/i });
const form = () => document.querySelector('form');

/** Everything except the address and the rate. */
async function fillTheRest(user) {
  await user.type(screen.getByPlaceholderText('John Smith'), 'John Smith');
  const emails = screen.getAllByPlaceholderText('you@example.com');
  await user.type(emails[0], 'john@smith.test');
  await user.type(emails[1], 'john@smith.test');
  await user.type(screen.getByPlaceholderText('+1 (555) 000-0000'), '5550100');
  const pwds = document.querySelectorAll('input[type="password"]');
  await user.type(pwds[0], 'Passw0rd!');
  await user.type(pwds[1], 'Passw0rd!');
  const [trade, workType] = screen.getAllByRole('combobox');
  await user.selectOptions(trade, 'Electrician');
  await user.selectOptions(workType, 'self_employed');
  for (const box of screen.getAllByRole('checkbox')) await user.click(box);   // Stripe agreement + Terms of Use
}

async function pickSuggestion(user) {
  await user.type(addressInput(), '175 Fifth');
  const option = await screen.findByText('175 Fifth Avenue, New York, New York, 10010', {}, { timeout: 3000 });
  fireEvent.mouseDown(option);
  await waitFor(() => expect(zipInput()).toHaveValue('10010'));
}

let geolocation;
beforeEach(() => {
  navigateSpy.mockReset();
  geolocation = { getCurrentPosition: vi.fn((ok) => ok({ coords: { latitude: 32.1716, longitude: 34.9018 } })) };
  Object.defineProperty(navigator, 'geolocation', { value: geolocation, configurable: true });
});
afterEach(() => { delete navigator.geolocation; });

describe('N17 — an address suggestion is not location sharing', () => {
  it('picking a suggestion fills the address fields and leaves Location Sharing off', async () => {
    const seen = captureRegister();
    const user = userEvent.setup();
    renderWithProviders(<TradeRegister />);

    await pickSuggestion(user);

    expect(addressInput()).toHaveValue('175 Fifth Avenue');
    expect(screen.getByPlaceholderText('New York')).toHaveValue('New York');
    expect(screen.queryByText(/location acquired/i)).not.toBeInTheDocument();
    expect(geolocation.getCurrentPosition).not.toHaveBeenCalled();

    await fillTheRest(user);
    await user.type(rateInput(), '50');
    fireEvent.submit(form());

    await waitFor(() => expect(seen.calls).toBe(1));
    expect(seen.fields.locationConsent).toBe('false');
    expect(seen.fields).not.toHaveProperty('latitude');
    expect(seen.fields).not.toHaveProperty('longitude');
    expect(seen.fields).toMatchObject({ address: '175 Fifth Avenue', city: 'New York', state: 'NY', zip: '10010' });
  });

  it('a ZIP corrected by hand after the suggestion is what gets sent — with no stale map point', async () => {
    const seen = captureRegister();
    const user = userEvent.setup();
    renderWithProviders(<TradeRegister />);

    await pickSuggestion(user);
    await user.clear(zipInput());
    await user.type(zipInput(), '11201');
    await fillTheRest(user);
    await user.type(rateInput(), '50');
    fireEvent.submit(form());

    await waitFor(() => expect(seen.calls).toBe(1));
    expect(seen.fields.zip).toBe('11201');
    expect(seen.fields).not.toHaveProperty('latitude');
  });

  it('sharing is on only when the user switches it on and allows it — then the real GPS is sent', async () => {
    const seen = captureRegister();
    const user = userEvent.setup();
    renderWithProviders(<TradeRegister />);

    await pickSuggestion(user);
    await user.click(sharingSwitch());
    await user.click(screen.getByRole('button', { name: 'Allow' }));
    expect(await screen.findByText(/location acquired/i)).toBeInTheDocument();

    await fillTheRest(user);
    await user.type(rateInput(), '50');
    fireEvent.submit(form());

    await waitFor(() => expect(seen.calls).toBe(1));
    expect(seen.fields).toMatchObject({ locationConsent: 'true', latitude: '32.1716', longitude: '34.9018' });
  });

  it('"Not now" in the sharing question leaves it off', async () => {
    captureRegister();
    const user = userEvent.setup();
    renderWithProviders(<TradeRegister />);
    await user.click(sharingSwitch());
    await user.click(screen.getByRole('button', { name: 'Not now' }));
    expect(geolocation.getCurrentPosition).not.toHaveBeenCalled();
    expect(screen.queryByText(/location acquired/i)).not.toBeInTheDocument();
  });
});

describe('N20 — the user is told when the address could not be found', () => {
  it('shows a warning before going to the dashboard', async () => {
    const seen = captureRegister({ locationMissing: true });
    const user = userEvent.setup();
    renderWithProviders(<TradeRegister />);
    await user.type(addressInput(), '1 Nowhere Rd');
    await user.type(zipInput(), '10001');
    await fillTheRest(user);
    await user.type(rateInput(), '50');
    fireEvent.submit(form());

    await waitFor(() => expect(navigateSpy).toHaveBeenCalledWith('/dashboard/trade'));
    expect(seen.calls).toBe(1);
    expect(swalFire).toHaveBeenCalledTimes(1);
    expect(swalCall().icon).toBe('warning');
    expect(swalCall().title).toMatch(/could not find your address/i);
    expect(swalCall().text).toMatch(/contractors cannot see you/i);
  });

  it('no warning when the address was found', async () => {
    captureRegister();
    const user = userEvent.setup();
    renderWithProviders(<TradeRegister />);
    await user.type(addressInput(), '1 Main St');
    await user.type(zipInput(), '10001');
    await fillTheRest(user);
    await user.type(rateInput(), '50');
    fireEvent.submit(form());

    await waitFor(() => expect(navigateSpy).toHaveBeenCalledWith('/dashboard/trade'));
    expect(swalFire).not.toHaveBeenCalled();
  });
});

describe('N21 — hourly rate between $1 and $1,000', () => {
  it.each(['0.001', '0.5', '1000.5', '12.345', '62.5'])('%s is refused on the form; nothing is sent', async (rate) => {
    const seen = captureRegister();
    const user = userEvent.setup();
    renderWithProviders(<TradeRegister />);
    await user.type(addressInput(), '1 Main St');
    await user.type(zipInput(), '10001');
    await fillTheRest(user);
    await user.type(rateInput(), rate);
    fireEvent.submit(form());       // past the browser's own field check, as a script or an old browser would be

    expect(await screen.findByText(/must be between \$1 and \$1,000/i)).toBeInTheDocument();
    expect(seen.calls).toBe(0);
  });

  it('$1 is accepted', async () => {
    const seen = captureRegister();
    const user = userEvent.setup();
    renderWithProviders(<TradeRegister />);
    await user.type(addressInput(), '1 Main St');
    await user.type(zipInput(), '10001');
    await fillTheRest(user);
    await user.type(rateInput(), '1');
    fireEvent.submit(form());
    await waitFor(() => expect(seen.calls).toBe(1));
    expect(seen.fields.hourlyRate).toBe('1');
  });
});
