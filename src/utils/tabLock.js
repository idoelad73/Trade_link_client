/**
 * Runs `fn` while holding a lock that is shared by every open tab of the app
 * (Web Locks API) — so a job that must not run twice at the same moment runs
 * once, and the other tabs wait for it and then see its result.
 *
 * Used for: renewing the session (api/axios.js) and the hourly check of the
 * last search (utils/savedSearch.js). A browser without Web Locks simply runs
 * `fn` (as it did before); the lock is freed by the browser if a tab closes.
 */
export function withTabLock(name, fn) {
  const locks = typeof navigator !== 'undefined' ? navigator.locks : null;
  if (!locks?.request) return Promise.resolve().then(fn);
  return locks.request(name, () => fn());
}
