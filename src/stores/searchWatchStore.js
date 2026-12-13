import { create } from 'zustand';
import { persist } from 'zustand/middleware';

/**
 * The last search of each signed-in user — kept so the app can tell them when
 * someone new matches it (review item 6: an empty search used to be a dead end).
 *
 *   byUser[userId] = {
 *     search      what was searched (see utils/savedSearch.js): a contractor's
 *                 trade search { kind: 'trades', … } or a trade pro's job
 *                 search { kind: 'jobs', … }
 *     seenIds     the ids that search has already shown or announced
 *     searchedAt  when it was run (ms)
 *     checkedAt   when the server was last asked "anyone new?" (ms), or null
 *     newIds      matches found since, not yet looked at
 *   }
 *
 * Every new search REPLACES the one before it. Kept in localStorage, under the
 * user's id, so it survives a reload and two people on one browser stay apart.
 *
 * Several tabs: each tab has its own copy in memory. When another tab changes
 * the stored one (a new search, a check, "Dismiss"), this tab reads it again
 * (see the 'storage' listener at the bottom) — otherwise a tab opened earlier
 * would write its old search back over the newer one at its next check.
 */
const useSearchWatchStore = create(
  persist(
    (set, get) => ({
      byUser: {},

      /** A search was just run: remember it (and what it found). */
      saveSearch: (userId, search, ids = [], now = Date.now()) => {
        if (!userId) return;
        set((s) => ({
          byUser: { ...s.byUser, [userId]: { search, seenIds: ids.map(String), searchedAt: now, checkedAt: null, newIds: [] } },
        }));
      },

      /** The server answered the hourly check with the ids that match now → how many are new. */
      recordCheck: (userId, ids = [], now = Date.now()) => {
        const entry = get().byUser[userId];
        if (!entry) return 0;
        const seen  = new Set(entry.seenIds);
        const fresh = [...new Set(ids.map(String))].filter((id) => !seen.has(id));
        set((s) => ({
          byUser: {
            ...s.byUser,
            [userId]: { ...entry, checkedAt: now, seenIds: [...entry.seenIds, ...fresh], newIds: [...entry.newIds, ...fresh] },
          },
        }));
        return fresh.length;
      },

      /** The check could not be made (offline, server error): try again in an hour, not at once. */
      skipCheck: (userId, now = Date.now()) => {
        const entry = get().byUser[userId];
        if (entry) set((s) => ({ byUser: { ...s.byUser, [userId]: { ...entry, checkedAt: now } } }));
      },

      /** The user looked at (or dismissed) the new matches. */
      clearNew: (userId) => {
        const entry = get().byUser[userId];
        if (entry) set((s) => ({ byUser: { ...s.byUser, [userId]: { ...entry, newIds: [] } } }));
      },

      /** The search can no longer be run (its project was deleted). */
      forget: (userId) => set((s) => {
        const { [userId]: _gone, ...rest } = s.byUser;
        return { byUser: rest };
      }),
    }),
    { name: 'tl-search-watch' },
  ),
);

export const SEARCH_WATCH_KEY = 'tl-search-watch';

/** Reads the saved search again from the browser's storage (another tab may have changed it). */
export const reloadSearchWatch = () => Promise.resolve(useSearchWatchStore.persist.rehydrate());

// Another tab wrote the saved search → take it over here
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key === SEARCH_WATCH_KEY) reloadSearchWatch();
  });
}

export default useSearchWatchStore;
