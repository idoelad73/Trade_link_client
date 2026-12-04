import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen } from '@testing-library/react';
import { renderWithProviders, signInAsContractor, setLang } from '../../../test/utils.jsx';

/**
 * O16 — on the contractor's search card, a booked pro's address line was
 * "📍 " + street. The street is optional at sign-up, so a pro with only a ZIP
 * showed a bare "📍".
 */

vi.mock('../../../api/contractor.js', () => ({ getWorkersLeft: vi.fn(async () => ({ workersLeft: 2, isFull: false })) }));
vi.mock('../../../hooks/useTradeRate.js', () => ({ default: () => null }));
const { default: TradeSearchResultsPage } = await import('../TradeSearchResultsPage.jsx');

const SITE = 'Downtown Tower';
const pro = (extra = {}) => ({
  _id: 'p1', fullName: 'Pat Tradesman', professionality: 'Painter', hourlyRate: 50, distance: 1200,
  busyDays: [], bookings: [{ siteName: SITE, dates: ['2027-03-10'], status: 'booked' }],
  address: '', city: '', state: '', zip: '', ...extra,
});

function show(results) {
  signInAsContractor();
  setLang('en');
  renderWithProviders(<TradeSearchResultsPage />, {
    route: { pathname: '/', state: { results, siteName: SITE, siteId: 's1', trade: 'Painter', tradeEntry: { name: 'Painter', workers_no: 2 } } },
  });
}
const pins = () => screen.queryAllByText((_text, el) => el.tagName === 'P' && el.textContent.trim().startsWith('📍'));

beforeEach(() => { vi.clearAllMocks(); });

describe('O16 — the address line on the search card', () => {
  it('a booked pro with no address at all: no "📍" line', async () => {
    show([pro()]);
    expect(await screen.findByText('Pat Tradesman')).toBeInTheDocument();
    expect(pins()).toHaveLength(0);
  });

  it('a booked pro with only city, state and ZIP shows them', async () => {
    show([pro({ city: 'Brooklyn', state: 'NY', zip: '11201' })]);
    expect(await screen.findByText('📍 Brooklyn, NY 11201')).toBeInTheDocument();
  });

  it('a booked pro with a street shows the full address', async () => {
    show([pro({ address: '12 Main St', city: 'Brooklyn', state: 'NY', zip: '11201' })]);
    expect(await screen.findByText('📍 12 Main St, Brooklyn, NY 11201')).toBeInTheDocument();
  });

  it('a pro who is not booked on this project still hides the address', async () => {
    show([pro({ address: '12 Main St', zip: '11201', bookings: [] })]);
    expect(await screen.findByText('Address visible after booking')).toBeInTheDocument();
    expect(pins()).toHaveLength(0);
    expect(screen.queryByText(/12 Main St/)).not.toBeInTheDocument();
  });
});
