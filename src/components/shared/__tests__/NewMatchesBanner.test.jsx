import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Routes, Route, useLocation } from 'react-router-dom';
import { http, HttpResponse } from 'msw';
import { server } from '../../../test/server.js';
import { API } from '../../../test/mocks/handlers.js';
import { renderWithProviders, signInAsContractor, signInAsTrade, setLang } from '../../../test/utils.jsx';
import useSearchWatchStore from '../../../stores/searchWatchStore.js';

/**
 * Review item 6 — after the hourly check found someone new, the dashboard
 * shows it until the user opens the results or dismisses it.
 */

const toastError = vi.fn();
vi.mock('../../../utils/toast.js', () => ({ toast: { error: (...a) => toastError(...a), info: vi.fn(), success: vi.fn(), warning: vi.fn() } }));
const { default: NewMatchesBanner } = await import('../NewMatchesBanner.jsx');

const store = () => useSearchWatchStore.getState();
const TRADES = { kind: 'trades', siteId: 's1', siteName: 'Tower', siteAddress: '3 Main St', trade: 'Painter', tradeEntry: {}, distance: 25, unit: 'mi', maxRate: null, minRating: null, directSearch: true, mySiteNames: [] };
const JOBS   = { kind: 'jobs', trade: 'Painter', distance: 25, unit: 'mi', minGrade: null, siteType: null };

function Results() {
  const { state, pathname } = useLocation();
  return <p>results:{pathname}:{state.results.map((r) => r._id).join(',')}</p>;
}
const show = () => renderWithProviders(
  <Routes>
    <Route path="/" element={<NewMatchesBanner />} />
    <Route path="/dashboard/contractor/trade-search" element={<Results />} />
    <Route path="/dashboard/trade/jobs" element={<Results />} />
  </Routes>,
);
/** A saved search for which the hourly check found these new ids */
const found = (userId, search, ids) => { store().saveSearch(userId, search, []); store().recordCheck(userId, ids); };

beforeEach(() => { useSearchWatchStore.setState({ byUser: {} }); toastError.mockReset(); setLang('en'); });

describe('NewMatchesBanner', () => {
  it('shows nothing when there is no news', () => {
    signInAsContractor();
    store().saveSearch('contractor1', TRADES, ['p1']);
    show();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('shows nothing for somebody else\'s news', () => {
    signInAsContractor();
    found('other-user', TRADES, ['p1']);
    show();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('contractor: says who is new; "See them" runs the search again and opens the results', async () => {
    const user = userEvent.setup();
    signInAsContractor();
    found('contractor1', TRADES, ['p1', 'p2']);
    server.use(http.get(`${API}/contractor/sites/s1/find-trades`, () => HttpResponse.json({ results: [{ _id: 'p1' }, { _id: 'p2' }], total: 2, requiredDate: null, nearest: null })));
    show();

    expect(screen.getByRole('status')).toHaveTextContent('2 new Painter professionals now match your last search near "Tower".');
    await user.click(screen.getByRole('button', { name: 'See them' }));

    expect(await screen.findByText('results:/dashboard/contractor/trade-search:p1,p2')).toBeInTheDocument();
    expect(store().byUser.contractor1.newIds).toEqual([]);            // looked at → no longer news
  });

  it('trade pro: a new project; "See them" opens the job results', async () => {
    const user = userEvent.setup();
    signInAsTrade();
    found('trade1', JOBS, ['j1']);
    server.use(http.get(`${API}/trade/find-jobs`, () => HttpResponse.json({ results: [{ _id: 'j1' }], professionality: 'Painter', hourlyRate: 50 })));
    show();

    expect(screen.getByRole('status')).toHaveTextContent('1 new project for Painter now matches your last search.');
    await user.click(screen.getByRole('button', { name: 'See them' }));
    expect(await screen.findByText('results:/dashboard/trade/jobs:j1')).toBeInTheDocument();
  });

  it('"Dismiss" hides it and keeps the search', async () => {
    const user = userEvent.setup();
    signInAsContractor();
    found('contractor1', TRADES, ['p1']);
    show();

    await user.click(screen.getByRole('button', { name: 'Dismiss' }));

    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(store().byUser.contractor1.search).toEqual(TRADES);
  });

  it('a failed search says so and leaves the banner', async () => {
    const user = userEvent.setup();
    signInAsContractor();
    found('contractor1', TRADES, ['p1']);
    server.use(http.get(`${API}/contractor/sites/s1/find-trades`, () => new HttpResponse(null, { status: 500 })));
    show();

    await user.click(screen.getByRole('button', { name: 'See them' }));

    await waitFor(() => expect(toastError).toHaveBeenCalledWith('Search failed. Please try again.'));
    expect(screen.getByRole('status')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'See them' })).toBeEnabled();
  });

  it('Spanish', () => {
    signInAsContractor();
    setLang('es');
    found('contractor1', TRADES, ['p1']);
    show();
    expect(screen.getByRole('status')).toHaveTextContent('1 nuevo profesional de Painter coincide ahora');
    expect(screen.getByRole('button', { name: 'Verlos' })).toBeInTheDocument();
  });
});
