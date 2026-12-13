import { describe, it, expect, beforeEach } from 'vitest';
import useSearchWatchStore from '../searchWatchStore.js';

// Review item 6 — the last search of each user is kept (Zustand, in
// localStorage) so the app can say when someone new matches it.

const store = () => useSearchWatchStore.getState();
const entry = (id = 'u1') => store().byUser[id];
const SEARCH = { kind: 'trades', siteId: 's1', trade: 'Painter', distance: 25, unit: 'mi' };

beforeEach(() => { useSearchWatchStore.setState({ byUser: {} }); localStorage.clear(); });

describe('searchWatchStore', () => {
  it('remembers a search and what it found', () => {
    store().saveSearch('u1', SEARCH, ['p1', 'p2'], 1000);
    expect(entry()).toEqual({ search: SEARCH, seenIds: ['p1', 'p2'], searchedAt: 1000, checkedAt: null, newIds: [] });
  });

  it('every new search replaces the one before it', () => {
    store().saveSearch('u1', SEARCH, ['p1'], 1000);
    store().recordCheck('u1', ['p1', 'p9'], 2000);
    store().saveSearch('u1', { ...SEARCH, trade: 'Plumber' }, [], 3000);

    expect(entry().search.trade).toBe('Plumber');
    expect(entry()).toMatchObject({ seenIds: [], newIds: [], searchedAt: 3000, checkedAt: null });
  });

  it('a check reports only the ids not seen before — and never the same one twice', () => {
    store().saveSearch('u1', SEARCH, ['p1'], 1000);

    expect(store().recordCheck('u1', ['p1'], 2000)).toBe(0);
    expect(store().recordCheck('u1', ['p1', 'p2', 'p3'], 3000)).toBe(2);
    expect(entry().newIds).toEqual(['p2', 'p3']);
    expect(store().recordCheck('u1', ['p1', 'p2', 'p3'], 4000)).toBe(0);     // already announced
    expect(store().recordCheck('u1', ['p3', 'p4', 'p4'], 5000)).toBe(1);
    expect(entry().newIds).toEqual(['p2', 'p3', 'p4']);
    expect(entry().checkedAt).toBe(5000);
  });

  it('an empty search: whoever turns up is new', () => {
    store().saveSearch('u1', SEARCH, [], 1000);
    expect(store().recordCheck('u1', ['p7'], 2000)).toBe(1);
  });

  it('looking at the news clears it but keeps the search', () => {
    store().saveSearch('u1', SEARCH, [], 1000);
    store().recordCheck('u1', ['p7'], 2000);
    store().clearNew('u1');
    expect(entry().newIds).toEqual([]);
    expect(entry().seenIds).toEqual(['p7']);
    expect(store().recordCheck('u1', ['p7'], 3000)).toBe(0);
  });

  it('a check that could not be made only moves the clock', () => {
    store().saveSearch('u1', SEARCH, ['p1'], 1000);
    store().skipCheck('u1', 2000);
    expect(entry()).toMatchObject({ checkedAt: 2000, seenIds: ['p1'], newIds: [] });
  });

  it('each user has their own search', () => {
    store().saveSearch('u1', SEARCH, [], 1000);
    store().saveSearch('u2', { kind: 'jobs', distance: 10, unit: 'km' }, ['j1'], 1000);
    store().recordCheck('u1', ['p1'], 2000);

    expect(entry('u2')).toMatchObject({ search: { kind: 'jobs' }, seenIds: ['j1'], newIds: [] });
    store().forget('u1');
    expect(entry('u1')).toBeUndefined();
    expect(entry('u2')).toBeDefined();
  });

  it('nothing happens for nobody / an unknown user', () => {
    store().saveSearch(null, SEARCH, ['p1']);
    expect(store().byUser).toEqual({});
    expect(store().recordCheck('ghost', ['p1'])).toBe(0);
    store().clearNew('ghost'); store().skipCheck('ghost');
    expect(store().byUser).toEqual({});
  });

  it('is kept in the browser, so it survives a reload', () => {
    store().saveSearch('u1', SEARCH, ['p1'], 1000);
    const kept = JSON.parse(localStorage.getItem('tl-search-watch'));
    expect(kept.state.byUser.u1.search).toEqual(SEARCH);
  });
});
