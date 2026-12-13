import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { http, HttpResponse } from 'msw';
import { server } from '../../test/server.js';
import { API } from '../../test/mocks/handlers.js';
import { signInAsContractor } from '../../test/utils.jsx';
import useSearchWatchStore, { SEARCH_WATCH_KEY } from '../../stores/searchWatchStore.js';
import { runTradeSearch, runJobSearch, checkSavedSearch, HOUR_MS } from '../savedSearch.js';
import { signInAsTrade } from '../../test/utils.jsx';

/**
 * QA findings B2 and B3 — the app open in two tabs. Each tab has its own copy
 * of the saved search in memory and its own hourly timer.
 *
 * B3  a tab opened earlier wrote its OLD search back over a newer one made in
 *     the other tab, both tabs asked the server and both showed the news, and
 *     "Dismiss" in one tab was undone by the other.
 * B2  both checks fired at the same moment (and with an expired session both
 *     tabs then renewed it at the same moment — see api/__tests__/axios.refreshTabs).
 *
 * Also here: the answer of a check is only ever written onto the search it was
 * asked for (B5), and every search that is run gets its own id (B1).
 */

const U = 'contractor1';
const LONG_AGO = 1000;
const painter     = { kind: 'trades', id: 'srch-painter', siteId: 's1', siteName: 'Tower', trade: 'Painter', distance: 25, unit: 'mi', maxRate: null, minRating: null };
const electrician = { ...painter, id: 'srch-electrician', trade: 'Electrician' };

const entry = () => useSearchWatchStore.getState().byUser[U];
const entryOfSearch = (search, over = {}) => ({ search, seenIds: [], searchedAt: LONG_AGO, checkedAt: null, newIds: [], ...over });
/** What ANOTHER tab saved: written to the browser's storage, not to this tab's memory */
const otherTabSaves = (byUser) => localStorage.setItem(SEARCH_WATCH_KEY, JSON.stringify({ state: { byUser }, version: 0 }));
const stored = () => JSON.parse(localStorage.getItem(SEARCH_WATCH_KEY)).state.byUser[U];

let asked;
const serverAnswers = (ids, { delay } = {}) => server.use(http.get(`${API}/contractor/sites/s1/find-trades`, async ({ request }) => {
  asked.push(Object.fromEntries(new URL(request.url).searchParams));
  if (delay) await delay;
  return HttpResponse.json({ ids, total: ids.length });
}));

beforeEach(() => {
  asked = [];
  useSearchWatchStore.setState({ byUser: {} });
  signInAsContractor();
});
afterEach(() => { delete navigator.locks; });

describe('B3 — a tab never writes an old search back over a newer one', () => {
  it('the check asks about the search the OTHER tab saved, and keeps it', async () => {
    useSearchWatchStore.getState().saveSearch(U, painter, [], LONG_AGO);        // this tab: Painter
    otherTabSaves({ [U]: entryOfSearch(electrician) });                          // the other tab searched Electrician since
    serverAnswers(['e1']);

    expect(await checkSavedSearch()).toBe(1);

    expect(asked).toEqual([expect.objectContaining({ trade: 'Electrician', watch: '1' })]);
    expect(entry().search.trade).toBe('Electrician');
    expect(stored().search.trade).toBe('Electrician');                           // …also in the browser's storage
    expect(stored().newIds).toEqual(['e1']);
  });

  it('this tab takes over a change made in another tab as soon as it happens', async () => {
    useSearchWatchStore.getState().saveSearch(U, painter, [], LONG_AGO);

    otherTabSaves({ [U]: entryOfSearch(electrician, { newIds: ['e1'], seenIds: ['e1'] }) });
    window.dispatchEvent(new StorageEvent('storage', { key: SEARCH_WATCH_KEY }));
    await Promise.resolve();

    expect(entry().search.trade).toBe('Electrician');
    expect(entry().newIds).toEqual(['e1']);
  });

  it('a change to some other stored value is ignored', async () => {
    useSearchWatchStore.getState().saveSearch(U, painter, [], LONG_AGO);
    const before = entry();

    window.dispatchEvent(new StorageEvent('storage', { key: 'tl-ui' }));
    await Promise.resolve();

    expect(entry()).toBe(before);
  });

  it('"Dismiss" in the other tab is not undone by this tab\'s check', async () => {
    // this tab still shows the news; the other tab dismissed it
    useSearchWatchStore.setState({ byUser: { [U]: entryOfSearch(painter, { seenIds: ['p2'], newIds: ['p2'], checkedAt: LONG_AGO }) } });
    otherTabSaves({ [U]: entryOfSearch(painter, { seenIds: ['p2'], newIds: [], checkedAt: LONG_AGO }) });
    serverAnswers(['p2']);

    expect(await checkSavedSearch()).toBe(0);

    expect(entry().newIds).toEqual([]);
    expect(stored().newIds).toEqual([]);
  });

  it('the saved search was removed in the other tab: nothing is asked', async () => {
    useSearchWatchStore.getState().saveSearch(U, painter, [], LONG_AGO);
    otherTabSaves({});
    serverAnswers(['p1']);

    expect(await checkSavedSearch()).toBe(0);
    expect(asked).toEqual([]);
  });
});

describe('B2 — one check for all tabs', () => {
  it('the other tab has just made the check: this tab asks nothing and announces nothing', async () => {
    useSearchWatchStore.getState().saveSearch(U, painter, [], LONG_AGO);        // this tab thinks a check is due
    otherTabSaves({ [U]: entryOfSearch(painter, { checkedAt: Date.now() - 1000, seenIds: ['p1'], newIds: ['p1'] }) });
    serverAnswers(['p1']);

    expect(await checkSavedSearch()).toBe(0);

    expect(asked).toEqual([]);
    expect(entry().newIds).toEqual(['p1']);            // the other tab's news is shown here too (the banner)
  });

  it('a check is only made when it is due (an hour after the search / the last check)', async () => {
    useSearchWatchStore.getState().saveSearch(U, painter, [], Date.now() - HOUR_MS + 60000);
    serverAnswers(['p1']);

    expect(await checkSavedSearch()).toBe(0);
    expect(asked).toEqual([]);
  });

  it('runs under the lock that all tabs share', async () => {
    const request = vi.fn((_name, run) => Promise.resolve().then(run));
    navigator.locks = { request };
    useSearchWatchStore.getState().saveSearch(U, painter, [], LONG_AGO);
    serverAnswers(['p1']);

    expect(await checkSavedSearch()).toBe(1);

    expect(request).toHaveBeenCalledTimes(1);
    expect(request.mock.calls[0][0]).toBe('tl-search-watch-check');
  });

  it('two tabs fire at the same moment: one request, one announcement', async () => {
    // a lock like the browser's: one holder at a time, the others wait in line
    let line = Promise.resolve();
    navigator.locks = { request: (_name, run) => { const mine = line.then(run); line = mine.catch(() => {}); return mine; } };
    useSearchWatchStore.getState().saveSearch(U, painter, [], LONG_AGO);
    serverAnswers(['p1']);

    const [first, second] = await Promise.all([checkSavedSearch(), checkSavedSearch()]);

    expect(asked).toHaveLength(1);
    expect([first, second]).toEqual([1, 0]);
    expect(entry().newIds).toEqual(['p1']);
  });

  it('a browser without the lock still works (as before)', async () => {
    expect(navigator.locks).toBeUndefined();
    useSearchWatchStore.getState().saveSearch(U, painter, [], LONG_AGO);
    serverAnswers(['p1']);
    expect(await checkSavedSearch()).toBe(1);
  });

  it('a lock that fails never throws', async () => {
    navigator.locks = { request: () => Promise.reject(new Error('locks unavailable')) };
    useSearchWatchStore.getState().saveSearch(U, painter, [], LONG_AGO);
    expect(await checkSavedSearch()).toBe(0);
  });
});

describe('B5 — an answer is only written onto the search it was asked for', () => {
  it('a new search made while the server was answering: the old answer is dropped', async () => {
    let release;
    const delay = new Promise((r) => { release = r; });
    useSearchWatchStore.getState().saveSearch(U, painter, [], LONG_AGO);
    serverAnswers(['p1', 'p2', 'p3'], { delay });

    const check = checkSavedSearch();
    await vi.waitFor(() => expect(asked).toHaveLength(1));
    useSearchWatchStore.getState().saveSearch(U, electrician, []);              // the user searches Electrician meanwhile
    release();

    expect(await check).toBe(0);
    expect(entry()).toMatchObject({ search: { trade: 'Electrician' }, newIds: [], seenIds: [], checkedAt: null });
  });

  it('a failed check does not touch a newer search either', async () => {
    useSearchWatchStore.getState().saveSearch(U, painter, [], LONG_AGO);
    server.use(http.get(`${API}/contractor/sites/s1/find-trades`, async () => {
      useSearchWatchStore.getState().saveSearch(U, electrician, []);            // replaced while the request was running
      return HttpResponse.json({ message: 'Site not found' }, { status: 404 });
    }));

    expect(await checkSavedSearch()).toBe(0);
    expect(entry()).toMatchObject({ search: { trade: 'Electrician' }, checkedAt: null });   // not forgotten, not stamped
  });
});

describe('B1 — every search that is run has its own id', () => {
  it('a trade search: saved with an id, and the results page gets the same one', async () => {
    server.use(http.get(`${API}/contractor/sites/s1/find-trades`, () => HttpResponse.json({ results: [], total: 0, requiredDate: null, nearest: null })));
    const { id: _old, ...filters } = painter;

    const first  = await runTradeSearch(filters);
    const second = await runTradeSearch(first.state.search);        // the same filters again (e.g. "See them")

    expect(first.state.search.id).toEqual(expect.any(String));
    expect(second.state.search.id).toEqual(expect.any(String));
    expect(second.state.search.id).not.toBe(first.state.search.id);
    expect(entry().search.id).toBe(second.state.search.id);
  });

  it('a job search: saved with an id, and the results page gets the search', async () => {
    signInAsTrade();
    server.use(http.get(`${API}/trade/find-jobs`, () => HttpResponse.json({ results: [], professionality: 'Painter', hourlyRate: 50 })));

    const { state } = await runJobSearch({ distance: 25, unit: 'mi', minGrade: null, siteType: null });

    expect(state.search).toMatchObject({ kind: 'jobs', distance: 25, unit: 'mi', trade: 'Painter' });
    expect(state.search.id).toEqual(expect.any(String));
    expect(useSearchWatchStore.getState().byUser.trade1.search.id).toBe(state.search.id);
  });
});
