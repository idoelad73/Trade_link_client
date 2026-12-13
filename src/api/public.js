import api from './axios.js';

/**
 * Wakes the API server as soon as the app opens. On hosting that sleeps when
 * idle, the first request waits for the server to start — that wait used to
 * begin only when the user pressed "Sign In". Asking for /health right away
 * moves it to the time they spend reading the page and typing. Never throws.
 * (The real cure is always-on hosting; this only hides part of the wait.)
 */
export const wakeServer = () => api.get('/health', { timeout: 60000 }).then(() => true, () => false);

export const getPublicSites    = (params = {}) => api.get('/sites', { params }).then(r => r.data.sites);
export const getPublicTradePros = (params = {}) => api.get('/tradepros', { params }).then(r => r.data.tradePros);

// Typical market rate per trade — fetched once per page load, then cached
let tradeRatesPromise = null;
export const getTradeRates = () => {
  tradeRatesPromise ??= api.get('/trade-rates')
    .then(r => r.data.rates)
    .catch((err) => { tradeRatesPromise = null; throw err; });
  return tradeRatesPromise;
};
