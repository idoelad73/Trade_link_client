import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { server } from '../../../test/server.js';
import { API } from '../../../test/mocks/handlers.js';
import { renderWithProviders, signInAsTrade } from '../../../test/utils.jsx';
import TradeInfoModal from '../TradeInfoModal.jsx';

/**
 * Trade Info:
 *   N18 — flipping the Location Sharing switch sent the GPS position at once,
 *         before Save. Cancel left the pro moved on the map with sharing "off".
 *   N21 — the hourly-rate field shows min 1 but nothing enforced it.
 */

const TRADE = {
  _id: 'trade1', fullName: 'Pat Tradesman', email: 'pat@test.local', phone: '5550200', address: '2 Main St', zip: '10001',
  professionality: 'Painter', employmentType: 'self_employed', hourlyRate: 50, locationConsent: false,
  bookings: [], busyDays: [],
};

let seen;
function wire(trade = TRADE) {
  seen = { location: [], saves: [] };
  server.use(
    http.get(`${API}/trade/me`, () => HttpResponse.json({ trade })),
    http.patch(`${API}/trade/location`, async ({ request }) => {
      seen.location.push(await request.json());
      return HttpResponse.json({ message: 'Location updated', saved: true });
    }),
    http.patch(`${API}/trade/me`, async ({ request }) => {
      const body = await request.json();
      seen.saves.push(body);
      return HttpResponse.json({ trade: { ...trade, ...body, hourlyRate: Number(body.hourlyRate) } });
    }),
  );
}

async function openEdit(user) {
  renderWithProviders(<TradeInfoModal onClose={() => {}} />);
  await user.click(await screen.findByRole('button', { name: /update details/i }));
}
const sharingSwitch = () => screen.getByRole('button', { name: /disabled|enabled|acquiring/i });
const rateInput = () => screen.getByLabelText(/hourly rate/i, { selector: 'input' });
const save   = (user) => user.click(screen.getByRole('button', { name: /save changes/i }));
const cancel = (user) => user.click(screen.getByRole('button', { name: /^cancel$/i }));

let geolocation;
beforeEach(() => {
  signInAsTrade();
  geolocation = { getCurrentPosition: vi.fn((ok) => ok({ coords: { latitude: 40.65, longitude: -73.95 } })) };
  Object.defineProperty(navigator, 'geolocation', { value: geolocation, configurable: true });
});
afterEach(() => { delete navigator.geolocation; });

describe('N18 — the Location Sharing switch is part of the form', () => {
  it('flipping it on sends nothing; it says to press Save', async () => {
    wire();
    const user = userEvent.setup();
    await openEdit(user);

    await user.click(sharingSwitch());

    expect(await screen.findByText(/press save to turn sharing on/i)).toBeInTheDocument();
    expect(geolocation.getCurrentPosition).toHaveBeenCalledTimes(1);     // the browser's permission question
    expect(seen.location).toEqual([]);
    expect(seen.saves).toEqual([]);
  });

  it('Cancel after flipping it: nothing was sent, and the switch is back off', async () => {
    wire();
    const user = userEvent.setup();
    await openEdit(user);
    await user.click(sharingSwitch());
    await screen.findByText(/press save to turn sharing on/i);

    await cancel(user);

    expect(seen.location).toEqual([]);
    expect(seen.saves).toEqual([]);
    await user.click(await screen.findByRole('button', { name: /update details/i }));
    expect(sharingSwitch()).toHaveTextContent(/disabled/i);
    expect(screen.queryByText(/press save to turn sharing on/i)).not.toBeInTheDocument();
  });

  it('Save: the setting is saved first, then the position is sent', async () => {
    wire();
    const user = userEvent.setup();
    await openEdit(user);
    await user.click(sharingSwitch());
    await screen.findByText(/press save to turn sharing on/i);

    await save(user);

    await waitFor(() => expect(seen.location).toEqual([{ lat: 40.65, lng: -73.95 }]));
    expect(seen.saves).toHaveLength(1);
    expect(seen.saves[0].locationConsent).toBe(true);
  });

  it('flipped on and off again before Save: no position is sent', async () => {
    wire();
    const user = userEvent.setup();
    await openEdit(user);
    await user.click(sharingSwitch());
    await screen.findByText(/press save to turn sharing on/i);
    await user.click(sharingSwitch());

    await save(user);

    await waitFor(() => expect(seen.saves).toHaveLength(1));
    expect(seen.saves[0].locationConsent).toBe(false);
    expect(seen.location).toEqual([]);
  });

  it('a failed save sends no position', async () => {
    wire();
    server.use(http.patch(`${API}/trade/me`, () => HttpResponse.json({ message: 'Update failed.' }, { status: 500 })));
    const user = userEvent.setup();
    await openEdit(user);
    await user.click(sharingSwitch());
    await screen.findByText(/press save to turn sharing on/i);

    await save(user);

    expect(await screen.findByText('Update failed.')).toBeInTheDocument();
    expect(seen.location).toEqual([]);
  });

  it('the browser refuses the position: the switch stays off', async () => {
    wire();
    geolocation.getCurrentPosition.mockImplementation((_ok, fail) => fail(new Error('denied')));
    const user = userEvent.setup();
    await openEdit(user);
    await user.click(sharingSwitch());
    expect(await screen.findByText(/location access denied/i)).toBeInTheDocument();
    expect(sharingSwitch()).toHaveTextContent(/disabled/i);
    expect(seen.location).toEqual([]);
  });
});

describe('Hourly rate 0 = no rate set (the rate is an Int32 with default 0)', () => {
  it('the profile shows "—", not "$0/hr"', async () => {
    wire({ ...TRADE, hourlyRate: 0 });
    renderWithProviders(<TradeInfoModal onClose={() => {}} />);
    await screen.findByRole('button', { name: /update details/i });
    expect(screen.queryByText(/\$0/)).not.toBeInTheDocument();
  });

  it('a real rate is shown', async () => {
    wire();
    renderWithProviders(<TradeInfoModal onClose={() => {}} />);
    await screen.findByRole('button', { name: /update details/i });
    expect(screen.getByText('$50')).toBeInTheDocument();
  });

  it('the edit form starts with an empty rate field, not "0"', async () => {
    wire({ ...TRADE, hourlyRate: 0 });
    const user = userEvent.setup();
    await openEdit(user);
    expect(rateInput()).toHaveValue(null);
  });
});

describe('N21 — hourly rate between $1 and $1,000', () => {
  // '62.50' and '75.5': the rate is whole dollars since it became an Int32
  it.each(['0.001', '0.5', '1000.5', '12.345', '62.50', '75.5'])('%s is refused; nothing is sent', async (rate) => {
    wire();
    const user = userEvent.setup();
    await openEdit(user);
    await user.clear(rateInput());
    await user.type(rateInput(), rate);

    await save(user);

    expect(await screen.findByText(/must be between \$1 and \$1,000/i)).toBeInTheDocument();
    expect(seen.saves).toEqual([]);
  });

  it('an empty rate is refused too', async () => {
    wire();
    const user = userEvent.setup();
    await openEdit(user);
    await user.clear(rateInput());
    await save(user);
    expect(await screen.findByText(/must be between \$1 and \$1,000/i)).toBeInTheDocument();
    expect(seen.saves).toEqual([]);
  });

  it('a normal rate is saved', async () => {
    wire();
    const user = userEvent.setup();
    await openEdit(user);
    await user.clear(rateInput());
    await user.type(rateInput(), '62');
    await save(user);
    await waitFor(() => expect(seen.saves).toHaveLength(1));
    expect(Number(seen.saves[0].hourlyRate)).toBe(62);
  });
});
