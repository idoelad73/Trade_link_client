import api from './axios.js';

// Trade pro wallet — earnings collect in their Stripe account; manual payout to bank
export const getWallet     = ()     => api.get('/trade/wallet').then(r => r.data);
// body: { bankToken?: 'btok_…', password?: string, acceptStripeTerms?: true }
export const requestPayout = (body) => api.post('/trade/wallet/payout', body).then(r => r.data);
// → { url } — a one-time link to Stripe's own page for identity details
export const createVerifyLink = (password) => api.post('/trade/wallet/verify-link', { password }).then(r => r.data);
