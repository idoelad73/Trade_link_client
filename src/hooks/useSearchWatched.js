import useAuthStore from '../stores/authStore.js';
import useSearchWatchStore from '../stores/searchWatchStore.js';
import { currentUserId } from '../utils/savedSearch.js';

/**
 * Is this search the one the app is watching for the signed-in user?
 *
 * Only the user's LATEST search is watched (every new search replaces it). An
 * empty results page may only promise "you will get a notification" while its
 * own search is that one — after a newer search (also one made in another
 * tab) the page of the older search must stop promising.
 */
export default function useSearchWatched(search) {
  const userId    = useAuthStore((s) => currentUserId(s));
  const watchedId = useSearchWatchStore((s) => (userId ? s.byUser?.[userId]?.search?.id : null) ?? null);
  return !!search?.id && watchedId === search.id;
}
