import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { server } from '../../../test/server.js';
import { API } from '../../../test/mocks/handlers.js';
import { renderWithProviders, signInAsTrade, setLang } from '../../../test/utils.jsx';

/**
 * N20 — a trade pro whose address could not be found at sign-up has no map
 * position: contractors do not see them and Find Jobs cannot work. Nothing on
 * the dashboard said so.
 * N18 — the dashboard sends the GPS position only when sharing is SAVED as on.
 */

vi.mock('../../../components/trade/TradeInfoModal.jsx', () => ({ default: () => null }));
vi.mock('../../../components/trade/TradeSchedule.jsx', () => ({ default: () => <div data-testid="schedule" /> }));
vi.mock('../../../components/trade/AvailabilityMessagesModal.jsx', () => ({ default: () => null }));
vi.mock('../../../components/trade/ContractorGradesListModal.jsx', () => ({ default: () => null }));

const { default: TradeDashboard } = await import('../TradeDashboard.jsx');

const TRADE = {
  _id: 'trade1', fullName: 'Pat Tradesman', email: 'pat@test.local', professionality: 'Painter', hourlyRate: 50,
  bookings: [], busyDays: [], stripeAccountId: 'acct_ready', stripeOnboarded: true, locationConsent: false,
};
const me = (extra) => server.use(http.get(`${API}/trade/me`, () => HttpResponse.json({ trade: { ...TRADE, ...extra } })));

let geolocation, sent;
beforeEach(() => {
  signInAsTrade();
  sent = [];
  server.use(
    http.get(`${API}/trade/contractor-grades/eligible`, () => HttpResponse.json({ contractors: [] })),
    http.patch(`${API}/trade/location`, async ({ request }) => { sent.push(await request.json()); return HttpResponse.json({ saved: true }); }),
  );
  geolocation = { getCurrentPosition: vi.fn((ok) => ok({ coords: { latitude: 40.65, longitude: -73.95 } })) };
  Object.defineProperty(navigator, 'geolocation', { value: geolocation, configurable: true });
});
afterEach(() => { delete navigator.geolocation; });

describe('N20 — the dashboard warns a pro who is not on the map', () => {
  it('placeholder position [0,0] → a warning that says what to do', async () => {
    me({ location: { type: 'Point', coordinates: [0, 0] } });
    renderWithProviders(<TradeDashboard />);

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(/could not find your address on the map/i);
    expect(alert).toHaveTextContent(/contractors cannot see you/i);
    expect(alert).toHaveTextContent(/open trade info/i);
  });

  it('a real position → no warning', async () => {
    me({ location: { type: 'Point', coordinates: [-73.9897, 40.7411] } });
    renderWithProviders(<TradeDashboard />);
    await screen.findByTestId('schedule');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('a profile without a location field (older answers) → no warning', async () => {
    me({});
    renderWithProviders(<TradeDashboard />);
    await screen.findByTestId('schedule');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('Spanish', async () => {
    setLang('es');
    me({ location: { type: 'Point', coordinates: [0, 0] } });
    renderWithProviders(<TradeDashboard />);
    expect(await screen.findByRole('alert')).toHaveTextContent(/no pudimos encontrar tu dirección/i);
  });
});

describe('N18 — the dashboard sends GPS only with saved consent', () => {
  it('sharing off → the browser is not asked and nothing is sent', async () => {
    me({ locationConsent: false, location: { type: 'Point', coordinates: [-73.9897, 40.7411] } });
    renderWithProviders(<TradeDashboard />);
    await screen.findByTestId('schedule');
    expect(geolocation.getCurrentPosition).not.toHaveBeenCalled();
    expect(sent).toEqual([]);
  });

  it('sharing on → the position is sent', async () => {
    me({ locationConsent: true, location: { type: 'Point', coordinates: [-73.9897, 40.7411] } });
    renderWithProviders(<TradeDashboard />);
    await waitFor(() => expect(sent).toEqual([{ lat: 40.65, lng: -73.95 }]));
  });
});
