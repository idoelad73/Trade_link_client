import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { server } from '../../../test/server.js';
import { API } from '../../../test/mocks/handlers.js';
import { renderWithProviders, signInAsContractor } from '../../../test/utils.jsx';
import { confirmNext, toastFire, swalCall } from '../../../test/mocks/swal.js';

/**
 * The Payment Approvals page — the contractor must not be able to pay twice
 * from here, and must be told the truth when an approval did not go through.
 *
 *  N2  starting to approve a second order switched the first order's Approve
 *      button back on while its payment was still running
 *  N3  after paying the extra amount in the popup, a failed follow-up call made
 *      the page forget the payment — the next Approve asked for a new charge
 *  N7  the total could change after the contractor confirmed it
 */

// Stands in for the Stripe popup: one button that "pays", one that closes.
vi.mock('../../../components/contractor/StripePaymentModal.jsx', () => ({
  default: ({ amount, onSuccess, onClose }) => (
    <div data-testid="pay-popup">
      <span>Pay ${amount}</span>
      <button onClick={() => onSuccess({ id: 'pi_paid_in_popup' })}>pay now</button>
      <button onClick={onClose}>close popup</button>
    </div>
  ),
}));

const { default: PaymentApprovalsPage } = await import('../PaymentApprovalsPage.jsx');

const order = (n, extra = {}) => ({
  _id: `order${n}`, status: 'pending', date: '2026-03-02',
  actual_hours: 8, hourly_rate: 50, workers_no: 1, order_sum: 400,
  trade_id: { _id: `trade${n}`, fullName: `Pro Number${n}`, professionality: 'Painter' },
  site_id:  { _id: 'site1', name: 'Downtown Tower' },
  ...extra,
});

let listCalls;
/** GET /payment-approvals answers with each list in turn (the last one repeats). */
const withOrders = (...lists) => {
  listCalls = 0;
  server.use(http.get(`${API}/contractor/payment-approvals`, () =>
    HttpResponse.json({ orders: lists[Math.min(listCalls++, lists.length - 1)] })));
};

let sent;   // every approval PATCH the page made: { id, body }
/** PATCH answers come from `reply({ id, body, n })` → { status?, body } (or a promise of it). */
const approvals = (reply) => {
  server.use(http.patch(`${API}/contractor/payment-approvals/:orderId`, async ({ request, params }) => {
    const call = { id: params.orderId, body: await request.json(), n: sent.length };
    sent.push(call);
    const out = await reply(call);
    return HttpResponse.json(out.body ?? {}, { status: out.status ?? 200 });
  }));
};
const ok = (id) => ({ body: { deleted: true, _id: id, order: null } });

/** A promise the test resolves when it wants the server to answer. */
const gate = () => { let open; const promise = new Promise((r) => { open = r; }); return { promise, open }; };

const rowOf = async (name) => (await screen.findByText(name)).closest('div.bg-white');
const approveBtn = (row) => within(row).getByRole('button', { name: /approve/i });
const rejectBtn  = (row) => within(row).getByRole('button', { name: /reject/i });
const toasts = (icon) => toastFire.mock.calls.map(([a]) => a).filter((a) => a.icon === icon);

async function clickApprove(name) {
  const row = await rowOf(name);
  confirmNext();
  await userEvent.click(approveBtn(row));
  return row;
}

beforeEach(() => { signInAsContractor(); sent = []; });

// ─────────────────────────────────────────────────────────────────────────────
describe('N2 — a row cannot be approved twice from the page', () => {
  it('approving a second order does not switch the first order\'s button back on', async () => {
    withOrders([order(1), order(2)]);
    const g1 = gate(); const g2 = gate();
    approvals(async ({ id }) => { await (id === 'order1' ? g1 : g2).promise; return ok(id); });
    renderWithProviders(<PaymentApprovalsPage />);

    const row1 = await clickApprove('Pro Number1');
    await waitFor(() => expect(approveBtn(row1)).toBeDisabled());

    const row2 = await clickApprove('Pro Number2');
    await waitFor(() => expect(approveBtn(row2)).toBeDisabled());

    // the bug: this was enabled again as soon as order 2 started
    expect(approveBtn(row1)).toBeDisabled();
    expect(sent.map((s) => s.id)).toEqual(['order1', 'order2']);

    g1.open(); g2.open();
    await waitFor(() => expect(screen.queryByText('Pro Number1')).not.toBeInTheDocument());
    await waitFor(() => expect(screen.queryByText('Pro Number2')).not.toBeInTheDocument());
    expect(sent).toHaveLength(2);                      // one request per order, no more
  });

  it('while an approval runs, the row\'s Reject is off as well', async () => {
    withOrders([order(1)]);
    const g = gate();
    approvals(async ({ id }) => { await g.promise; return ok(id); });
    renderWithProviders(<PaymentApprovalsPage />);

    const row = await clickApprove('Pro Number1');

    await waitFor(() => expect(rejectBtn(row)).toBeDisabled());
    await userEvent.click(rejectBtn(row));
    await userEvent.click(approveBtn(row));
    expect(sent).toHaveLength(1);
    g.open();
    await waitFor(() => expect(screen.queryByText('Pro Number1')).not.toBeInTheDocument());
  });

  it('while a rejection runs, the row\'s Approve is off — and other rows still work', async () => {
    withOrders([order(1), order(2)]);
    const g = gate();
    approvals(async ({ id }) => { if (id === 'order1') await g.promise; return ok(id); });
    renderWithProviders(<PaymentApprovalsPage />);

    const row1 = await rowOf('Pro Number1');
    await userEvent.click(rejectBtn(row1));

    await waitFor(() => expect(approveBtn(row1)).toBeDisabled());
    expect(rejectBtn(row1)).toBeDisabled();
    const row2 = await rowOf('Pro Number2');
    expect(approveBtn(row2)).toBeEnabled();
    expect(sent).toEqual([{ id: 'order1', body: { status: 'rejected' }, n: 0 }]);
    g.open();
    await waitFor(() => expect(screen.queryByText('Pro Number1')).not.toBeInTheDocument());
  });

  it('the row is free again after an approval that failed', async () => {
    withOrders([order(1)]);
    approvals(() => ({ status: 500, body: { message: 'boom' } }));
    renderWithProviders(<PaymentApprovalsPage />);

    const row = await clickApprove('Pro Number1');

    await waitFor(() => expect(toasts('error')).toHaveLength(1));
    expect(approveBtn(row)).toBeEnabled();
    expect(rejectBtn(row)).toBeEnabled();
  });

  it('"already being processed" from the server is shown as it is', async () => {
    withOrders([order(1)]);
    approvals(() => ({ status: 409, body: { code: 'approval_in_progress', message: 'This request is already being processed. Please wait a moment — it will not be paid twice.' } }));
    renderWithProviders(<PaymentApprovalsPage />);

    await clickApprove('Pro Number1');

    await waitFor(() => expect(toasts('error')).toHaveLength(1));
    expect(toasts('error')[0].title).toMatch(/will not be paid twice/);
    expect(toasts('success')).toHaveLength(0);
    expect(screen.getByText('Pro Number1')).toBeInTheDocument();
  });

  it('a request handled in another tab: the page says so and refreshes', async () => {
    withOrders([order(1)], []);
    approvals(() => ({ status: 404, body: { message: 'Pending request not found' } }));
    renderWithProviders(<PaymentApprovalsPage />);

    await clickApprove('Pro Number1');

    await waitFor(() => expect(toasts('info')).toHaveLength(1));
    await waitFor(() => expect(screen.queryByText('Pro Number1')).not.toBeInTheDocument());
    expect(toasts('error')).toHaveLength(0);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('N3 — an extra payment made in the popup is not forgotten', () => {
  const NEEDS_PAYMENT = { status: 402, body: { needsOverage: true, overageAmount: 100, clientSecret: 'cs_1', piId: 'pi_paid_in_popup' } };

  it('the paid payment is sent with the follow-up call', async () => {
    withOrders([order(1)]);
    approvals(({ n, id }) => (n === 0 ? NEEDS_PAYMENT : ok(id)));
    renderWithProviders(<PaymentApprovalsPage />);

    await clickApprove('Pro Number1');
    await userEvent.click(await screen.findByRole('button', { name: 'pay now' }));

    await waitFor(() => expect(sent).toHaveLength(2));
    expect(sent[1].body).toMatchObject({ status: 'approved', overagePiId: 'pi_paid_in_popup' });
    await waitFor(() => expect(toasts('success')).toHaveLength(1));
  });

  it('the follow-up call fails → the contractor is told the card will not be charged again', async () => {
    withOrders([order(1)]);
    approvals(({ n }) => (n === 0 ? NEEDS_PAYMENT : { status: 500, body: { message: 'boom' } }));
    renderWithProviders(<PaymentApprovalsPage />);

    await clickApprove('Pro Number1');
    await userEvent.click(await screen.findByRole('button', { name: 'pay now' }));

    await waitFor(() => expect(toasts('error')).toHaveLength(1));
    expect(toasts('error')[0].title).toMatch(/payment went through/i);
    expect(toasts('error')[0].title).toMatch(/NOT be charged a second time/);
    expect(toasts('error')[0].timer).toBe(9000);
    expect(screen.getByText('Pro Number1')).toBeInTheDocument();
  });

  it('…and the next Approve presents the SAME payment instead of asking for a new one', async () => {
    withOrders([order(1)]);
    approvals(({ n, id }) => (n === 0 ? NEEDS_PAYMENT : n === 1 ? { status: 500, body: { message: 'boom' } } : ok(id)));
    renderWithProviders(<PaymentApprovalsPage />);

    await clickApprove('Pro Number1');
    await userEvent.click(await screen.findByRole('button', { name: 'pay now' }));
    await waitFor(() => expect(toasts('error')).toHaveLength(1));

    await clickApprove('Pro Number1');

    await waitFor(() => expect(sent).toHaveLength(3));
    // the bug: no payment id here → the server started a second charge
    expect(sent[2].body).toMatchObject({ status: 'approved', overagePiId: 'pi_paid_in_popup' });
    await waitFor(() => expect(toasts('success')).toHaveLength(1));
    expect(screen.queryByTestId('pay-popup')).not.toBeInTheDocument();
  });

  it('a payment the server cannot confirm is dropped — it is not sent again', async () => {
    withOrders([order(1)]);
    approvals(({ n }) => (n === 0 ? NEEDS_PAYMENT
      : n === 1 ? { status: 402, body: { code: 'payment_not_verified', message: 'We could not confirm your payment for this job, so the work was not approved. Please try again.' } }
      : NEEDS_PAYMENT));
    renderWithProviders(<PaymentApprovalsPage />);

    await clickApprove('Pro Number1');
    await userEvent.click(await screen.findByRole('button', { name: 'pay now' }));
    await waitFor(() => expect(toasts('error')).toHaveLength(1));
    expect(toasts('error')[0].title).toMatch(/could not confirm your payment/);

    await clickApprove('Pro Number1');

    await waitFor(() => expect(sent).toHaveLength(3));
    expect(sent[2].body.overagePiId).toBeUndefined();
  });

  it('the row stays locked while its payment popup is open, and is free again when it is closed', async () => {
    withOrders([order(1)]);
    approvals(() => NEEDS_PAYMENT);
    renderWithProviders(<PaymentApprovalsPage />);

    const row = await clickApprove('Pro Number1');
    await screen.findByTestId('pay-popup');

    expect(approveBtn(row)).toBeDisabled();
    expect(rejectBtn(row)).toBeDisabled();

    await userEvent.click(screen.getByRole('button', { name: 'close popup' }));
    await waitFor(() => expect(approveBtn(row)).toBeEnabled());
    expect(sent).toHaveLength(1);
  });

  it('"payment still processing" is shown as it is — no new popup', async () => {
    withOrders([order(1)]);
    approvals(() => ({ status: 409, body: { code: 'payment_processing', message: 'Your payment for this job is still being processed. Nothing was approved yet — please try again in a minute.' } }));
    renderWithProviders(<PaymentApprovalsPage />);

    await clickApprove('Pro Number1');

    await waitFor(() => expect(toasts('error')).toHaveLength(1));
    expect(toasts('error')[0].title).toMatch(/still being processed/);
    expect(screen.queryByTestId('pay-popup')).not.toBeInTheDocument();
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('N7 — the total the contractor confirmed is the total that is approved', () => {
  it('the total shown on the page is sent with the approval', async () => {
    withOrders([order(1, { order_sum: 412.5 })]);
    approvals(({ id }) => ok(id));
    renderWithProviders(<PaymentApprovalsPage />);

    await clickApprove('Pro Number1');

    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0].body).toEqual({ status: 'approved', expectedSum: 412.5 });
  });

  it('the total changed → nothing approved: the new total is announced and shown', async () => {
    withOrders([order(1)], [order(1, { hourly_rate: 60, order_sum: 480 })]);
    approvals(() => ({ status: 409, body: { code: 'amount_changed', message: 'changed', order_sum: 480, hourly_rate: 60 } }));
    renderWithProviders(<PaymentApprovalsPage />);

    await clickApprove('Pro Number1');

    await waitFor(() => expect(toasts('warning')).toHaveLength(1));
    expect(toasts('warning')[0].title).toMatch(/\$480\.00/);
    expect(toasts('warning')[0].title).toMatch(/nothing was approved/i);
    expect(toasts('success')).toHaveLength(0);
    expect(await screen.findByText('$480.00')).toBeInTheDocument();
    expect(screen.queryByText('$400.00')).not.toBeInTheDocument();
  });

  it('…and approving again sends the NEW total', async () => {
    withOrders([order(1)], [order(1, { hourly_rate: 60, order_sum: 480 })]);
    approvals(({ n, id }) => (n === 0
      ? { status: 409, body: { code: 'amount_changed', message: 'changed', order_sum: 480 } }
      : ok(id)));
    renderWithProviders(<PaymentApprovalsPage />);

    await clickApprove('Pro Number1');
    await screen.findByText('$480.00');
    await clickApprove('Pro Number1');

    await waitFor(() => expect(sent).toHaveLength(2));
    expect(sent[1].body.expectedSum).toBe(480);
    // the confirm popup the contractor saw also showed $480
    expect(swalCall(1).html).toContain('$480.00');
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('what the contractor is told (N4, N5, N6)', () => {
  it('N4 — "deposit could not be charged": the server\'s message, no success, the row stays', async () => {
    withOrders([order(1)]);
    approvals(() => ({ status: 502, body: { code: 'deposit_capture_failed', message: 'Your deposit could not be charged by the payment provider right now. Nothing was approved — please try again in a moment.' } }));
    renderWithProviders(<PaymentApprovalsPage />);

    const row = await clickApprove('Pro Number1');

    await waitFor(() => expect(toasts('error')).toHaveLength(1));
    expect(toasts('error')[0].title).toMatch(/Nothing was approved/);
    expect(toasts('success')).toHaveLength(0);
    expect(approveBtn(row)).toBeEnabled();
  });

  it('N6 — unused deposit that went back is announced', async () => {
    withOrders([order(1)]);
    approvals(({ id }) => ({ body: { deleted: true, _id: id, order: null, depositReturned: 100 } }));
    renderWithProviders(<PaymentApprovalsPage />);

    await clickApprove('Pro Number1');

    await waitFor(() => expect(toasts('info')).toHaveLength(1));
    expect(toasts('info')[0].title).toMatch(/\$100\.00 of your deposit/);
    expect(toasts('success')).toHaveLength(1);
  });

  it('N1 — the confirm popup compares the job with what is LEFT of this job\'s deposit', async () => {
    // $400 deposit on record, $300 of it already used → $100 left; the job is $250
    withOrders([order(1, { actual_hours: 5, order_sum: 250, min_deposit: 400, deposit_remaining: 100 })]);
    renderWithProviders(<PaymentApprovalsPage />);

    await userEvent.click(approveBtn(await rowOf('Pro Number1')));   // popup dismissed

    const html = swalCall(0).html;
    expect(html).toContain('Deposit held: <b style="color:#7c3aed;">$100.00</b>');
    expect(html).toContain('+$150.00 above deposit');
  });

  it('no deposit left → the popup says the card is charged, not "from deposit hold"', async () => {
    withOrders([order(1, { order_sum: 100, actual_hours: 2, min_deposit: 400, deposit_remaining: 0 })]);
    renderWithProviders(<PaymentApprovalsPage />);

    await userEvent.click(approveBtn(await rowOf('Pro Number1')));

    const html = swalCall(0).html;
    expect(html).toContain('Charged to your card');
    expect(html).not.toContain('Charged from deposit hold');
  });

  it('O11 — a job that never had a deposit: the popup says the card is charged', async () => {
    withOrders([order(1, { order_sum: 100, actual_hours: 2, min_deposit: null, deposit_remaining: null })]);
    renderWithProviders(<PaymentApprovalsPage />);

    await userEvent.click(approveBtn(await rowOf('Pro Number1')));

    const html = swalCall(0).html;
    expect(html).toContain('Charged to your card');
    expect(html).not.toContain('deposit hold');
    expect(html).not.toContain('Deposit held');
  });

  it('N5 — an extra amount under $0.50 is not announced as an extra charge', async () => {
    withOrders([order(1, { actual_hours: 8.01, hourly_rate: 40, order_sum: 320.4, min_deposit: 320, deposit_remaining: 320 })]);
    renderWithProviders(<PaymentApprovalsPage />);

    await userEvent.click(approveBtn(await rowOf('Pro Number1')));

    const html = swalCall(0).html;
    expect(html).not.toContain('extra charge required');
    expect(html).toContain('Charged from deposit hold');
  });

  it('a rejection that fails is reported and the row stays', async () => {
    withOrders([order(1)]);
    approvals(() => ({ status: 500, body: { message: 'boom' } }));
    renderWithProviders(<PaymentApprovalsPage />);

    const row = await rowOf('Pro Number1');
    await userEvent.click(rejectBtn(row));

    await waitFor(() => expect(toasts('error')).toHaveLength(1));
    expect(rejectBtn(row)).toBeEnabled();
    expect(screen.getByText('Pro Number1')).toBeInTheDocument();
  });
});
