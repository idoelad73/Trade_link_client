// Leaving the app for another site, in one place so it can be checked and tested.

// Stripe's hosted pages for connected accounts live on this host only.
const STRIPE_HOSTED = /^https:\/\/connect\.stripe\.com\//;

/**
 * Sends the browser to a Stripe-hosted page. Refuses any other address — the
 * URL comes from an API response, and a wrong one must never become a redirect.
 * @returns {boolean} false when the address was refused
 */
export function goToStripe(url) {
  if (typeof url !== 'string' || !STRIPE_HOSTED.test(url)) return false;
  window.location.assign(url);
  return true;
}
