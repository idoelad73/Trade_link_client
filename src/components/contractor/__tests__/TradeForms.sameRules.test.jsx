import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders, signInAsContractor, setLang } from '../../../test/utils.jsx';

/**
 * The three trade forms had different rules: the "edit trade" popup demanded a
 * budget of at least $180 and a number of workers, while "new project" accepted
 * any amount and no workers — so a trade the app had accepted could not be
 * edited later without new demands. The edit popup also let the start date be
 * cleared, although a trade cannot be added without one.
 *
 * Now all three forms ask for the same things: "$ amount" budget of at least
 * $180, job hours, at least 1 worker, and a start date.
 */

vi.mock('../../../api/contractor.js', () => ({
  createSite: vi.fn(), updateSite: vi.fn(), deleteSite: vi.fn(), getSiteOpenItems: vi.fn(),
}));
const { createSite, updateSite } = await import('../../../api/contractor.js');
const { default: AddSiteModal }      = await import('../AddSiteModal.jsx');
const { default: ManageTradesModal } = await import('../ManageTradesModal.jsx');

const today   = new Date();
const dateKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
const todayBtn = () => screen.getByRole('button', { name: String(today.getDate()) });

beforeEach(() => {
  createSite.mockReset();
  updateSite.mockReset();
  signInAsContractor();
  setLang('en');
});

describe('New project — same trade rules as Manage Trades', () => {
  const openBudgetStep = async (user) => {
    renderWithProviders(<AddSiteModal onClose={vi.fn()} onCreated={vi.fn()} />);
    await user.click(screen.getByRole('button', { name: 'Painter' }));
  };
  const next       = (user) => user.click(screen.getByRole('button', { name: /next: pick date/i }));
  const onDateStep = () => screen.queryByText('Start date for Painter');

  it('refuses a "$ amount" budget under $180', async () => {
    const user = userEvent.setup();
    await openBudgetStep(user);
    await user.type(screen.getByPlaceholderText('Max amount ($)'), '179');
    await user.type(screen.getByPlaceholderText('Job hours (for the deposit)'), '8');
    await user.type(screen.getByPlaceholderText('Number of workers'), '2');
    await next(user);

    expect(screen.getByRole('alert')).toHaveTextContent(/at least \$180/i);
    expect(onDateStep()).not.toBeInTheDocument();
  });

  it('accepts exactly $180', async () => {
    const user = userEvent.setup();
    await openBudgetStep(user);
    await user.type(screen.getByPlaceholderText('Max amount ($)'), '180');
    await user.type(screen.getByPlaceholderText('Job hours (for the deposit)'), '8');
    await user.type(screen.getByPlaceholderText('Number of workers'), '2');
    await next(user);

    expect(onDateStep()).toBeInTheDocument();
  });

  it('refuses a trade with no number of workers', async () => {
    const user = userEvent.setup();
    await openBudgetStep(user);
    await user.type(screen.getByPlaceholderText('Max amount ($)'), '500');
    await user.type(screen.getByPlaceholderText('Job hours (for the deposit)'), '8');
    await next(user);

    expect(screen.getByRole('alert')).toHaveTextContent(/number of workers/i);
    expect(onDateStep()).not.toBeInTheDocument();
  });

  it('refuses 0 workers', async () => {
    const user = userEvent.setup();
    await openBudgetStep(user);
    await user.click(screen.getByRole('button', { name: /total hours/i }));
    await user.type(screen.getByPlaceholderText('Total hours'), '6');
    await user.type(screen.getByPlaceholderText('Number of workers'), '0');
    await next(user);

    expect(screen.getByRole('alert')).toHaveTextContent(/number of workers/i);
    expect(onDateStep()).not.toBeInTheDocument();
  });

  it('the "Total hours" budget has no $180 rule — only hours and workers', async () => {
    const user = userEvent.setup();
    await openBudgetStep(user);
    await user.click(screen.getByRole('button', { name: /total hours/i }));
    await user.type(screen.getByPlaceholderText('Total hours'), '2');
    await user.type(screen.getByPlaceholderText('Number of workers'), '1');
    await next(user);

    expect(onDateStep()).toBeInTheDocument();
  });
});

describe('Manage Trades — the start date cannot be removed when editing', () => {
  const trade = { name: 'Painter', assigned: false, budgetType: 'hours', maxAmount: null, totalHours: 6, workers_no: 2, requiredDate: dateKey, rateComment: '' };

  const openEdit = async (user, tradesNeeded) => {
    const site = { _id: 's1', name: 'Old Tower', address: '3 Main St, New York, NY 10001', zip: '10001', city: 'New York', tradesNeeded };
    renderWithProviders(<ManageTradesModal site={site} onClose={vi.fn()} onUpdated={vi.fn()} />);
    await user.click(screen.getByText('Painter'));
    await user.click(screen.getByRole('button', { name: /manage trade/i }));
  };

  it('tapping the chosen day again keeps the date', async () => {
    const user = userEvent.setup();
    updateSite.mockImplementation(async (_id, body) => ({ _id: 's1', ...body }));
    await openEdit(user, [trade]);

    await user.click(todayBtn());                                  // used to clear the date
    await user.click(screen.getByRole('button', { name: 'Update' }));
    await user.click(screen.getByRole('button', { name: 'Save Changes' }));

    await waitFor(() => expect(updateSite).toHaveBeenCalledTimes(1));
    expect(updateSite.mock.calls[0][1].tradesNeeded[0]).toMatchObject({ name: 'Painter', requiredDate: dateKey });
  });

  it('a trade that arrives with no date (added by an admin) must get one before it can be updated', async () => {
    const user = userEvent.setup();
    updateSite.mockImplementation(async (_id, body) => ({ _id: 's1', ...body }));
    await openEdit(user, [{ ...trade, requiredDate: null }]);

    await user.click(screen.getByRole('button', { name: 'Update' }));
    expect(screen.getByText(/pick the start date/i)).toBeInTheDocument();

    await user.click(todayBtn());
    expect(screen.queryByText(/pick the start date/i)).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Update' }));
    await user.click(screen.getByRole('button', { name: 'Save Changes' }));

    await waitFor(() => expect(updateSite).toHaveBeenCalledTimes(1));
    expect(updateSite.mock.calls[0][1].tradesNeeded[0]).toMatchObject({ name: 'Painter', requiredDate: dateKey });
  });

  it('"Approve Trade" is refused without a date as well', async () => {
    const user = userEvent.setup();
    await openEdit(user, [{ ...trade, requiredDate: null }]);

    await user.click(screen.getByRole('button', { name: /approve trade/i }));
    expect(screen.getByText(/pick the start date/i)).toBeInTheDocument();
  });
});
