import { findTradesForSite, watchTradesForSite } from '../api/contractor.js';
import { findJobs, watchJobs } from '../api/trade.js';
import useSearchWatchStore, { reloadSearchWatch } from '../stores/searchWatchStore.js';
import useAuthStore from '../stores/authStore.js';
import { withTabLock } from './tabLock.js';

/**
 * Running a search, remembering it, and asking later whether anyone new
 * matches it (review items 6 and 7).
 *
 * Every search of the app goes through runTradeSearch / runJobSearch, so the
 * "last search" in stores/searchWatchStore.js is always the latest one.
 */

export const HOUR_MS      = 60 * 60 * 1000;   // how often the last search is checked again
export const MAX_DISTANCE = 200;              // the largest radius the search slider offers
export const MIN_DISTANCE = 5;                // … and the smallest

// Every search that is run gets its own id — so a results page can tell
// whether ITS search is still the one being watched (hooks/useSearchWatched.js),
// and the answer of a check is never written onto a different, newer search.
const newSearchId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

export const currentUserId = (state = useAuthStore.getState()) =>
  (state.isAuthenticated && (state.user?._id ?? state.user?.id)) || null;

/**
 * The signed-in user's last search when it is of this kind ('trades' | 'jobs'),
 * else null. The dashboards start their search filters from it, so "Refine
 * search" comes back to the filters that were used — not to the defaults.
 */
export function lastSearchOf(kind, userId = currentUserId()) {
  const search = userId ? useSearchWatchStore.getState().byUser?.[userId]?.search : null;
  return search?.kind === kind ? search : null;
}

/** A saved radius as a value the slider can show (a step of 5 between 5 and 200); 25 when there is none. */
export function sliderDistance(value, fallback = 25) {
  const n = Number(value);
  if (value == null || !Number.isFinite(n)) return fallback;
  return Math.min(MAX_DISTANCE, Math.max(MIN_DISTANCE, Math.round(n / 5) * 5));
}

/** A saved "at most / at least" filter as a slider value: null (= any) → `any` */
export function sliderLimit(value, any, max) {
  const n = Number(value);
  return value != null && Number.isFinite(n) && n > 0 ? Math.min(max, n) : any;
}

export const searchUnit = (value) => (value === 'km' ? 'km' : 'mi');

/**
 * Contractor: trade pros near a project.
 * @param search { siteId, siteName, siteAddress, trade, tradeEntry, distance, unit,
 *                 maxRate (null = any), minRating (null = any), directSearch, mySiteNames }
 * @returns { data, path, state } — where to show the results
 */
export async function runTradeSearch(search) {
  const data = await findTradesForSite(search.siteId, search.trade, search.distance, search.unit, search.maxRate, search.minRating);
  const saved = { ...search, kind: 'trades', id: newSearchId() };
  useSearchWatchStore.getState().saveSearch(currentUserId(), saved, (data.results ?? []).map((p) => p._id));
  return {
    data,
    path: '/dashboard/contractor/trade-search',
    state: {
      results:      data.results ?? [],
      siteName:     search.siteName,
      siteAddress:  search.siteAddress,
      siteId:       search.siteId,
      trade:        search.trade,
      tradeEntry:   search.tradeEntry ?? {},
      requiredDate: search.directSearch ? null : (data.requiredDate ?? null),
      unit:         search.unit,
      mySiteNames:  search.mySiteNames ?? [],
      directSearch: !!search.directSearch,
      // Nobody found: how far the nearest matching pro is (or null)
      nearest:      data.nearest ?? null,
      // The search itself, so the results page can run it again with a wider radius
      search:       saved,
    },
  };
}

/**
 * Trade pro: open jobs near them.
 * @param search { distance, unit, minGrade (null = any), siteType (null = any) }
 */
export async function runJobSearch(search) {
  const data = await findJobs(search.distance, search.unit, search.minGrade, search.siteType);
  const saved = { ...search, kind: 'jobs', trade: data.professionality ?? '', id: newSearchId() };
  useSearchWatchStore.getState().saveSearch(currentUserId(), saved, (data.results ?? []).map((j) => j._id));
  return {
    data,
    path: '/dashboard/trade/jobs',
    state: {
      results: data.results ?? [], trade: data.professionality, hourlyRate: data.hourlyRate ?? null, unit: search.unit,
      search:  saved,   // the search itself — the page shows whether it is the one being watched
    },
  };
}

/** Runs the saved search again, whichever kind it is. */
export const runSavedSearch = (search) => (search?.kind === 'jobs' ? runJobSearch(search) : runTradeSearch(search));

const entryOf = (userId) => (userId ? useSearchWatchStore.getState().byUser?.[userId] : null) ?? null;
// Two searches are "the same one" when they carry the same id (older saved
// searches have none: then the same object content)
const sameSearch = (a, b) => !!a && !!b && (a.id || b.id ? a.id === b.id : JSON.stringify(a) === JSON.stringify(b));

/**
 * The hourly check: asks the server who matches the user's last search NOW.
 * → how many of them are new since the search (0 when nothing is saved, when
 *   it is not due, or when another tab has just made the check).
 * Never throws: a failed check is simply tried again an hour later.
 *
 * With the app open in several tabs every tab has this timer. The check runs
 * under a lock shared by all tabs, and each tab first reads the saved search
 * again: the tab that comes second finds the check already made and does
 * nothing — one request, one notification, and no old copy written back.
 */
export function checkSavedSearch(userId = currentUserId()) {
  if (!entryOf(userId)) return Promise.resolve(0);
  return withTabLock('tl-search-watch-check', async () => {
    await reloadSearchWatch();                       // what the other tabs did meanwhile
    const entry = entryOf(userId);
    if (!entry?.search) return 0;
    if ((entry.checkedAt ?? entry.searchedAt) + HOUR_MS > Date.now()) return 0;   // already checked
    const search = entry.search;
    // The answer belongs to THIS search only. If the user ran a new search
    // while the server was answering (here or in another tab), it is dropped.
    const stillThisSearch = async () => {
      await reloadSearchWatch();
      return sameSearch(entryOf(userId)?.search, search);
    };
    try {
      const { ids = [] } = search.kind === 'jobs'
        ? await watchJobs(search.distance, search.unit, search.minGrade, search.siteType)
        : await watchTradesForSite(search.siteId, search.trade, search.distance, search.unit, search.maxRate, search.minRating);
      if (!(await stillThisSearch())) return 0;
      return useSearchWatchStore.getState().recordCheck(userId, ids);
    } catch (err) {
      if (!(await stillThisSearch())) return 0;
      // The project of the search is gone → nothing left to watch
      if (err?.response?.status === 404) useSearchWatchStore.getState().forget(userId);
      else useSearchWatchStore.getState().skipCheck(userId);
      return 0;
    }
  }).catch(() => 0);
}

const PER_UNIT = { mi: 1609.344, km: 1000 };

/** Meters → the number shown to the user, in the search's unit: 24.3 mi → "24", 3.46 mi → "3.5" */
export function shownDistance(meters, unit) {
  const d = meters / (PER_UNIT[unit] ?? PER_UNIT.mi);
  return d < 10 ? String(Math.round(d * 10) / 10) : String(Math.round(d));
}

/**
 * The radius to offer when the nearest pro is `meters` away: the next step of
 * 5 that reaches them — or null when even the largest radius does not.
 */
export function widerDistance(meters, unit) {
  const d = meters / (PER_UNIT[unit] ?? PER_UNIT.mi);
  let wider = Math.ceil(d / 5) * 5;
  if (wider - d < 0.05) wider += 5;          // right on the edge: go one step further
  return wider > MAX_DISTANCE ? null : wider;
}

/**
 * "2 new Painter professionals now match your last search near "Tower"."  (contractor)
 * "1 new project for Painter now matches your last search."               (trade pro —
 *  any project that newly matches, from a new contractor or an existing one)
 */
export function newMatchesText(entry, lang = 'en') {
  const n = entry?.newIds?.length ?? 0;
  const s = entry?.search ?? {};
  const trade = s.trade || '';
  if (s.kind === 'jobs') {
    return lang === 'es'
      ? `${n} ${n === 1 ? 'nuevo proyecto' : 'nuevos proyectos'}${trade ? ` para ${trade}` : ''} ${n === 1 ? 'coincide' : 'coinciden'} ahora con tu última búsqueda.`
      : `${n} new project${n === 1 ? '' : 's'}${trade ? ` for ${trade}` : ''} now match${n === 1 ? 'es' : ''} your last search.`;
  }
  return lang === 'es'
    ? `${n} ${n === 1 ? 'nuevo profesional' : 'nuevos profesionales'} de ${trade} ${n === 1 ? 'coincide' : 'coinciden'} ahora con tu última búsqueda cerca de "${s.siteName ?? ''}".`
    : `${n} new ${trade} professional${n === 1 ? '' : 's'} now match${n === 1 ? 'es' : ''} your last search near "${s.siteName ?? ''}".`;
}
