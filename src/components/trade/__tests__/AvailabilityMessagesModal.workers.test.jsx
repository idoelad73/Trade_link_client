import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders, signInAsTrade, setLang } from '../../../test/utils.jsx';

/**
 * When a trade pro answers an availability request, a popup asks how many
 * workers they send. The limit used to fall back to 1 whenever the trade had
 * no workers number — and always for Quick Search requests (no project) — so
 * the trade pro could never send a second worker.
 *
 * Now: project trade with a workers number → up to that number; project trade
 * with no workers number → no limit; Quick Search → up to the number the
 * contractor asked for (and the popup starts at that number).
 */

vi.mock('../../../api/trade.js', () => ({ getMessages: vi.fn(), approveMessage: vi.fn() }));
const { getMessages, approveMessage } = await import('../../../api/trade.js');
const { default: AvailabilityMessagesModal } = await import('../AvailabilityMessagesModal.jsx');

const base = {
  type: 'availability', senderType: 'contractor', status: 'pending',
  requestedDate: '2027-01-15', createdAt: '2026-12-01T10:00:00Z',
  contractor: { _id: 'c1', companyName: 'Acme Build' },
};
const projectMsg = (slot) => ({
  ...base, _id: 'm1', tradeName: 'Painter',
  site: { _id: 's1', name: 'Tower One', tradesNeeded: [{ name: 'Painter', assigned: false, budgetType: 'hours', totalHours: 8, ...slot }] },
});
const quickMsg = (extra = {}) => ({
  ...base, _id: 'm2', site: null, tradeNeeded: 'Painter', hoursPerWorker: 6, ...extra,
});

async function openPopup(user, msg) {
  getMessages.mockResolvedValue([msg]);
  approveMessage.mockResolvedValue({});
  signInAsTrade();
  setLang('en');
  renderWithProviders(<AvailabilityMessagesModal onClose={vi.fn()} onApproved={vi.fn()} />);
  await user.click(await screen.findByRole('button', { name: 'Approve' }));
  expect(screen.getByText('How many workers?')).toBeInTheDocument();
}

const count   = () => screen.getByRole('spinbutton');
const plus    = (user) => user.click(screen.getByRole('button', { name: '+' }));
const minus   = (user) => user.click(screen.getByRole('button', { name: '−' }));
const confirm = (user) => user.click(screen.getByRole('button', { name: '✓ Approve' }));

beforeEach(() => { getMessages.mockReset(); approveMessage.mockReset(); });

describe('Availability request — how many workers the trade pro can send', () => {
  it('project trade with no workers number: no limit (was stuck at 1)', async () => {
    const user = userEvent.setup();
    await openPopup(user, projectMsg({ workers_no: null }));

    expect(count()).toHaveValue(1);
    expect(screen.queryByText(/needed/i)).not.toBeInTheDocument();   // no "N workers needed" box
    await plus(user);
    await plus(user);
    expect(count()).toHaveValue(3);
    expect(screen.getByText('Total: 8 h × 3 workers = 24 h')).toBeInTheDocument();

    await confirm(user);
    await waitFor(() => expect(approveMessage).toHaveBeenCalledWith('m1', 3));
  });

  it('project trade with a workers number: capped at that number', async () => {
    const user = userEvent.setup();
    await openPopup(user, projectMsg({ workers_no: 2 }));

    expect(screen.getByText(/2 workers needed/)).toBeInTheDocument();
    await plus(user);
    await plus(user);
    await plus(user);
    expect(count()).toHaveValue(2);                                   // + stops at the limit

    await user.clear(count());
    await user.type(count(), '5');
    await confirm(user);
    expect(screen.getByText('Only 2 slot(s) remaining')).toBeInTheDocument();
    expect(approveMessage).not.toHaveBeenCalled();
  });

  it('the trade is found even when its name is written in another letter case', async () => {
    const user = userEvent.setup();
    await openPopup(user, { ...projectMsg({ workers_no: 4 }), tradeName: 'painter' });
    expect(screen.getByText(/4 workers needed/)).toBeInTheDocument();
  });

  it('Quick Search request for 3 workers: starts at 3 and is capped at 3 (was stuck at 1)', async () => {
    const user = userEvent.setup();
    await openPopup(user, quickMsg({ workersOffered: 3 }));

    expect(count()).toHaveValue(3);
    expect(screen.getByText(/3 workers needed/)).toBeInTheDocument();
    expect(screen.getByText(/6h per worker/)).toBeInTheDocument();    // hours of the request
    // O16 — a request without a project has a label and its hours (the line used to be blank)
    expect(screen.getAllByText(/Direct request/).length).toBeGreaterThanOrEqual(2);   // the card and the popup
    expect(screen.getAllByText(/6h each/).length).toBeGreaterThanOrEqual(1);
    await plus(user);
    expect(count()).toHaveValue(3);

    await confirm(user);
    await waitFor(() => expect(approveMessage).toHaveBeenCalledWith('m2', 3));
  });

  it('Quick Search: the trade pro can send fewer workers than asked', async () => {
    const user = userEvent.setup();
    await openPopup(user, quickMsg({ workersOffered: 3 }));
    await minus(user);
    await confirm(user);
    await waitFor(() => expect(approveMessage).toHaveBeenCalledWith('m2', 2));
  });

  it('Quick Search request with no workers number: starts at 1, no limit', async () => {
    const user = userEvent.setup();
    await openPopup(user, quickMsg());

    expect(count()).toHaveValue(1);
    await plus(user);
    expect(count()).toHaveValue(2);
    await confirm(user);
    await waitFor(() => expect(approveMessage).toHaveBeenCalledWith('m2', 2));
  });

  it('0 workers is still refused', async () => {
    const user = userEvent.setup();
    await openPopup(user, projectMsg({ workers_no: null }));
    await user.clear(count());
    await user.type(count(), '0');
    await confirm(user);
    expect(screen.getByText('Minimum 1 worker required')).toBeInTheDocument();
    expect(approveMessage).not.toHaveBeenCalled();
  });
});

describe('AvailabilityMessagesModal — pending requests first', () => {
  it('lists requests waiting for an answer above approved ones', async () => {
    getMessages.mockResolvedValue([
      { ...base, _id: 'old', status: 'approved', requestedDate: '2026-12-02', site: null, tradeNeeded: 'Painter', contractor: { _id: 'c1', companyName: 'Approved Co' } },
      { ...base, _id: 'new', status: 'pending',  requestedDate: '2026-12-04', site: null, tradeNeeded: 'Painter', contractor: { _id: 'c2', companyName: 'Pending Co' } },
    ]);
    signInAsTrade();
    setLang('en');
    renderWithProviders(<AvailabilityMessagesModal onClose={vi.fn()} onApproved={vi.fn()} />);

    await screen.findAllByText(/Pending Co/);
    const html = document.body.innerHTML;
    expect(html.indexOf('Pending Co')).toBeLessThan(html.indexOf('Approved Co'));
  });
});
