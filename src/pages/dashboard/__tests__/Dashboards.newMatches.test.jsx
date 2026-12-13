import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { server } from '../../../test/server.js';
import { API } from '../../../test/mocks/handlers.js';
import { renderWithProviders, signInAsContractor, signInAsTrade, setLang } from '../../../test/utils.jsx';
import useSearchWatchStore from '../../../stores/searchWatchStore.js';

/**
 * Review item 6 — when the hourly check finds someone new for the user's last
 * search, both dashboards say so at the top.
 */

vi.mock('../../../components/contractor/ContractorInfoModal.jsx',         () => ({ default: () => null }));
vi.mock('../../../components/contractor/AddSiteModal.jsx',                () => ({ default: () => null }));
vi.mock('../../../components/contractor/UpdateSitePhotoModal.jsx',        () => ({ default: () => null }));
vi.mock('../../../components/contractor/ContractorApplicationsModal.jsx', () => ({ default: () => null }));
vi.mock('../../../components/contractor/DepositSummaryModal.jsx',         () => ({ default: () => null }));
vi.mock('../../../components/contractor/TradeGradesListModal.jsx',        () => ({ default: () => null }));
vi.mock('../../../components/contractor/SiteMessagesModal.jsx',           () => ({ default: () => null }));
vi.mock('../../../components/contractor/ManageTradesModal.jsx',           () => ({ default: () => null }));
vi.mock('../../../components/shared/RateCommentModal.jsx',                () => ({ default: () => null }));
vi.mock('../../../components/trade/TradeInfoModal.jsx',                   () => ({ default: () => null }));
vi.mock('../../../components/trade/TradeSchedule.jsx',                    () => ({ default: () => <div data-testid="schedule" /> }));
vi.mock('../../../components/trade/AvailabilityMessagesModal.jsx',        () => ({ default: () => null }));
vi.mock('../../../components/trade/ContractorGradesListModal.jsx',        () => ({ default: () => null }));

const { default: ContractorDashboard } = await import('../ContractorDashboard.jsx');
const { default: TradeDashboard }      = await import('../TradeDashboard.jsx');

const store = () => useSearchWatchStore.getState();
const news = () => screen.getAllByRole('status').find((el) => /last search/.test(el.textContent));

beforeEach(() => { useSearchWatchStore.setState({ byUser: {} }); setLang('en'); });

describe('Contractor dashboard', () => {
  const mount = () => {
    server.use(
      http.get(`${API}/contractor/applications`, () => HttpResponse.json({ applications: [], reschedules: [], workerOffers: [], sentRequests: [] })),
      http.get(`${API}/contractor/sites`,                   () => HttpResponse.json({ sites: [] })),
      http.get(`${API}/contractor/payment-approvals/count`, () => HttpResponse.json({ pendingCount: 0 })),
      http.get(`${API}/contractor/trade-grades/eligible`,   () => HttpResponse.json({ trades: [] })),
      http.get(`${API}/contractor/pending-deposits`,        () => HttpResponse.json({ pending: [], needsHours: [] })),
    );
    signInAsContractor();
    renderWithProviders(<ContractorDashboard />);
  };

  it('shows the new matches of the last search', async () => {
    store().saveSearch('contractor1', { kind: 'trades', siteId: 's1', siteName: 'Tower', trade: 'Electrician', distance: 25, unit: 'mi' }, []);
    store().recordCheck('contractor1', ['p1']);
    mount();

    await screen.findAllByText('Acme Builders');
    expect(news()).toHaveTextContent('1 new Electrician professional now matches your last search near "Tower".');
    expect(within(news()).getByRole('button', { name: 'See them' })).toBeInTheDocument();
  });

  it('shows nothing when nobody is new', async () => {
    store().saveSearch('contractor1', { kind: 'trades', siteId: 's1', siteName: 'Tower', trade: 'Electrician', distance: 25, unit: 'mi' }, ['p1']);
    mount();

    await screen.findAllByText('Acme Builders');
    expect(screen.queryByText(/last search/)).not.toBeInTheDocument();
  });
});

describe('Trade pro dashboard', () => {
  const mount = () => {
    server.use(
      http.get(`${API}/trade/me`, () => HttpResponse.json({ trade: {
        _id: 'trade1', fullName: 'Pat Tradesman', email: 'pat@test.local', professionality: 'Painter', hourlyRate: 50,
        bookings: [], busyDays: [], stripeAccountId: 'acct_ready', stripeOnboarded: true, locationConsent: false,
        location: { type: 'Point', coordinates: [-73.9897, 40.7411] },
      } })),
      http.get(`${API}/trade/contractor-grades/eligible`, () => HttpResponse.json({ contractors: [] })),
    );
    signInAsTrade();
    renderWithProviders(<TradeDashboard />);
  };

  it('shows the new projects of the last search', async () => {
    store().saveSearch('trade1', { kind: 'jobs', trade: 'Painter', distance: 25, unit: 'mi' }, ['j1']);
    store().recordCheck('trade1', ['j1', 'j2', 'j3']);
    mount();

    await screen.findByTestId('schedule');
    expect(news()).toHaveTextContent('2 new projects for Painter now match your last search.');
  });

  it('shows nothing when no project is new', async () => {
    store().saveSearch('trade1', { kind: 'jobs', trade: 'Painter', distance: 25, unit: 'mi' }, ['j1']);
    mount();

    await screen.findByTestId('schedule');
    expect(screen.queryByText(/last search/)).not.toBeInTheDocument();
  });
});
