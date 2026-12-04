import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, act, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

/**
 * Deposit: the card hold is placed at Stripe first, then the hold is saved to
 * the booking on our server (confirmDeposit). When that second step failed the
 * popup only logged the error and closed as if everything had worked — the
 * contractor's card was held, the booking still said "no deposit", and the
 * trade pro could not start. Now the popup stays open, says what happened, and
 * "Try again" repeats ONLY the save (the card is not held a second time).
 */

const confirmDeposit = vi.fn();
vi.mock('../../../api/contractor.js', () => ({ confirmDeposit: (...a) => confirmDeposit(...a) }));
vi.mock('../../shared/Tip.jsx',   () => ({ default: ({ children }) => children }));
vi.mock('../../shared/Intro.jsx', () => ({ default: ({ children }) => <p>{children}</p> }));

const { default: StripePaymentModal } = await import('../StripePaymentModal.jsx');

// A stand-in for Stripe.js: the card form is "ready" at once
let confirmPayment;
let fireReady;
beforeEach(() => {
  confirmDeposit.mockReset();
  confirmPayment = vi.fn().mockResolvedValue({ paymentIntent: { id: 'pi_hold_1', status: 'requires_capture' } });
  window.Stripe = vi.fn(() => ({
    elements: () => ({
      create: () => ({ on: (ev, fn) => { if (ev === 'ready') fireReady = fn; }, mount: vi.fn(), unmount: vi.fn() }),
    }),
    confirmPayment: (...a) => confirmPayment(...a),
  }));
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => { delete window.Stripe; vi.restoreAllMocks(); });

function open(props = {}) {
  const onSuccess = vi.fn(); const onClose = vi.fn();
  render(<StripePaymentModal clientSecret="cs_test" amount={400} tradeName="Old Tower" orderId="s9" isDeposit onSuccess={onSuccess} onClose={onClose} {...props} />);
  act(() => fireReady());
  return { onSuccess, onClose };
}

describe('StripePaymentModal — deposit hold placed but not saved to the booking', () => {
  it('the usual case: hold placed, saved, then the popup reports success and closes', async () => {
    const user = userEvent.setup();
    confirmDeposit.mockResolvedValue({ messageId: 'm1' });
    const { onSuccess, onClose } = open({ messageId: 'm1' });

    await user.click(screen.getByRole('button', { name: /Authorize Hold \$400\.00/ }));

    await waitFor(() => expect(onSuccess).toHaveBeenCalledWith(expect.objectContaining({ id: 'pi_hold_1' })));
    expect(confirmDeposit).toHaveBeenCalledWith('s9', 'pi_hold_1', 'm1');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('save failed: the popup stays open with an explanation and does NOT report success', async () => {
    const user = userEvent.setup();
    confirmDeposit.mockRejectedValue(new Error('Network Error'));
    const { onSuccess, onClose } = open();

    await user.click(screen.getByRole('button', { name: /Authorize Hold/ }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/card hold was placed, but we could not save it to the booking/);
    expect(screen.getByRole('alert')).toHaveTextContent(/will not be held a second time/);
    expect(onSuccess).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeEnabled();
  });

  it('"Try again" repeats only the save — the card is not held a second time', async () => {
    const user = userEvent.setup();
    confirmDeposit.mockRejectedValueOnce(new Error('Network Error')).mockRejectedValueOnce(new Error('Network Error')).mockResolvedValue({ messageId: 'm1' });
    const { onSuccess, onClose } = open();

    await user.click(screen.getByRole('button', { name: /Authorize Hold/ }));
    await user.click(await screen.findByRole('button', { name: 'Try again' }));     // fails again
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(onSuccess).not.toHaveBeenCalled();

    await user.click(await screen.findByRole('button', { name: 'Try again' }));     // works
    await waitFor(() => expect(onSuccess).toHaveBeenCalledWith(expect.objectContaining({ id: 'pi_hold_1' })));

    expect(confirmPayment).toHaveBeenCalledTimes(1);                                // ONE card hold
    expect(confirmDeposit).toHaveBeenCalledTimes(3);
    expect(confirmDeposit.mock.calls.every((c) => c[1] === 'pi_hold_1')).toBe(true); // always the same hold
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('a card that Stripe declines shows Stripe\'s message and saves nothing', async () => {
    const user = userEvent.setup();
    confirmPayment.mockResolvedValue({ error: { type: 'card_error', message: 'Your card was declined.' } });
    const { onSuccess } = open();

    await user.click(screen.getByRole('button', { name: /Authorize Hold/ }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Your card was declined.');
    expect(confirmDeposit).not.toHaveBeenCalled();
    expect(onSuccess).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: /Authorize Hold/ })).toBeEnabled();   // can try another card
  });
});
