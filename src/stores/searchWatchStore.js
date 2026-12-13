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

export default useSearchWatchStore;
