import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { server } from '../../../test/server.js';
import { API } from '../../../test/mocks/handlers.js';
import { renderWithProviders, signInAsTrade, setLang } from '../../../test/utils.jsx';

/**
 * Review item 1 — the test booking never reached the deposit because the trade
 * pro had no hourly rate. The trade pro is the only one who can fix that, and
 * nothing told them. The dashboard now says so (rate 0 = no rate; null and a
 * missing rate are older accounts).
 */

vi.mock('../../../components/trade/TradeInfoModal.jsx', () => ({ default: () => null }));
vi.mock('../../../components/trade/TradeSchedule.jsx', () => ({ default: () => <div data-testid="schedule" /> }));
vi.mock('../../../components/trade/AvailabilityMessagesModal.jsx', () => ({ default: () => null }));
vi.mock('../../../components/trade/ContractorGradesListModal.jsx', () => ({ default: () => null }));

const { default: TradeDashboard } = await import('../TradeDashboard.jsx');

const TRADE = {
  _id: 'trade1', fullName: 'Pat Tradesman', email: 'pat@test.local', professionality: 'Painter',
  bookings: [], busyDays: [], stripeAccountId: 'acct_ready', stripeOnboarded: true, locationConsent: false,
  location: { type: 'Point', coordinates: [-73.9897, 40.7411] },
};
const me = (extra) => server.use(http.get(`${API}/trade/me`, () => HttpResponse.json({ trade: { ...TRADE, ...extra } })));

beforeEach(() => {
  signInAsTrade();
  setLang('en');
  server.use(http.get(`${API}/trade/contractor-grades/eligible`, () => HttpResponse.json({ contractors: [] })));
});

describe('Trade dashboard — no hourly rate', () => {
  it.each([['0', { hourlyRate: 0 }], ['null', { hourlyRate: null }], ['missing', {}]])('rate %s → a warning that says what to do', async (_label, extra) => {
    me(extra);
    renderWithProviders(<TradeDashboard />);

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('You have no hourly rate');
    expect(alert).toHaveTextContent(/cannot be booked/i);
    expect(alert).toHaveTextContent(/open trade info/i);
  });

  it.each([5, 50])('rate $%i → no warning', async (hourlyRate) => {
    me({ hourlyRate });
    renderWithProviders(<TradeDashboard />);
    await screen.findByTestId('schedule');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('Spanish', async () => {
    setLang('es');
    me({ hourlyRate: 0 });
    renderWithProviders(<TradeDashboard />);
    expect(await screen.findByRole('alert')).toHaveTextContent('No tienes tarifa por hora');
  });
});
