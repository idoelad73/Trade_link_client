import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders, signInAsTrade, setLang } from '../../../test/utils.jsx';

/**
 * QA finding A2 — the trade pro changed their hourly rate after the contractor
 * asked. Saying yes no longer books the job at once: the contractor confirms
 * the new rate first. The trade pro must be told, or they wait for a deposit
 * that is not being asked for yet.
 */

const toastSuccess = vi.fn();
vi.mock('../../../utils/toast.js', () => ({
  toast: { error: vi.fn(), success: (...a) => toastSuccess(...a), warning: vi.fn(), info: vi.fn() },
}));
vi.mock('../../../api/trade.js', () => ({ getMessages: vi.fn(), approveMessage: vi.fn() }));
const { getMessages, approveMessage } = await import('../../../api/trade.js');
const { default: AvailabilityMessagesModal } = await import('../AvailabilityMessagesModal.jsx');

const request = {
  _id: 'm1', type: 'availability', senderType: 'contractor', status: 'pending', site: null,
  requestedDate: '2027-01-15', createdAt: '2026-12-01T10:00:00Z', workersOffered: 2,
  tradeNeeded: 'Painter', hoursPerWorker: 6, nextStep: null,
  contractor: { _id: 'c1', companyName: 'Acme Build' },
};
const open = (lang = 'en') => {
  getMessages.mockResolvedValue([request]);
  signInAsTrade();
  setLang(lang);
  renderWithProviders(<AvailabilityMessagesModal onClose={vi.fn()} onApproved={vi.fn()} />);
};
async function approve(user) {
  await user.click(await screen.findByRole('button', { name: 'Approve' }));
  await user.click(screen.getByRole('button', { name: '✓ Approve' }));
}

beforeEach(() => { getMessages.mockReset(); approveMessage.mockReset(); toastSuccess.mockReset(); });

describe('Approving after the trade pro changed their rate', () => {
  it('says the contractor confirms the new rate first, and shows that step', async () => {
    approveMessage.mockResolvedValue({ ok: true, nextStep: 'confirm', rateChanged: true });
    const user = userEvent.setup();
    open();

    await approve(user);

    await waitFor(() => expect(toastSuccess).toHaveBeenCalledTimes(1));
    expect(toastSuccess.mock.calls[0][0]).toMatch(/your hourly rate is not the one Acme Build saw when they asked/);
    expect(toastSuccess.mock.calls[0][0]).toMatch(/they confirm your rate before the booking is final/);
    expect(toastSuccess.mock.calls[0][0]).not.toMatch(/asked to pay the deposit/);
    expect(await screen.findByTestId('next-step')).toBeInTheDocument();
  });

  it('same rate, booked at once: the usual "asked to pay the deposit" message', async () => {
    approveMessage.mockResolvedValue({ ok: true, nextStep: 'deposit', rateChanged: false });
    const user = userEvent.setup();
    open();

    await approve(user);

    await waitFor(() => expect(toastSuccess).toHaveBeenCalledTimes(1));
    expect(toastSuccess.mock.calls[0][0]).toMatch(/asked to pay the deposit/);
    expect(toastSuccess.mock.calls[0][0]).not.toMatch(/hourly rate/);
  });

  it('a different number of workers, same rate: no word about the rate', async () => {
    approveMessage.mockResolvedValue({ ok: true, nextStep: 'confirm', rateChanged: false });
    const user = userEvent.setup();
    open();

    await approve(user);

    await waitFor(() => expect(toastSuccess).toHaveBeenCalledTimes(1));
    expect(toastSuccess.mock.calls[0][0]).not.toMatch(/hourly rate/);
  });

  it('Spanish', async () => {
    approveMessage.mockResolvedValue({ ok: true, nextStep: 'confirm', rateChanged: true });
    const user = userEvent.setup();
    open('es');

    await user.click(await screen.findByRole('button', { name: 'Aprobar' }));
    await user.click(screen.getByRole('button', { name: '✓ Approve' }));   // (the popup's button has no Spanish text)

    await waitFor(() => expect(toastSuccess).toHaveBeenCalledTimes(1));
    expect(toastSuccess.mock.calls[0][0]).toMatch(/tu tarifa por hora no es la que Acme Build vio al preguntar/);
  });
});
