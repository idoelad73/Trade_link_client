import axios from 'axios';
import useAuthStore from '../stores/authStore.js';
import { withTabLock } from '../utils/tabLock.js';

const baseURL = import.meta.env.VITE_API_URL || 'http://localhost:3000/api';

const api = axios.create({
  baseURL,
  withCredentials: true, // send the httpOnly refresh cookie on /auth/* calls
});

// Request interceptor — attach the short-lived access token as a Bearer header.
api.interceptors.request.use((config) => {
  const token = useAuthStore.getState().token;
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// A 401 on one of these is terminal — bad credentials, an already-failing
// refresh, or logout. Trying to refresh-and-retry them would loop.
const NO_REFRESH = ['/auth/login', '/auth/register', '/auth/refresh', '/auth/logout'];
const skipRefresh = (url = '') => NO_REFRESH.some((p) => url.includes(p));

// Single-flight refresh. The access token is short-lived (2h) and
// POST /auth/refresh ROTATES the refresh cookie, so two concurrent refreshes
// would invalidate each other. Every 401 awaits the SAME in-flight refresh,
// then retries its original request once.
//
// The same is true ACROSS TABS: two tabs that both get a 401 (e.g. their hourly
// search checks firing together) each sent their own refresh with the same
// cookie. Both were answered, but the cookie one of them received was already
// dead — and if the browser kept that one, the next refresh failed and the
// user was signed out. So the refresh runs under a lock shared by all tabs,
// and a tab that waited for it uses the token the other tab just got.
let refreshing = null;

// The access token as the last tab stored it (zustand persist → localStorage)
function storedToken() {
  try { return JSON.parse(localStorage.getItem('tl-auth'))?.state?.token ?? null; }
  catch { return null; }
}

// Still valid for a little while? (reads the JWT's own expiry; unreadable = no)
function tokenLive(token) {
  try {
    const part = String(token).split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const { exp } = JSON.parse(atob(part));
    return typeof exp === 'number' && exp * 1000 > Date.now() + 5000;
  } catch { return false; }
}

function refreshAccessToken() {
  if (!refreshing) {
    refreshing = withTabLock('tl-auth-refresh', async () => {
      // Another tab renewed the session while this one waited for the lock:
      // take its token. Refreshing again would rotate the cookie that tab
      // just received.
      const other = storedToken();
      if (other && other !== useAuthStore.getState().token && tokenLive(other)) {
        useAuthStore.getState().setToken(other);
        return other;
      }
      // Bare axios (not `api`) so this request bypasses the interceptors below
      // and can't itself trigger the 401-retry path.
      const { data } = await axios.post(`${baseURL}/auth/refresh`, {}, { withCredentials: true });
      if (!data?.token) throw new Error('No token in refresh response');
      useAuthStore.getState().setToken(data.token);
      return data.token;
    }).finally(() => { refreshing = null; });
  }
  return refreshing;
}

// Response interceptor — on a 401, transparently refresh the access token once
// and replay the original request. If refresh fails, the session is over.
api.interceptors.response.use(
  (res) => res,
  async (error) => {
    const original = error.config;
    const status = error.response?.status;

    if (status !== 401 || !original || original._retry || skipRefresh(original.url)) {
      return Promise.reject(error);
    }

    original._retry = true;
    try {
      const token = await refreshAccessToken();
      original.headers = original.headers || {};
      original.headers.Authorization = `Bearer ${token}`;
      return api(original);
    } catch (refreshError) {
      // Only bounce a user who thought they were logged in — don't redirect an
      // anonymous caller who merely hit a protected endpoint.
      const wasAuthed = useAuthStore.getState().isAuthenticated;
      useAuthStore.getState().clearAuth();
      if (wasAuthed && typeof window !== 'undefined' && window.location.pathname !== '/') {
        window.location.assign('/');
      }
      return Promise.reject(refreshError);
    }
  }
);

export default api;
