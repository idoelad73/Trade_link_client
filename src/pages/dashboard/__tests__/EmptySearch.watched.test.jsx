import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, act } from '@testing-library/react';
import { Routes, Route } from 'react-router-dom';
import { renderWithProviders, signInAsContractor, signInAsTrade, setLang } from '../../../test/utils.jsx';
import useSearchWatchStore from '../../../stores/searchWatchStore.js';

/**
 * QA finding B1 — only the user's LATEST search is watched, but every empty
 * results page promised "you will get a notification". A contractor who
 * searched three trades got three promises and one watch.
 *
 * The page now promises only while ITS search is the watched one, says that
 * only the latest search is watched, and stops promising as soon as a newer
 * search replaces it (also one made in another tab).
 */

vi.mock('../../../hooks/useTradeRate.js', () => ({ default: () => null }));
const { default: TradeSearchResultsPage } = await import('../TradeSearchResultsPage.jsx');
const { default: JobResultsPage }         = await import('../JobResultsPage.jsx');

const SEARCH_PATH = '/dashboard/contractor/trade-search';
const JOBS_PATH   = '/dashboard/trade/jobs';
const app = (
  <Routes>
    <Route path={SEARCH_PATH} element={<TradeSearchResultsPage />} />
    <Route path={JOBS_PATH}   element={<JobResultsPage />} />
  </Routes>
);
const store = () => useSearchWatchStore.getState();
const note  = () => screen.getByTestId('watch-note');

const painter = { kind: 'trades', id: 'srch-painter', siteId: 's1', siteName: 'Tower', trade: 'Painter', distance: 25, unit: 'mi', directSearch: true };
const plumber = { ...painter, id: 'srch-plumber', trade: 'Plumber' };
const openTrades = (search, lang = 'en') => {
  signInAsContractor();
  setLang(lang);
  renderWithProviders(app, { route: { pathname: SEARCH_PATH, state: { results: [], siteName: 'Tower', siteId: 's1', trade: 'Painter', tradeEntry: {}, unit: 'mi', directSearch: true, nearest: null, search } } });
};
const jobs  = { kind: 'jobs', id: 'jobs-1', distance: 25, unit: 'mi', minGrade: null, siteType: 'commercial', trade: 'Painter' };
const openJobs = (search, lang = 'en') => {
  signInAsTrade();
  setLang(lang);
  renderWithProviders(app, { route: { pathname: JOBS_PATH, state: { results: [], trade: 'Painter', hourlyRate: 50, unit: 'mi', search } } });
};

beforeEach(() => { useSearchWatchStore.setState({ byUser: {} }); });

describe('Contractor — empty search page', () => {
  it('this page\'s search is the latest one: promises a notification, and says only the latest search is watched', () => {
    store().saveSearch('contractor1', painter, []);
    openTrades(painter);

    expect(note()).toHaveTextContent('You will get a notification when a new Painter professional that matches this search joins TradeLink.');
    expect(note()).toHaveTextContent('Only your latest search is watched — a new search replaces this one.');
  });

  it('a newer search replaced it (Back to this page): no promise — it says the search is no longer watched', () => {
    store().saveSearch('contractor1', plumber, []);          // the contractor searched Plumber afterwards
    openTrades(painter);

    expect(note()).toHaveTextContent('This search is no longer watched — only your latest search is. Search again to get notifications for it.');
    expect(note()).not.toHaveTextContent(/you will get a notification/i);
  });

  it('the page is open while a newer search is made elsewhere: the promise goes away at once', () => {
    store().saveSearch('contractor1', painter, []);
    openTrades(painter);
    expect(note()).toHaveTextContent(/you will get a notification/i);

    act(() => store().saveSearch('contractor1', plumber, []));

    expect(note()).toHaveTextContent(/no longer watched/i);
  });

  it('the same filters searched again are a new search: the OLD page stops promising', () => {
    store().saveSearch('contractor1', { ...painter, id: 'srch-painter-again' }, []);
    openTrades(painter);
    expect(note()).toHaveTextContent(/no longer watched/i);
  });

  it.each([
    ['nothing is saved (storage was cleared)',  () => {}],
    ['only another user has a saved search',    () => store().saveSearch('someone-else', painter, [])],
  ])('no promise when %s', (_label, arrange) => {
    arrange();
    openTrades(painter);
    expect(note()).toHaveTextContent(/no longer watched/i);
  });

  it('a page state from before searches had an id: no promise', () => {
    const { id: _none, ...old } = painter;
    store().saveSearch('contractor1', old, []);
    openTrades(old);
    expect(note()).toHaveTextContent(/no longer watched/i);
  });

  it('Spanish', () => {
    store().saveSearch('contractor1', plumber, []);
    openTrades(painter, 'es');
    expect(note()).toHaveTextContent('Esta búsqueda ya no se vigila: solo se vigila tu última búsqueda.');
  });

  it('Spanish, watched', () => {
    store().saveSearch('contractor1', painter, []);
    openTrades(painter, 'es');
    expect(note()).toHaveTextContent('Solo se vigila tu última búsqueda: una nueva búsqueda reemplaza a esta.');
  });
});

describe('Trade pro — empty job search page', () => {
  it('the latest search: promises, and says only the latest search is watched', () => {
    store().saveSearch('trade1', jobs, []);
    openJobs(jobs);

    expect(note()).toHaveTextContent('You will get a notification when a new project that matches this search is posted');
    expect(note()).toHaveTextContent('Only your latest search is watched — a new search replaces this one.');
  });

  it('a newer search replaced it: no promise', () => {
    store().saveSearch('trade1', { ...jobs, id: 'jobs-2', siteType: null }, []);
    openJobs(jobs);

    expect(note()).toHaveTextContent('This search is no longer watched — only your latest search is.');
    expect(note()).not.toHaveTextContent(/you will get a notification/i);
  });

  it('a page state without its search (an older link): no promise', () => {
    store().saveSearch('trade1', jobs, []);
    openJobs(undefined);
    expect(note()).toHaveTextContent(/no longer watched/i);
  });

  it('Spanish', () => {
    openJobs(jobs, 'es');
    expect(note()).toHaveTextContent('Esta búsqueda ya no se vigila');
  });
});
