import { describe, it, expect, beforeEach } from 'vitest';
import { screen, within, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { server } from '../../../test/server.js';
import { API } from '../../../test/mocks/handlers.js';
import { renderWithProviders, signInAsTrade, setLang } from '../../../test/utils.jsx';
import PayoutModal from '../PayoutModal.jsx';

/**
 * N26 — the payout popup added the money still being collected to the amount:
 * "Pay out $620.00" for a wallet with $360 available and $260 being collected.
 * The server pays out the available balance only ($360) and nothing said why.
 */

const BANK = { last4: '6789', bankName: 'STRIPE TEST BANK' };
const wallet = (extra) => ({ hasAccount: true, available: 360, pending: 0, onHold: 0, earned: 720, bank: BANK, ...extra });
const open = (w) => renderWithProviders(<PayoutModal wallet={w} onClose={() => {}} onPaid={() => {}} />);
const dialog = () => within(screen.getByRole('dialog'));
const amount = () => screen.getByTestId('payout-amount').textContent;

beforeEach(() => { signInAsTrade(); });

describe('N26 — the payout popup shows what will really be paid', () => {
  it('$360 available + $260 being collected → "Pay out $360.00", and the $260 is named as not included', () => {
    open(wallet({ onHold: 260 }));

    expect(amount()).toBe('$360.00');
    expect(dialog().getByRole('button', { name: 'Pay out $360.00' })).toBeInTheDocument();
    expect(screen.queryByText(/\$620\.00/)).not.toBeInTheDocument();
    expect(screen.getByTestId('payout-not-included')).toHaveTextContent('Not included in this payout: $260.00 still being collected');
  });

  it('money that is clearing is named as not included too', () => {
    open(wallet({ onHold: 260, pending: 50 }));
    expect(amount()).toBe('$360.00');
    expect(screen.getByTestId('payout-not-included')).toHaveTextContent('$260.00 still being collected · $50.00 clearing at Stripe');
  });

  it('nothing else pending → no extra line', () => {
    open(wallet());
    expect(amount()).toBe('$360.00');
    expect(screen.queryByTestId('payout-not-included')).not.toBeInTheDocument();
  });

  it('nothing available, $260 being collected → no "Pay out $…" promise; the button checks again', () => {
    open(wallet({ available: 0, onHold: 260 }));

    // The big number is what goes out now; the $260 is only mentioned, small
    expect(dialog().getByText('To pay out now')).toBeInTheDocument();
    expect(amount()).toBe('$0.00');
    expect(dialog().getByTestId('payout-not-yet')).toHaveTextContent('$260.00 still being collected');
    expect(dialog().queryByRole('button', { name: /pay out \$/i })).not.toBeInTheDocument();
    expect(dialog().getByRole('button', { name: 'Check again' })).toBeInTheDocument();
    expect(dialog().getByText(/still being collected and cannot be sent to your bank yet/i)).toBeInTheDocument();
  });

  it('first payout asks for the bank; once saved, later payouts only confirm', () => {
    open(wallet({ available: 360, bank: null }));
    expect(dialog().getAllByRole('textbox')).toHaveLength(2);                 // routing + account
    expect(dialog().getByLabelText(/tradelink password/i)).toBeInTheDocument();
  });

  it('with a saved bank: no routing / account / password fields', () => {
    open(wallet({ available: 360 }));
    expect(dialog().queryAllByRole('textbox')).toHaveLength(0);
    expect(dialog().queryByLabelText(/tradelink password/i)).not.toBeInTheDocument();
    expect(dialog().getByText(/6789/)).toBeInTheDocument();
    expect(dialog().getByRole('button', { name: 'Pay out $360.00' })).toBeInTheDocument();
  });

  it('nothing available and no bank yet → the button saves the bank', () => {
    open(wallet({ available: 0, onHold: 260, bank: null }));
    expect(dialog().getByRole('button', { name: 'Save bank account' })).toBeInTheDocument();
  });

  it('unknown balance (provider unreachable) is not shown as money', () => {
    open(wallet({ available: null, onHold: 260 }));
    expect(amount()).toBe('$0.00');
    expect(dialog().queryByRole('button', { name: /pay out \$/i })).not.toBeInTheDocument();
  });

  it('after the payout: the amount Stripe sent, and the server\'s note about what was left out', async () => {
    server.use(http.post(`${API}/trade/wallet/payout`, () => HttpResponse.json({
      payout: { id: 'po_1', amount: 360, status: 'pending', arrivalDate: '2026-12-08' }, bank: BANK,
      undelivered: 260,
      note: '$260.00 of your earnings could not be moved into your wallet just now: The money is not available for payout yet. Please try again later.',
    })));
    const user = userEvent.setup();
    open(wallet({ onHold: 260 }));

    await user.click(dialog().getByRole('button', { name: 'Pay out $360.00' }));

    expect(await dialog().findByText(/payout on its way/i)).toBeInTheDocument();
    expect(dialog().getByText(/\$360\.00 is being sent to ••6789/)).toBeInTheDocument();
    expect(dialog().getByText(/\$260\.00 of your earnings could not be moved into your wallet/)).toBeInTheDocument();
  });

  it('"no money yet" from the server shows its reason', async () => {
    server.use(http.post(`${API}/trade/wallet/payout`, () => HttpResponse.json({
      code: 'no_funds', bank: BANK, undelivered: 260,
      message: 'There is no money in your wallet to pay out yet. $260.00 of your earnings could not be moved into your wallet just now: Our payment provider could not move it right now.',
    }, { status: 400 })));
    const user = userEvent.setup();
    open(wallet({ available: 0, onHold: 260 }));

    await user.click(dialog().getByRole('button', { name: 'Check again' }));

    await waitFor(() => expect(dialog().getByText(/could not be moved into your wallet just now/)).toBeInTheDocument());
  });

  it('Spanish', () => {
    setLang('es');
    open(wallet({ onHold: 260 }));
    expect(dialog().getByRole('button', { name: 'Retirar $360.00' })).toBeInTheDocument();
    expect(screen.getByTestId('payout-not-included')).toHaveTextContent('No incluido en este retiro: $260.00 aún por cobrar');
  });
});
