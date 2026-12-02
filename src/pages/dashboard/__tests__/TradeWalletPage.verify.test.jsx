import { describe, it, expect, vi, beforeEach } from 'vitest';
import { waitFor, fireEvent, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { server } from '../../../test/server.js';
import { API } from '../../../test/mocks/handlers.js';
import { renderWithProviders, signInAsTrade } from '../../../test/utils.jsx';
import TradeWalletPage from '../TradeWalletPage.jsx';
import { goToStripe } from '../../../utils/redirect.js';

// The real helper navigates away; here we only record where it was asked to go.
vi.mock('../../../utils/redirect.js', () => ({ goToStripe: vi.fn(() => true) }));

// W7 — when Stripe needs identity details, the trade pro can give them to Stripe
// from the wallet. Before, a refused payout ended in "contact TradeLink support".

const WALLET = {
  hasAccount: true, available: 360, pending: 0, onHold: 0, earned: 360,
  bank: { last4: '6789', bankName: 'STRIPE TEST BANK' }, payouts: [], jobs: [],
  verification: { required: false, pastDue: false, pending: false, items: [], deadline: null },
};
const NEEDED = { required: true, pastDue: false, pending: false, items: ['ssn', 'dob', 'id_document'], deadline: '2026-12-20' };
const STRIPE_URL = 'https://connect.stripe.com/setup/c/acct_w/abc';

const walletWith = (payload) => server.use(http.get(`${API}/trade/wallet`, () => HttpResponse.json(payload)));

beforeEach(() => {
  signInAsTrade();
  goToStripe.mockClear();
  goToStripe.mockReturnValue(true);
});

describe('TradeWalletPage — identity verification', () => {
  it('shows nothing about verification when Stripe needs nothing', async () => {
    walletWith(WALLET);
    const { findByTestId, queryByText } = renderWithProviders(<TradeWalletPage />);
    await findByTestId('wallet-available');
    expect(queryByText(/verify your identity/i)).toBeNull();
    expect(queryByText(/verify with stripe/i)).toBeNull();
  });

  it('also works for a wallet response without the verification field', async () => {
    const { verification: _omit, ...old } = WALLET;
    walletWith(old);
    const { findByTestId, queryByText } = renderWithProviders(<TradeWalletPage />);
    await findByTestId('wallet-available');
    expect(queryByText(/verify your identity/i)).toBeNull();
  });

  it('tells the pro what Stripe needs, in plain words, and that TradeLink never sees it', async () => {
    walletWith({ ...WALLET, verification: NEEDED });
    const { findByRole } = renderWithProviders(<TradeWalletPage />);

    const card = within(await findByRole('region', { name: /stripe needs to verify your identity/i }));
    expect(card.getByText('Social Security number')).toBeInTheDocument();
    expect(card.getByText('Date of birth')).toBeInTheDocument();
    expect(card.getByText(/photo of your government id/i)).toBeInTheDocument();
    expect(card.getByText(/please do this by/i)).toBeInTheDocument();
    expect(card.getByText(/tradelink never sees or stores your ssn/i)).toBeInTheDocument();
    expect(card.queryByText(/individual\./)).toBeNull();
  });

  it('asks for the password, then sends the pro to Stripe', async () => {
    walletWith({ ...WALLET, verification: NEEDED });
    let sentBody;
    server.use(http.post(`${API}/trade/wallet/verify-link`, async ({ request }) => {
      sentBody = await request.json();
      return HttpResponse.json({ url: STRIPE_URL });
    }));
    const { findByRole } = renderWithProviders(<TradeWalletPage />);
    const card = within(await findByRole('region', { name: /verify your identity/i }));

    fireEvent.click(card.getByRole('button', { name: /verify with stripe/i }));
    fireEvent.change(card.getByLabelText(/tradelink password/i), { target: { value: 'Passw0rd!' } });
    fireEvent.click(card.getByRole('button', { name: /continue to stripe/i }));

    await waitFor(() => expect(goToStripe).toHaveBeenCalledWith(STRIPE_URL));
    expect(sentBody).toEqual({ password: 'Passw0rd!' });
  });

  it('does not call the server without a password', async () => {
    walletWith({ ...WALLET, verification: NEEDED });
    let called = false;
    server.use(http.post(`${API}/trade/wallet/verify-link`, () => { called = true; return HttpResponse.json({ url: STRIPE_URL }); }));
    const { findByRole } = renderWithProviders(<TradeWalletPage />);
    const card = within(await findByRole('region', { name: /verify your identity/i }));

    fireEvent.click(card.getByRole('button', { name: /verify with stripe/i }));
    fireEvent.click(card.getByRole('button', { name: /continue to stripe/i }));

    expect(await card.findByText(/enter your tradelink password/i)).toBeInTheDocument();
    expect(called).toBe(false);
    expect(goToStripe).not.toHaveBeenCalled();
  });

  it('shows a wrong-password refusal and stays on the page', async () => {
    walletWith({ ...WALLET, verification: NEEDED });
    server.use(http.post(`${API}/trade/wallet/verify-link`, () =>
      HttpResponse.json({ code: 'password_incorrect', message: 'That password is not correct.' }, { status: 403 })));
    const { findByRole } = renderWithProviders(<TradeWalletPage />);
    const card = within(await findByRole('region', { name: /verify your identity/i }));

    fireEvent.click(card.getByRole('button', { name: /verify with stripe/i }));
    fireEvent.change(card.getByLabelText(/tradelink password/i), { target: { value: 'wrong' } });
    fireEvent.click(card.getByRole('button', { name: /continue to stripe/i }));

    expect(await card.findByText(/password is not correct/i)).toBeInTheDocument();
    expect(goToStripe).not.toHaveBeenCalled();
  });

  it('does not leave the page if the address is not Stripe\'s', async () => {
    walletWith({ ...WALLET, verification: NEEDED });
    goToStripe.mockReturnValue(false);                       // the helper refused the address
    server.use(http.post(`${API}/trade/wallet/verify-link`, () => HttpResponse.json({ url: 'https://evil.example/phish' })));
    const { findByRole } = renderWithProviders(<TradeWalletPage />);
    const card = within(await findByRole('region', { name: /verify your identity/i }));

    fireEvent.click(card.getByRole('button', { name: /verify with stripe/i }));
    fireEvent.change(card.getByLabelText(/tradelink password/i), { target: { value: 'Passw0rd!' } });
    fireEvent.click(card.getByRole('button', { name: /continue to stripe/i }));

    expect(await card.findByText(/could not open stripe verification/i)).toBeInTheDocument();
  });

  it('a payout refused for verification offers "Verify with Stripe" right there', async () => {
    walletWith(WALLET);                                      // the wallet did not know yet
    server.use(http.post(`${API}/trade/wallet/payout`, () => HttpResponse.json({
      code: 'verification_required',
      message: 'Stripe needs to verify your identity before this payout can be sent.',
      verification: NEEDED,
    }, { status: 409 })));
    const { findByRole, getByRole, queryByRole } = renderWithProviders(<TradeWalletPage />);

    fireEvent.click(await findByRole('button', { name: /payout/i }));
    const dialog = within(getByRole('dialog'));
    fireEvent.click(dialog.getByRole('button', { name: /pay out/i }));
    expect(await dialog.findByText(/needs to verify your identity/i)).toBeInTheDocument();
    expect(dialog.queryByText(/contact tradelink support/i)).toBeNull();

    fireEvent.click(dialog.getByRole('button', { name: /verify with stripe/i }));

    // The dialog closes and the verification step opens, ready for the password
    await waitFor(() => expect(queryByRole('dialog')).toBeNull());
    const card = within(getByRole('region', { name: /verify your identity/i }));
    expect(card.getByLabelText(/tradelink password/i)).toBeInTheDocument();
  });

  it('a payout refused for another reason offers no verification button', async () => {
    walletWith(WALLET);
    server.use(http.post(`${API}/trade/wallet/payout`, () =>
      HttpResponse.json({ code: 'payout_failed', message: 'The payout could not be sent.' }, { status: 409 })));
    const { findByRole, getByRole } = renderWithProviders(<TradeWalletPage />);

    fireEvent.click(await findByRole('button', { name: /payout/i }));
    const dialog = within(getByRole('dialog'));
    fireEvent.click(dialog.getByRole('button', { name: /pay out/i }));

    expect(await dialog.findByText(/could not be sent/i)).toBeInTheDocument();
    expect(dialog.queryByRole('button', { name: /verify with stripe/i })).toBeNull();
  });

  it('says so while Stripe is still checking the details', async () => {
    walletWith({ ...WALLET, verification: { ...WALLET.verification, pending: true } });
    const { findByText, queryByRole } = renderWithProviders(<TradeWalletPage />);
    expect(await findByText(/stripe is checking your details/i)).toBeInTheDocument();
    expect(queryByRole('button', { name: /verify with stripe/i })).toBeNull();
  });

  it('back from Stripe: thanks the pro once the details are in', async () => {
    walletWith(WALLET);
    const { findByText } = renderWithProviders(<TradeWalletPage />, { route: '/dashboard/trade/wallet?verify=done' });
    expect(await findByText(/your details were sent to stripe/i)).toBeInTheDocument();
  });

  it('back from Stripe with an expired link: offers a new one', async () => {
    walletWith(WALLET);
    const { findByText, findByRole } = renderWithProviders(<TradeWalletPage />, { route: '/dashboard/trade/wallet?verify=expired' });
    expect(await findByText(/stripe link expired/i)).toBeInTheDocument();
    expect(await findByRole('button', { name: /verify with stripe/i })).toBeInTheDocument();
  });
});
