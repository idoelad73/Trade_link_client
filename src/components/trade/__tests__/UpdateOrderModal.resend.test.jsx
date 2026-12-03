import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders, signInAsTrade, setLang } from '../../../test/utils.jsx';

/**
 * After a contractor rejects the submitted hours, the trade pro corrects them
 * with "Update Order". That popup used to send only the project and the hours:
 *  - the number of workers was dropped, so a 3-worker job was billed as 1;
 *  - a Quick Search job (no project) had nothing to identify it, so the server
 *    always answered "siteId or contractorId is required".
 * Now the new order is sent for the same team, and a Quick Search job is sent
 * to its contractor.
 */

vi.mock('../../../api/trade.js', () => ({ submitWorkLog: vi.fn(), getPaymentApproved: vi.fn() }));
const { submitWorkLog, getPaymentApproved } = await import('../../../api/trade.js');
const { default: UpdateOrderModal }         = await import('../UpdateOrderModal.jsx');
const { default: TradePaymentApprovedPage } = await import('../../../pages/dashboard/TradePaymentApprovedPage.jsx');

const hoursInput = () => screen.getByPlaceholderText('0.00');
const send       = (user) => user.click(screen.getByRole('button', { name: /send for approval/i }));

beforeEach(() => {
  submitWorkLog.mockReset();
  getPaymentApproved.mockReset();
  submitWorkLog.mockResolvedValue({});
  signInAsTrade();
  setLang('en');
});

describe('UpdateOrderModal — sending rejected hours again', () => {
  it('project job with 3 workers: the new order keeps the 3 workers', async () => {
    const user = userEvent.setup();
    renderWithProviders(
      <UpdateOrderModal siteId="s1" contractorId="c1" siteName="Tower One" date="2027-01-15"
        hourlyRate={50} workersNo={3} onClose={vi.fn()} onSent={vi.fn()} />
    );

    expect(screen.getByText('Workers')).toBeInTheDocument();
    await user.type(hoursInput(), '5');
    expect(screen.getByText('$750.00')).toBeInTheDocument();          // 5 h × $50 × 3 workers

    await send(user);
    await waitFor(() => expect(submitWorkLog).toHaveBeenCalledTimes(1));
    expect(submitWorkLog).toHaveBeenCalledWith({ siteId: 's1', date: '2027-01-15', totalSeconds: 18000, workers_no: 3 });
  });

  it('Quick Search job (no project): the order is sent to the contractor', async () => {
    const user = userEvent.setup();
    renderWithProviders(
      <UpdateOrderModal siteId={null} contractorId="c1" siteName="Acme Build" date="2027-01-15"
        hourlyRate={40} workersNo={2} onClose={vi.fn()} onSent={vi.fn()} />
    );

    await user.type(hoursInput(), '2.5');
    await send(user);
    await waitFor(() => expect(submitWorkLog).toHaveBeenCalledTimes(1));
    expect(submitWorkLog).toHaveBeenCalledWith({ contractorId: 'c1', date: '2027-01-15', totalSeconds: 9000, workers_no: 2 });
  });

  it('a single-worker order is sent for 1 worker and shows hours × rate', async () => {
    const user = userEvent.setup();
    renderWithProviders(
      <UpdateOrderModal siteId="s1" siteName="Tower One" date="2027-01-15"
        hourlyRate={50} onClose={vi.fn()} onSent={vi.fn()} />
    );

    expect(screen.queryByText('Workers')).not.toBeInTheDocument();
    await user.type(hoursInput(), '4');
    expect(screen.getByText('$200.00')).toBeInTheDocument();
    await send(user);
    await waitFor(() => expect(submitWorkLog).toHaveBeenCalledWith({ siteId: 's1', date: '2027-01-15', totalSeconds: 14400, workers_no: 1 }));
  });
});

describe('Payment Notices page — "Update Order" on a rejected row', () => {
  const rejectedRow = (extra) => ({
    _id: 'r1', _isRejected: true, date: '2027-01-15', createdAt: '2026-12-01T10:00:00Z',
    contractor_id: { _id: 'c1', companyName: 'Acme Build' },
    actual_hours: 9, hourly_rate: 50, order_sum: 900, ...extra,
  });

  async function openUpdate(user, row) {
    getPaymentApproved.mockResolvedValue({ orders: [], rejected: [row], pending: [] });
    renderWithProviders(<TradePaymentApprovedPage />);
    await user.click(await screen.findByRole('button', { name: /update order/i }));
  }

  it('project job: the popup gets the project and the team size of the rejected order', async () => {
    const user = userEvent.setup();
    await openUpdate(user, rejectedRow({ site_id: { _id: 's1', name: 'Tower One', address: '3 Main St' }, workers_no: 2 }));

    await user.type(hoursInput(), '8');
    await send(user);
    await waitFor(() => expect(submitWorkLog).toHaveBeenCalledWith({ siteId: 's1', date: '2027-01-15', totalSeconds: 28800, workers_no: 2 }));
  });

  it('Quick Search job: the popup shows the contractor and sends the order to them', async () => {
    const user = userEvent.setup();
    await openUpdate(user, rejectedRow({ site_id: null, workers_no: 3 }));

    expect(screen.getAllByText('Acme Build').length).toBeGreaterThan(1);   // row + popup
    await user.type(hoursInput(), '6');
    await send(user);
    await waitFor(() => expect(submitWorkLog).toHaveBeenCalledWith({ contractorId: 'c1', date: '2027-01-15', totalSeconds: 21600, workers_no: 3 }));
  });
});
