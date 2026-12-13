import { describe, it, expect, vi } from 'vitest';
import { screen } from '@testing-library/react';
import { Routes, Route } from 'react-router-dom';
import { renderWithProviders, signInAsContractor, signInAsTrade, setLang } from '../../../test/utils.jsx';

/**
 * Review item 9 — "Search page breaks when opened directly".
 *
 * The search results travel with the click that started the search. Opening
 * /dashboard/contractor/trade-search by itself (typed address, bookmark, new
 * tab) showed an empty search: 'professionals near project ""'. It now goes to
 * the dashboard, where the project and trade are picked. The trade pro's
 * "open jobs" page had the same problem (it said no jobs were found, though no
 * search was run) and the same fix.
 */

vi.mock('../../../api/contractor.js', () => ({ getWorkersLeft: vi.fn(async () => ({ workersLeft: 2, isFull: false })) }));
vi.mock('../../../hooks/useTradeRate.js', () => ({ default: () => null }));
const { default: TradeSearchResultsPage } = await import('../TradeSearchResultsPage.jsx');
const { default: JobResultsPage }         = await import('../JobResultsPage.jsx');

const SEARCH = '/dashboard/contractor/trade-search';
const JOBS   = '/dashboard/trade/jobs';

const app = (
  <Routes>
    <Route path={SEARCH} element={<TradeSearchResultsPage />} />
    <Route path={JOBS}   element={<JobResultsPage />} />
    <Route path="/dashboard/contractor" element={<p>contractor dashboard</p>} />
    <Route path="/dashboard/trade"      element={<p>trade dashboard</p>} />
  </Routes>
);
const pro = { _id: 'p1', fullName: 'Pat Tradesman', professionality: 'Painter', hourlyRate: 50, distance: 1200, busyDays: [], bookings: [] };

describe('Contractor search page', () => {
  it('opened directly → the dashboard, not an empty search', async () => {
    signInAsContractor();
    setLang('en');
    renderWithProviders(app, { route: SEARCH });

    expect(await screen.findByText('contractor dashboard')).toBeInTheDocument();
    expect(screen.queryByText(/near project/i)).not.toBeInTheDocument();
  });

  it('opened with a search that has no trade → the dashboard too', async () => {
    signInAsContractor();
    renderWithProviders(app, { route: { pathname: SEARCH, state: { results: [], siteName: '', trade: '' } } });
    expect(await screen.findByText('contractor dashboard')).toBeInTheDocument();
  });

  it('reached from a project → the results, as before', async () => {
    signInAsContractor();
    setLang('en');
    renderWithProviders(app, {
      route: { pathname: SEARCH, state: { results: [pro], siteName: 'Downtown Tower', siteId: 's1', trade: 'Painter', tradeEntry: { name: 'Painter', workers_no: 2 } } },
    });

    expect(await screen.findByText('Painter professionals near project "Downtown Tower"')).toBeInTheDocument();
    expect(screen.getByText('Pat Tradesman')).toBeInTheDocument();
    expect(screen.queryByText('contractor dashboard')).not.toBeInTheDocument();
  });

  it('a search that found nobody still shows its own page', async () => {
    signInAsContractor();
    setLang('en');
    renderWithProviders(app, { route: { pathname: SEARCH, state: { results: [], siteName: 'Downtown Tower', siteId: 's1', trade: 'Painter', tradeEntry: {} } } });
    expect(await screen.findByText('Painter professionals near project "Downtown Tower"')).toBeInTheDocument();
  });
});

describe('Trade pro "open jobs" page', () => {
  it('opened directly → the dashboard', async () => {
    signInAsTrade();
    setLang('en');
    renderWithProviders(app, { route: JOBS });
    expect(await screen.findByText('trade dashboard')).toBeInTheDocument();
  });

  it('reached from Find Jobs → the results, even when there are none', async () => {
    signInAsTrade();
    setLang('en');
    renderWithProviders(app, { route: { pathname: JOBS, state: { results: [], trade: 'Painter', hourlyRate: 50, unit: 'mi' } } });
    expect(await screen.findByTestId('empty-search')).toBeInTheDocument();   // the page's own empty state
    expect(screen.queryByText('trade dashboard')).not.toBeInTheDocument();
  });
});
