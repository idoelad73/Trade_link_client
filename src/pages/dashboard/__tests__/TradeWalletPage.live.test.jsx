import { describe, it, expect } from 'vitest';
import { act } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { server } from '../../../test/server.js';
import { API } from '../../../test/mocks/handlers.js';
import { renderWithProviders, signInAsTrade } from '../../../test/utils.jsx';
import useLiveStore from '../../../stores/liveStore.js';
import TradeWalletPage from '../TradeWalletPage.jsx';

// When money clears at Stripe the server sends 'wallet:changed'; an open
// wallet page shows the new balance and Payout turns on, without a reload.

const wallet = (available, pending) => ({
  hasAccount: true, available, pending, onHold: 0, earned: 142.4,
  bank: { last4: '6789', bankName: 'STRIPE TEST BANK' }, jobs: [], payouts: [],
});

describe('TradeWalletPage — live balance', () => {
  it('money that clears while the page is open shows up and enables Payout', async () => {
    let current = wallet(0, 142.4);
    server.use(http.get(`${API}/trade/wallet`, () => HttpResponse.json(current)));
    signInAsTrade();
    const { findByTestId, findByRole } = renderWithProviders(<TradeWalletPage />);

    expect(await findByTestId('wallet-available')).toHaveTextContent('$0.00');
    expect(await findByRole('button', { name: /payout/i })).toBeDisabled();

    current = wallet(142.4, 0);
    act(() => useLiveStore.getState().bumpWallet());

    await expect.poll(async () => (await findByTestId('wallet-available')).textContent).toBe('$142.40');
    expect(await findByRole('button', { name: /payout/i })).toBeEnabled();
  });
});
