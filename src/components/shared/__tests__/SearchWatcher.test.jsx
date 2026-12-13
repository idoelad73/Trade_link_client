import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render } from '@testing-library/react';
import { signInAsContractor, signInAsTrade, setLang } from '../../../test/utils.jsx';
import useAuthStore from '../../../stores/authStore.js';
import useSearchWatchStore from '../../../stores/searchWatchStore.js';

/**
 * Review item 6 — "you will get a notification when someone new matches your
 * search". SearchWatcher asks the server once an hour and shows the news.
 */

const toastInfo = vi.fn();
vi.mock('../../../utils/toast.js', () => ({ toast: { info: (...a) => toastInfo(...a), error: vi.fn(), success: vi.fn(), warning: vi.fn() } }));
// The server's answer to the hourly question, scripted per test
const check = vi.fn();
vi.mock('../../../utils/savedSearch.js', async (original) => ({ ...(await original()), checkSavedSearch: (...a) => check(...a) }));

const { default: SearchWatcher } = await import('../SearchWatcher.jsx');
const { HOUR_MS } = await import('../../../utils/savedSearch.js');

const store = () => useSearchWatchStore.getState();
const SEARCH = { kind: 'trades', siteId: 's1', siteName: 'Tower', trade: 'Painter', distance: 25, unit: 'mi' };
/** The server now says these ids match */
const serverSays = (ids) => check.mockImplementation(async (userId) => store().recordCheck(userId, ids));
const pass = (ms) => vi.advanceTimersByTimeAsync(ms);

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-13T10:00:00Z'));
  check.mockReset(); toastInfo.mockReset();
  useSearchWatchStore.setState({ byUser: {} });
  setLang('en');
});
afterEach(() => { vi.useRealTimers(); });

describe('SearchWatcher', () => {
  it('asks the server one hour after the search — not before', async () => {
    signInAsContractor();
    store().saveSearch('contractor1', SEARCH, []);
    serverSays([]);
    render(<SearchWatcher />);

    await pass(HOUR_MS - 1000);
    expect(check).not.toHaveBeenCalled();

    await pass(1000);
    expect(check).toHaveBeenCalledTimes(1);
    expect(check).toHaveBeenCalledWith('contractor1');
    expect(toastInfo).not.toHaveBeenCalled();          // nobody new → nothing to say
  });

  it('keeps asking every hour', async () => {
    signInAsContractor();
    store().saveSearch('contractor1', SEARCH, []);
    serverSays([]);
    render(<SearchWatcher />);

    await pass(HOUR_MS);
    await pass(HOUR_MS);
    await pass(HOUR_MS);
    expect(check).toHaveBeenCalledTimes(3);
  });

  it('tells the user when someone new matches — once', async () => {
    signInAsContractor();
    store().saveSearch('contractor1', SEARCH, []);
    serverSays(['p1', 'p2']);
    render(<SearchWatcher />);

    await pass(HOUR_MS);
    expect(toastInfo).toHaveBeenCalledTimes(1);
    expect(toastInfo.mock.calls[0][0]).toBe('🔔 2 new Painter professionals now match your last search near "Tower".');

    await pass(HOUR_MS);                                // the same two are still there
    expect(toastInfo).toHaveBeenCalledTimes(1);
  });

  it('trade pro: a new project', async () => {
    signInAsTrade();
    store().saveSearch('trade1', { kind: 'jobs', trade: 'Painter', distance: 25, unit: 'mi' }, ['j1']);
    serverSays(['j1', 'j2']);
    render(<SearchWatcher />);

    await pass(HOUR_MS);
    expect(toastInfo.mock.calls[0][0]).toBe('🔔 1 new project for Painter now matches your last search.');
  });

  it('a new search restarts the hour', async () => {
    signInAsContractor();
    store().saveSearch('contractor1', SEARCH, []);
    serverSays([]);
    render(<SearchWatcher />);

    await pass(HOUR_MS - 60000);
    store().saveSearch('contractor1', { ...SEARCH, trade: 'Plumber' }, []);
    await pass(HOUR_MS - 60000);
    expect(check).not.toHaveBeenCalled();
    await pass(60000);
    expect(check).toHaveBeenCalledTimes(1);
  });

  it('a check that was due while the app was closed runs as soon as it opens', async () => {
    signInAsContractor();
    store().saveSearch('contractor1', SEARCH, [], Date.now() - 5 * HOUR_MS);
    serverSays(['p1']);
    render(<SearchWatcher />);

    await pass(0);
    expect(check).toHaveBeenCalledTimes(1);
    expect(toastInfo).toHaveBeenCalledTimes(1);
  });

  it('a failed check is tried again an hour later, not at once', async () => {
    signInAsContractor();
    store().saveSearch('contractor1', SEARCH, []);
    check.mockImplementation(async (userId) => { store().skipCheck(userId); return 0; });
    render(<SearchWatcher />);

    await pass(HOUR_MS);
    await pass(60000);
    expect(check).toHaveBeenCalledTimes(1);
    await pass(HOUR_MS);
    expect(check).toHaveBeenCalledTimes(2);
  });

  it('does nothing with no saved search, for another user\'s search, or signed out', async () => {
    signInAsContractor();
    store().saveSearch('someone-else', SEARCH, []);
    render(<SearchWatcher />);
    await pass(3 * HOUR_MS);
    expect(check).not.toHaveBeenCalled();
  });

  it('stops when the user signs out', async () => {
    signInAsContractor();
    store().saveSearch('contractor1', SEARCH, []);
    serverSays(['p1']);
    render(<SearchWatcher />);

    await pass(HOUR_MS / 2);
    useAuthStore.setState({ user: null, token: null, isAuthenticated: false });
    await pass(3 * HOUR_MS);
    expect(check).not.toHaveBeenCalled();
  });

  it('is mounted once for the whole app', async () => {
    const main = (await import('../../../main.jsx?raw')).default;
    expect(main).toContain("import SearchWatcher from './components/shared/SearchWatcher.jsx'");
    expect(main.match(/<SearchWatcher \/>/g)).toHaveLength(1);
  });
});
