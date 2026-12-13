import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders, signInAsTrade, setLang } from '../../../test/utils.jsx';

/**
 * Review item 1 — "an approved booking never reaches deposit, hours or payment".
 *
 * The trade pro's side of it:
 *  • approving failed without a word (only console.error). A trade pro with no
 *    hourly rate is now refused by the server — they must be told why;
 *  • after approving they saw "Approved ✓" and nothing about what the booking
 *    was waiting for. Each answered request now says its next step;
 *  • when they offer exactly the workers that were asked for, the booking is
 *    confirmed at once — the message says the contractor is asked to pay.
 */

const toastError = vi.fn();
const toastSuccess = vi.fn();
vi.mock('../../../utils/toast.js', () => ({
  toast: { error: (...a) => toastError(...a), success: (...a) => toastSuccess(...a), warning: vi.fn(), info: vi.fn() },
}));
vi.mock('../../../api/trade.js', () => ({ getMessages: vi.fn(), approveMessage: vi.fn() }));
const { getMessages, approveMessage } = await import('../../../api/trade.js');
const { default: AvailabilityMessagesModal } = await import('../AvailabilityMessagesModal.jsx');

const quick = (extra = {}) => ({
  _id: 'm1', type: 'availability', senderType: 'contractor', status: 'pending', site: null,
  requestedDate: '2027-01-15', createdAt: '2026-12-01T10:00:00Z', workersOffered: 2,
  tradeNeeded: 'Painter', hoursPerWorker: 6, nextStep: null,
  contractor: { _id: 'c1', companyName: 'Acme Build' }, ...extra,
});

const open = (msg, lang = 'en') => {
  getMessages.mockResolvedValue([msg]);
  signInAsTrade();
  setLang(lang);
  renderWithProviders(<AvailabilityMessagesModal onClose={vi.fn()} onApproved={vi.fn()} />);
};
/** Approve the request with the number of workers the popup starts at */
async function approve(user) {
  await user.click(await screen.findByRole('button', { name: 'Approve' }));
  await user.click(screen.getByRole('button', { name: '✓ Approve' }));
}
const step = () => screen.queryByTestId('next-step');

beforeEach(() => { getMessages.mockReset(); approveMessage.mockReset(); toastError.mockReset(); toastSuccess.mockReset(); });

describe('Approving a request that the server refuses', () => {
  it('no hourly rate: shows the server\'s reason, and the request stays pending', async () => {
    const reason = 'Set your hourly rate in Trade Info first. Without it the deposit and your pay cannot be calculated, so this job cannot be booked.';
    approveMessage.mockRejectedValue({ response: { status: 409, data: { code: 'no_hourly_rate', message: reason } } });
    const user = userEvent.setup();
    open(quick());

    await approve(user);

    await waitFor(() => expect(toastError).toHaveBeenCalledWith(reason, expect.anything()));
    expect(toastSuccess).not.toHaveBeenCalled();
    expect(await screen.findByRole('button', { name: 'Approve' })).toBeInTheDocument();   // still to be answered
    expect(step()).not.toBeInTheDocument();
  });

  it('any other failure: a plain "try again" (it used to fail silently)', async () => {
    approveMessage.mockRejectedValue(new Error('Network Error'));
    const user = userEvent.setup();
    open(quick());

    await approve(user);

    await waitFor(() => expect(toastError).toHaveBeenCalledWith('Could not approve this request. Please try again.', expect.anything()));
  });
});

describe('After approving — what the booking waits for', () => {
  it('same workers as asked: "booked — the contractor is asked to pay the deposit"', async () => {
    approveMessage.mockResolvedValue({ ok: true, nextStep: 'deposit' });
    const user = userEvent.setup();
    open(quick());

    await approve(user);

    await waitFor(() => expect(toastSuccess).toHaveBeenCalledWith('✅ Booked — Acme Build is now asked to pay the deposit', expect.anything()));
    expect(approveMessage).toHaveBeenCalledWith('m1', 2);
    expect(await screen.findByTestId('next-step')).toHaveTextContent(/contractor pays the deposit/i);
    expect(step()).toHaveTextContent(/log your hours once it is paid/i);
  });

  it('a different number of workers: the contractor confirms first', async () => {
    approveMessage.mockResolvedValue({ ok: true, nextStep: 'confirm' });
    const user = userEvent.setup();
    open(quick());

    await approve(user);

    await waitFor(() => expect(toastSuccess).toHaveBeenCalledWith('✅ Availability confirmed — message sent back to Acme Build', expect.anything()));
    expect(await screen.findByTestId('next-step')).toHaveTextContent(/contractor confirms your workers/i);
  });

  it('an older server answer without a next step still marks the request approved', async () => {
    approveMessage.mockResolvedValue({ ok: true });
    const user = userEvent.setup();
    open(quick());

    await approve(user);

    await waitFor(() => expect(toastSuccess).toHaveBeenCalled());
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Approve' })).not.toBeInTheDocument());
    expect(step()).not.toBeInTheDocument();
  });
});

describe('Requests answered earlier show their step when the list opens', () => {
  it.each([
    ['confirm',   /contractor confirms your workers/i],
    ['deposit',   /contractor pays the deposit/i],
    ['no_amount', /contractor pays the deposit/i],
    ['booked',    /deposit paid — this job is booked/i],
  ])('%s', async (nextStep, text) => {
    open(quick({ status: 'approved', nextStep }));
    expect(await screen.findByTestId('next-step')).toHaveTextContent(text);
    expect(screen.queryByText(/project details appear once the contractor confirms/i)).not.toBeInTheDocument();
  });

  it('a request not answered yet has no step line — and keeps its hint', async () => {
    open(quick());
    expect(await screen.findByText(/project details appear once the contractor confirms/i)).toBeInTheDocument();
    expect(step()).not.toBeInTheDocument();
  });

  it('an unknown step from the server is ignored', async () => {
    open(quick({ status: 'approved', nextStep: 'something_new' }));
    await screen.findByText('Approved ✓');
    expect(step()).not.toBeInTheDocument();
  });

  it('Spanish', async () => {
    open(quick({ status: 'approved', nextStep: 'deposit' }), 'es');
    expect(await screen.findByTestId('next-step')).toHaveTextContent(/el contratista paga el depósito/i);
  });
});
