import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Routes, Route } from 'react-router-dom';
import { http, HttpResponse } from 'msw';
import { server } from '../../../test/server.js';
import { API } from '../../../test/mocks/handlers.js';
import { renderWithProviders, signInAsContractor, signInAsTrade, setLang } from '../../../test/utils.jsx';
import useSearchWatchStore from '../../../stores/searchWatchStore.js';

/**
 * Review items 6 and 7 — an empty search is no longer a dead end.
 *
 * 6: instead of "0 professionals found" / "No open jobs found", the page says
 *    that nothing matches the search conditions, asks to refine the search, and
 *    promises a notification when someone new matches.
 * 7: for a contractor it also says how far the nearest matching trade pro is
 *    and offers to search that far in one click.
 */

vi.mock('../../../hooks/useTradeRate.js', () => ({ default: () => null }));
const { default: TradeSearchResultsPage } = await import('../TradeSearchResultsPage.jsx');
const { default: JobResultsPage }         = await import('../JobResultsPage.jsx');

const MI = 1609.344;
const SEARCH_PATH = '/dashboard/contractor/trade-search';
const JOBS_PATH   = '/dashboard/trade/jobs';
const app = (
  <Routes>
    <Route path={SEARCH_PATH} element={<TradeSearchResultsPage />} />
    <Route path={JOBS_PATH}   element={<JobResultsPage />} />
    <Route path="/dashboard/contractor" element={<p>contractor dashboard</p>} />
    <Route path="/dashboard/trade"      element={<p>trade dashboard</p>} />
  </Routes>
);

const search = { kind: 'trades', id: 'srch-1', siteId: 's1', siteName: 'Downtown Tower', siteAddress: '3 Main St', trade: 'Electrician', tradeEntry: {}, distance: 25, unit: 'mi', maxRate: 80, minRating: null, directSearch: true, mySiteNames: [] };
const emptyState = (over = {}) => ({
  results: [], siteName: 'Downtown Tower', siteId: 's1', trade: 'Electrician', tradeEntry: {}, unit: 'mi', directSearch: true,
  nearest: null, search, ...over,
});
const openSearch = (state, lang = 'en') => {
  signInAsContractor();
  setLang(lang);
  // the page's search is the contractor's latest one — the one being watched
  if (state.search) useSearchWatchStore.getState().saveSearch('contractor1', state.search, []);
  renderWithProviders(app, { route: { pathname: SEARCH_PATH, state } });
};
const card = () => screen.getByTestId('empty-search');

beforeEach(() => { useSearchWatchStore.setState({ byUser: {} }); });

describe('Contractor search that finds nobody', () => {
  it('says nothing matches the search conditions, asks to refine, and promises a notification', () => {
    openSearch(emptyState());

    expect(card()).toHaveTextContent('For now we could not find any Electrician professional that matches your search conditions.');
    expect(card()).toHaveTextContent(/please refine your search/i);
    expect(card()).toHaveTextContent('You will get a notification when a new Electrician professional that matches this search joins TradeLink.');
    expect(card()).toHaveTextContent(/we check every hour/i);
    // the old dead-end lines are gone
    expect(screen.queryByText(/0 professionals found/)).not.toBeInTheDocument();
    expect(screen.queryByText('No professionals found in this area.')).not.toBeInTheDocument();
  });

  it('"Refine search" goes back to the search filters', async () => {
    const user = userEvent.setup();
    openSearch(emptyState());
    await user.click(within(card()).getByRole('button', { name: 'Refine search' }));
    expect(await screen.findByText('contractor dashboard')).toBeInTheDocument();
  });

  it('item 7: says how far the nearest one is and offers to search that far', () => {
    openSearch(emptyState({ nearest: { distanceMeters: 31.2 * MI } }));

    expect(within(card()).getByRole('status')).toHaveTextContent('The nearest Electrician is 31 mi away. Widen your search?');
    expect(within(card()).getByRole('button', { name: 'Search within 35 mi' })).toBeInTheDocument();
  });

  it('item 7: one click runs the same search with the wider radius and shows who it finds', async () => {
    const user = userEvent.setup();
    const asked = [];
    server.use(http.get(`${API}/contractor/sites/s1/find-trades`, ({ request }) => {
      asked.push(Object.fromEntries(new URL(request.url).searchParams));
      return HttpResponse.json({ results: [{ _id: 'p1', fullName: 'Ziv Sparks', professionality: 'Electrician', hourlyRate: 60, distance: 31.2 * MI, busyDays: [], bookings: [] }], total: 1, requiredDate: null, nearest: null });
    }));
    openSearch(emptyState({ nearest: { distanceMeters: 31.2 * MI } }));

    await user.click(screen.getByRole('button', { name: 'Search within 35 mi' }));

    expect(await screen.findByText('Ziv Sparks')).toBeInTheDocument();
    expect(asked).toEqual([expect.objectContaining({ trade: 'Electrician', distance: '35', unit: 'mi', maxRate: '80' })]);   // only the radius changed
    expect(screen.queryByTestId('empty-search')).not.toBeInTheDocument();
    expect(screen.getByText('1 professional found')).toBeInTheDocument();
    // …and the wider search is now the saved last search
    expect(useSearchWatchStore.getState().byUser.contractor1).toMatchObject({ search: { distance: 35 }, seenIds: ['p1'] });
  });

  it('item 7: in kilometres', () => {
    openSearch(emptyState({ unit: 'km', nearest: { distanceMeters: 39000 }, search: { ...search, unit: 'km' } }));
    expect(within(card()).getByRole('status')).toHaveTextContent('The nearest Electrician is 39 km away. Widen your search?');
    expect(screen.getByRole('button', { name: 'Search within 40 km' })).toBeInTheDocument();
  });

  it('item 7: farther than the largest radius — says so, with no button that could not help', () => {
    openSearch(emptyState({ nearest: { distanceMeters: 950 * MI } }));
    expect(within(card()).getByRole('status')).toHaveTextContent('The nearest Electrician is 950 mi away — farther than the largest search area (200 mi).');
    expect(screen.queryByRole('button', { name: /search within/i })).not.toBeInTheDocument();
  });

  it('item 7: nobody of that trade anywhere — no "nearest" line', () => {
    openSearch(emptyState({ nearest: null }));
    expect(within(card()).queryByRole('status')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /search within/i })).not.toBeInTheDocument();
  });

  it('a search that found someone shows no empty card', () => {
    openSearch(emptyState({ results: [{ _id: 'p1', fullName: 'Ziv Sparks', professionality: 'Electrician', hourlyRate: 60, distance: 1200, busyDays: [], bookings: [] }] }));
    expect(screen.queryByTestId('empty-search')).not.toBeInTheDocument();
    expect(screen.getByText('1 professional found')).toBeInTheDocument();
  });

  it('Spanish', () => {
    openSearch(emptyState({ nearest: { distanceMeters: 31.2 * MI } }), 'es');
    expect(card()).toHaveTextContent('Por ahora no encontramos ningún profesional de Electrician que coincida con tus condiciones de búsqueda.');
    expect(screen.getByRole('button', { name: 'Buscar hasta 35 mi' })).toBeInTheDocument();
    expect(card()).toHaveTextContent(/recibirás una notificación/i);
  });
});

describe('Trade pro job search that finds nothing', () => {
  const openJobs = (lang = 'en') => {
    signInAsTrade();
    setLang(lang);
    const jobSearch = { kind: 'jobs', id: 'jobs-1', distance: 25, unit: 'mi', minGrade: null, siteType: null, trade: 'Electrician' };
    useSearchWatchStore.getState().saveSearch('trade1', jobSearch, []);     // the trade pro's latest search
    renderWithProviders(app, { route: { pathname: JOBS_PATH, state: { results: [], trade: 'Electrician', hourlyRate: 50, unit: 'mi', search: jobSearch } } });
  };

  it('says nothing matches, asks to refine, and promises a notification about new PROJECTS', () => {
    openJobs();
    expect(card()).toHaveTextContent('For now we could not find any project that needs an Electrician and matches your search conditions.');
    expect(card()).toHaveTextContent(/please refine your search/i);
    expect(card()).toHaveTextContent('You will get a notification when a new project that matches this search is posted');
    expect(card()).toHaveTextContent(/by a new contractor or by one already on TradeLink/i);
    expect(screen.queryByText('No open jobs found in this area for your trade.')).not.toBeInTheDocument();
  });

  it('"Refine search" goes back to the search filters', async () => {
    const user = userEvent.setup();
    openJobs();
    await user.click(within(card()).getByRole('button', { name: 'Refine search' }));
    expect(await screen.findByText('trade dashboard')).toBeInTheDocument();
  });

  it('Spanish', () => {
    openJobs('es');
    expect(card()).toHaveTextContent(/por ahora no encontramos ningún proyecto/i);
    expect(card()).toHaveTextContent(/un nuevo proyecto/i);
  });
});

describe('"Refine search" is the main button of the empty page: big, blue', () => {
  const looksMain = (button) => {
    expect(button.className).toMatch(/\bbg-sky-500\b/);
    expect(button.className).toMatch(/\btext-white\b/);
    expect(button.className).toMatch(/\btext-sm\b/);
    expect(button.className).toMatch(/\bpx-6\b/);
    expect(button.className).toMatch(/\bpy-3\b/);
  };

  it('contractor page', () => {
    openSearch(emptyState());
    looksMain(screen.getByRole('button', { name: 'Refine search' }));
  });

  it('trade pro page', () => {
    signInAsTrade();
    setLang('en');
    renderWithProviders(app, { route: { pathname: JOBS_PATH, state: { results: [], trade: 'Painter', hourlyRate: 50, unit: 'mi' } } });
    looksMain(screen.getByRole('button', { name: 'Refine search' }));
  });
});

describe('"a" or "an" before the trade', () => {
  it.each([['Painter', 'needs a Painter'], ['Electrician', 'needs an Electrician']])('%s', (trade, words) => {
    signInAsTrade();
    setLang('en');
    renderWithProviders(app, { route: { pathname: JOBS_PATH, state: { results: [], trade, hourlyRate: 50, unit: 'mi' } } });
    expect(card()).toHaveTextContent(words);
  });
});
