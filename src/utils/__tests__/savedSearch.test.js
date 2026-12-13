import { describe, it, expect, beforeEach } from 'vitest';
import { http, HttpResponse } from 'msw';
import { server } from '../../test/server.js';
import { API } from '../../test/mocks/handlers.js';
import { signInAsContractor, signInAsTrade } from '../../test/utils.jsx';
import useAuthStore from '../../stores/authStore.js';
import useSearchWatchStore from '../../stores/searchWatchStore.js';
import {
  runTradeSearch, runJobSearch, runSavedSearch, checkSavedSearch, widerDistance, shownDistance, newMatchesText, MAX_DISTANCE,
} from '../savedSearch.js';

// Review items 6 and 7 — every search is remembered as the user's last search,
// and the hourly check asks the server who matches it now.

const MI = 1609.344;
const entry = (id) => useSearchWatchStore.getState().byUser[id];
const TRADE_SEARCH = {
  siteId: 's1', siteName: 'Downtown Tower', siteAddress: '3 Main St', trade: 'Painter', tradeEntry: { name: 'Painter', workers_no: 2 },
  distance: 25, unit: 'mi', maxRate: 80, minRating: 4, directSearch: false, mySiteNames: ['Downtown Tower'],
};

let asked;
const query = (request) => Object.fromEntries(new URL(request.url).searchParams);
const tradesAnswer = (body) => server.use(http.get(`${API}/contractor/sites/s1/find-trades`, ({ request }) => { asked.push(query(request)); return HttpResponse.json(body); }));
const jobsAnswer   = (body) => server.use(http.get(`${API}/trade/find-jobs`, ({ request }) => { asked.push(query(request)); return HttpResponse.json(body); }));

beforeEach(() => { asked = []; useSearchWatchStore.setState({ byUser: {} }); });

describe('runTradeSearch (contractor)', () => {
  it('searches, remembers the search with what it found, and says where to show it', async () => {
    signInAsContractor();
    tradesAnswer({ results: [{ _id: 'p1' }, { _id: 'p2' }], total: 2, requiredDate: '2099-12-01', nearest: null });

    const { path, state } = await runTradeSearch(TRADE_SEARCH);

    expect(asked[0]).toMatchObject({ trade: 'Painter', distance: '25', unit: 'mi', maxRate: '80', minRating: '4' });
    expect(asked[0].watch).toBeUndefined();
    expect(path).toBe('/dashboard/contractor/trade-search');
    expect(state).toMatchObject({ siteName: 'Downtown Tower', siteId: 's1', trade: 'Painter', requiredDate: '2099-12-01', unit: 'mi', nearest: null });
    expect(state.results).toHaveLength(2);
    expect(state.search).toMatchObject({ kind: 'trades', distance: 25, maxRate: 80 });

    expect(entry('contractor1')).toMatchObject({ search: { kind: 'trades', siteId: 's1', trade: 'Painter' }, seenIds: ['p1', 'p2'], newIds: [] });
  });

  it('an empty search is remembered too, with the nearest pro passed on', async () => {
    signInAsContractor();
    tradesAnswer({ results: [], total: 0, requiredDate: null, nearest: { distanceMeters: 39000 } });

    const { state } = await runTradeSearch({ ...TRADE_SEARCH, directSearch: true });

    expect(state.nearest).toEqual({ distanceMeters: 39000 });
    expect(state.requiredDate).toBeNull();
    expect(entry('contractor1').seenIds).toEqual([]);
  });

  it('a failed search is not remembered', async () => {
    signInAsContractor();
    server.use(http.get(`${API}/contractor/sites/s1/find-trades`, () => new HttpResponse(null, { status: 500 })));
    await expect(runTradeSearch(TRADE_SEARCH)).rejects.toBeTruthy();
    expect(entry('contractor1')).toBeUndefined();
  });
});

describe('runJobSearch (trade pro)', () => {
  it('searches and remembers the search', async () => {
    signInAsTrade();
    jobsAnswer({ results: [{ _id: 'j1' }], professionality: 'Painter', hourlyRate: 50 });

    const { data, path, state } = await runJobSearch({ distance: 30, unit: 'km', minGrade: 3, siteType: 'commercial' });

    expect(asked[0]).toMatchObject({ distance: '30', unit: 'km', minGrade: '3', siteType: 'commercial' });
    expect(data.results).toHaveLength(1);
    expect(path).toBe('/dashboard/trade/jobs');
    expect(state).toMatchObject({ results: [{ _id: 'j1' }], trade: 'Painter', hourlyRate: 50, unit: 'km' });
    expect(state.search).toMatchObject({ kind: 'jobs', distance: 30, unit: 'km', minGrade: 3, siteType: 'commercial' });   // the page knows which search it shows
    expect(entry('trade1')).toMatchObject({ search: { kind: 'jobs', distance: 30, unit: 'km', minGrade: 3, siteType: 'commercial', trade: 'Painter' }, seenIds: ['j1'] });
  });

  it('runSavedSearch picks the right kind', async () => {
    signInAsTrade();
    jobsAnswer({ results: [], professionality: 'Painter', hourlyRate: 50 });
    expect((await runSavedSearch({ kind: 'jobs', distance: 10, unit: 'mi' })).path).toBe('/dashboard/trade/jobs');
  });
});

describe('checkSavedSearch — the hourly question to the server', () => {
  it('contractor: asks with the saved conditions and watch=1; reports who is new', async () => {
    signInAsContractor();
    useSearchWatchStore.getState().saveSearch('contractor1', { ...TRADE_SEARCH, kind: 'trades' }, ['p1'], 1000);
    tradesAnswer({ ids: ['p1', 'p5'], total: 2 });

    expect(await checkSavedSearch()).toBe(1);

    expect(asked[0]).toMatchObject({ watch: '1', trade: 'Painter', distance: '25', unit: 'mi', maxRate: '80', minRating: '4' });
    expect(entry('contractor1').newIds).toEqual(['p5']);
    expect(entry('contractor1').checkedAt).toBeGreaterThan(1000);
  });

  it('trade pro: asks the job search with watch=1', async () => {
    signInAsTrade();
    useSearchWatchStore.getState().saveSearch('trade1', { kind: 'jobs', distance: 30, unit: 'km', minGrade: null, siteType: 'residential' }, [], 1000);
    jobsAnswer({ ids: ['j8', 'j9'], total: 2 });

    expect(await checkSavedSearch()).toBe(2);
    expect(asked[0]).toMatchObject({ watch: '1', distance: '30', unit: 'km', siteType: 'residential' });
    expect(asked[0].minGrade).toBeUndefined();
  });

  it('nothing saved, or nobody signed in → no request', async () => {
    signInAsContractor();
    expect(await checkSavedSearch()).toBe(0);
    useAuthStore.setState({ user: null, token: null, isAuthenticated: false });
    expect(await checkSavedSearch()).toBe(0);
    expect(asked).toEqual([]);
  });

  it('a failed check never throws and is tried again later, with the search kept', async () => {
    signInAsContractor();
    useSearchWatchStore.getState().saveSearch('contractor1', { ...TRADE_SEARCH, kind: 'trades' }, ['p1'], 1000);
    server.use(http.get(`${API}/contractor/sites/s1/find-trades`, () => new HttpResponse(null, { status: 500 })));

    expect(await checkSavedSearch()).toBe(0);
    expect(entry('contractor1')).toMatchObject({ seenIds: ['p1'], newIds: [] });
    expect(entry('contractor1').checkedAt).toBeGreaterThan(1000);
  });

  it('the project was deleted → the search is dropped', async () => {
    signInAsContractor();
    useSearchWatchStore.getState().saveSearch('contractor1', { ...TRADE_SEARCH, kind: 'trades' }, [], 1000);
    server.use(http.get(`${API}/contractor/sites/s1/find-trades`, () => HttpResponse.json({ message: 'Site not found' }, { status: 404 })));

    expect(await checkSavedSearch()).toBe(0);
    expect(entry('contractor1')).toBeUndefined();
  });
});

describe('"The nearest … is X away" — the distance shown and the radius offered', () => {
  it('shownDistance', () => {
    expect(shownDistance(24.3 * MI, 'mi')).toBe('24');
    expect(shownDistance(3.46 * MI, 'mi')).toBe('3.5');
    expect(shownDistance(39000, 'km')).toBe('39');
  });

  it('widerDistance: the next step of 5 that reaches the pro', () => {
    expect(widerDistance(24.3 * MI, 'mi')).toBe(25);
    expect(widerDistance(26 * MI, 'mi')).toBe(30);
    expect(widerDistance(25 * MI, 'mi')).toBe(30);       // right on the edge → one step further
    expect(widerDistance(39000, 'km')).toBe(40);
    expect(widerDistance(199 * MI, 'mi')).toBe(MAX_DISTANCE);
  });

  it('widerDistance: nothing to offer beyond the largest radius', () => {
    expect(widerDistance(201 * MI, 'mi')).toBeNull();
    expect(widerDistance(900 * MI, 'mi')).toBeNull();
  });
});

describe('newMatchesText', () => {
  const trades = (n) => ({ newIds: Array(n).fill('x'), search: { kind: 'trades', trade: 'Painter', siteName: 'Tower' } });
  const jobs   = (n) => ({ newIds: Array(n).fill('x'), search: { kind: 'jobs', trade: 'Painter' } });

  it('contractor', () => {
    expect(newMatchesText(trades(1))).toBe('1 new Painter professional now matches your last search near "Tower".');
    expect(newMatchesText(trades(2))).toBe('2 new Painter professionals now match your last search near "Tower".');
    expect(newMatchesText(trades(2), 'es')).toBe('2 nuevos profesionales de Painter coinciden ahora con tu última búsqueda cerca de "Tower".');
  });

  it('trade pro — it is about new PROJECTS, whoever posts them', () => {
    expect(newMatchesText(jobs(1))).toBe('1 new project for Painter now matches your last search.');
    expect(newMatchesText(jobs(3))).toBe('3 new projects for Painter now match your last search.');
    expect(newMatchesText(jobs(1), 'es')).toBe('1 nuevo proyecto para Painter coincide ahora con tu última búsqueda.');
  });
});

describe('B9 — the filters of the last search, as slider values', () => {
  it('lastSearchOf: the signed-in user\'s search, only when it is of the asked kind', async () => {
    const { lastSearchOf } = await import('../savedSearch.js');
    signInAsContractor();
    expect(lastSearchOf('trades')).toBeNull();

    useSearchWatchStore.getState().saveSearch('contractor1', { kind: 'trades', trade: 'Painter', distance: 60 }, []);
    useSearchWatchStore.getState().saveSearch('someone-else', { kind: 'jobs', distance: 10 }, []);

    expect(lastSearchOf('trades')).toMatchObject({ trade: 'Painter', distance: 60 });
    expect(lastSearchOf('jobs')).toBeNull();
    expect(lastSearchOf('jobs', 'someone-else')).toMatchObject({ distance: 10 });

    useAuthStore.setState({ user: null, token: null, isAuthenticated: false });
    expect(lastSearchOf('trades')).toBeNull();
  });

  it('lastSearchOf survives a damaged store', async () => {
    const { lastSearchOf } = await import('../savedSearch.js');
    signInAsContractor();
    useSearchWatchStore.setState({ byUser: null });
    expect(lastSearchOf('trades')).toBeNull();
  });

  it('sliderDistance: a step of 5 between 5 and 200; 25 when there is none', async () => {
    const { sliderDistance } = await import('../savedSearch.js');
    expect(sliderDistance(60)).toBe(60);
    expect(sliderDistance(37)).toBe(35);
    expect(sliderDistance(1)).toBe(5);
    expect(sliderDistance(9999)).toBe(200);
    expect(sliderDistance(undefined)).toBe(25);
    expect(sliderDistance(null)).toBe(25);
    expect(sliderDistance('abc')).toBe(25);
  });

  it('sliderLimit: null means "any"', async () => {
    const { sliderLimit } = await import('../savedSearch.js');
    expect(sliderLimit(80, 300, 300)).toBe(80);
    expect(sliderLimit(null, 300, 300)).toBe(300);
    expect(sliderLimit(undefined, 0, 5)).toBe(0);
    expect(sliderLimit(0, 0, 5)).toBe(0);
    expect(sliderLimit(99, 0, 5)).toBe(5);
    expect(sliderLimit('x', 0, 5)).toBe(0);
  });

  it('searchUnit: km or miles, nothing else', async () => {
    const { searchUnit } = await import('../savedSearch.js');
    expect(searchUnit('km')).toBe('km');
    expect(searchUnit('mi')).toBe('mi');
    expect(searchUnit(undefined)).toBe('mi');
    expect(searchUnit('parsecs')).toBe('mi');
  });
});
