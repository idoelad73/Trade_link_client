import { useEffect } from 'react';
import useAuthStore from '../../stores/authStore.js';
import useUIStore from '../../stores/uiStore.js';
import useSearchWatchStore from '../../stores/searchWatchStore.js';
import { HOUR_MS, checkSavedSearch, currentUserId, newMatchesText } from '../../utils/savedSearch.js';
import { toast } from '../../utils/toast.js';

/**
 * Once an hour, asks the server whether anyone new matches the signed-in
 * user's last search (a contractor's trade search, a trade pro's job search)
 * and tells them when someone does. Mounted once for the whole app (main.jsx);
 * draws nothing. The dashboards show the same news as a banner
 * (NewMatchesBanner) until the user looks at it.
 *
 * The first check is an hour after the search. If the app was closed
 * meanwhile, a check that is overdue runs as soon as it is opened again.
 */
export default function SearchWatcher() {
  const userId = useAuthStore((s) => currentUserId(s));
  const entry  = useSearchWatchStore((s) => (userId ? s.byUser[userId] : null) ?? null);
  const dueAt  = entry ? (entry.checkedAt ?? entry.searchedAt) + HOUR_MS : null;

  useEffect(() => {
    if (!userId || dueAt == null) return undefined;
    const timer = setTimeout(async () => {
      // recordCheck / skipCheck move checkedAt → dueAt changes → this effect
      // runs again and schedules the next hour. (So the effect's own clean-up
      // has already run by the time the answer is here — the news must not
      // depend on it. Only a sign-out meanwhile makes it pointless.)
      const fresh = await checkSavedSearch(userId);
      if (fresh <= 0 || currentUserId() !== userId) return;
      const now = useSearchWatchStore.getState().byUser[userId];
      toast.info(`🔔 ${newMatchesText(now, useUIStore.getState().lang)}`, { duration: 10000 });
    }, Math.max(0, dueAt - Date.now()));
    return () => clearTimeout(timer);
  }, [userId, dueAt]);

  return null;
}
