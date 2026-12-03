import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders, signInAsContractor, setLang } from '../../../test/utils.jsx';

/**
 * Job hours are mandatory on every trade (deposit = workers × hourly rate ×
 * hours). In the project editor that means:
 *  - adding a trade always asks for hours, with no "No budget" shortcut;
 *  - a trade saved before this rule is flagged, and editing it requires hours;
 *  - a "$ amount" budget keeps its amount AND its hours.
 */

vi.mock('../../../api/contractor.js', () => ({
  updateSite: vi.fn(), deleteSite: vi.fn(), getSiteOpenItems: vi.fn(),
}));
const { updateSite } = await import('../../../api/contractor.js');
const { default: ManageTradesModal } = await import('../ManageTradesModal.jsx');

const today = new Date();
const dateKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

// Saved by the old form: "$ amount" budget, no hours
const legacyAmount = { name: 'Painter', assigned: false, budgetType: 'amount', maxAmount: 500, totalHours: null, workers_no: 2, requiredDate: dateKey, rateComment: '' };
// Saved by the old form: "No budget"
const legacySkipped = { name: 'Plumber', assigned: false, budgetType: null, maxAmount: null, totalHours: null, workers_no: null, requiredDate: dateKey, rateComment: '' };
const withHours    = { name: 'Electrician', assigned: false, budgetType: 'hours', maxAmount: null, totalHours: 6, workers_no: 1, requiredDate: dateKey, rateComment: '' };

function open(tradesNeeded) {
  signInAsContractor();
  setLang('en');
  const onUpdated = vi.fn();
  const site = { _id: 's1', name: 'Old Tower', address: '3 Main St, New York, NY 10001', zip: '10001', city: 'New York', tradesNeeded };
  renderWithProviders(<ManageTradesModal site={site} onClose={vi.fn()} onUpdated={onUpdated} />);
  return { onUpdated, site };
}

const save = (user) => user.click(screen.getByRole('button', { name: 'Save Changes' }));
const sentTrades = () => updateSite.mock.calls[0][1].tradesNeeded;

beforeEach(() => { updateSite.mockReset(); });

describe('ManageTradesModal — trades saved without job hours', () => {
  it('are flagged, and the contractor is told to add the hours', () => {
    open([legacyAmount, legacySkipped, withHours]);

    expect(screen.getAllByText(/add hours/i)).toHaveLength(2);            // one badge per trade without hours
    expect(screen.getByRole('alert')).toHaveTextContent(/Painter, Plumber have no job hours/);
    expect(screen.getByText('6h')).toBeInTheDocument();                   // the trade that has hours shows them
  });

  it('show no warning when every trade has hours', () => {
    open([withHours, { ...legacyAmount, totalHours: 8 }]);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.queryByText(/add hours/i)).not.toBeInTheDocument();
    // A "$ amount" budget shows its amount and its hours
    expect(screen.getByText('$500')).toBeInTheDocument();
    expect(screen.getByText('8h')).toBeInTheDocument();
  });

  it('editing one requires the hours — then saves amount + hours together', async () => {
    const user = userEvent.setup();
    updateSite.mockImplementation(async (_id, body) => ({ _id: 's1', name: 'Old Tower', ...body }));
    const { onUpdated } = open([legacyAmount]);

    await user.click(screen.getByText('Painter'));
    await user.click(screen.getByRole('button', { name: /manage trade/i }));
    expect(screen.getByPlaceholderText('Max amount ($)')).toHaveValue(500);
    expect(screen.getByPlaceholderText('Job hours (for the deposit)')).toHaveValue(null);

    // No hours → refused
    await user.click(screen.getByRole('button', { name: 'Update' }));
    expect(screen.getByText(/enter the job hours/i)).toBeInTheDocument();

    // Hours added → accepted, warning gone, saved
    await user.type(screen.getByPlaceholderText('Job hours (for the deposit)'), '8');
    await user.click(screen.getByRole('button', { name: 'Update' }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    await save(user);
    await waitFor(() => expect(updateSite).toHaveBeenCalledTimes(1));
    expect(sentTrades()[0]).toMatchObject({ name: 'Painter', budgetType: 'amount', maxAmount: 500, totalHours: 8, workers_no: 2, requiredDate: dateKey });
    await waitFor(() => expect(onUpdated).toHaveBeenCalled());
  });

  it('an old "No budget" trade can be given an hours budget', async () => {
    const user = userEvent.setup();
    updateSite.mockImplementation(async (_id, body) => ({ _id: 's1', ...body }));
    open([legacySkipped]);

    await user.click(screen.getByText('Plumber'));
    await user.click(screen.getByRole('button', { name: /manage trade/i }));
    await user.click(screen.getByRole('button', { name: /^⏱ Hours$/ }));
    await user.type(screen.getByPlaceholderText('Total hours'), '5');
    await user.type(screen.getByPlaceholderText('Number of workers'), '3');
    await user.click(screen.getByRole('button', { name: 'Update' }));
    await save(user);

    await waitFor(() => expect(updateSite).toHaveBeenCalledTimes(1));
    expect(sentTrades()[0]).toMatchObject({ name: 'Plumber', budgetType: 'hours', maxAmount: null, totalHours: 5, totalWorkingHrs: 15, workers_no: 3 });
  });

  it('a trade that already has hours opens with them filled in', async () => {
    const user = userEvent.setup();
    open([withHours]);
    await user.click(screen.getByText('Electrician'));
    await user.click(screen.getByRole('button', { name: /manage trade/i }));
    expect(screen.getByPlaceholderText('Total hours')).toHaveValue(6);
  });

  it('shows the server\'s message when a save is refused for missing hours', async () => {
    const user = userEvent.setup();
    updateSite.mockRejectedValue({ response: { status: 400, data: { code: 'job_hours_required', message: 'Enter the number of job hours for "Painter".' } } });
    open([withHours]);
    await save(user);
    expect(await screen.findByText('Enter the number of job hours for "Painter".')).toBeInTheDocument();
  });
});

describe('ManageTradesModal — adding a trade', () => {
  it('has no "No budget" shortcut and refuses a "$ amount" budget without hours', async () => {
    const user = userEvent.setup();
    open([withHours]);

    await user.click(screen.getByRole('button', { name: /\+ Painter/ }));
    expect(screen.queryByRole('button', { name: /no budget/i })).not.toBeInTheDocument();

    await user.type(screen.getByPlaceholderText('Max amount ($)'), '500');
    await user.type(screen.getByPlaceholderText('Number of workers'), '2');
    await user.click(screen.getByRole('button', { name: /next: pick date/i }));

    expect(screen.getByRole('alert')).toHaveTextContent(/enter the job hours/i);
    expect(screen.queryByText('Start date for Painter')).not.toBeInTheDocument();
  });

  it('with hours: the trade is added and saved with amount + hours', async () => {
    const user = userEvent.setup();
    updateSite.mockImplementation(async (_id, body) => ({ _id: 's1', ...body }));
    open([withHours]);

    await user.click(screen.getByRole('button', { name: /\+ Painter/ }));
    await user.type(screen.getByPlaceholderText('Max amount ($)'), '500');
    await user.type(screen.getByPlaceholderText('Job hours (for the deposit)'), '8');
    await user.type(screen.getByPlaceholderText('Number of workers'), '2');
    await user.click(screen.getByRole('button', { name: /next: pick date/i }));
    await user.click(screen.getByRole('button', { name: String(today.getDate()) }));
    await user.click(screen.getByRole('button', { name: 'Add Trade' }));
    await save(user);

    await waitFor(() => expect(updateSite).toHaveBeenCalledTimes(1));
    const painter = sentTrades().find((x) => x.name === 'Painter');
    expect(painter).toMatchObject({ budgetType: 'amount', maxAmount: 500, totalHours: 8, totalWorkingHrs: null, workers_no: 2, requiredDate: dateKey });
  });

  it('"Total hours" budget: hours × workers is still worked out', async () => {
    const user = userEvent.setup();
    updateSite.mockImplementation(async (_id, body) => ({ _id: 's1', ...body }));
    open([withHours]);

    await user.click(screen.getByRole('button', { name: /\+ Painter/ }));
    await user.click(screen.getByRole('button', { name: /total hours/i }));
    await user.type(screen.getByPlaceholderText('Total hours'), '4');
    await user.type(screen.getByPlaceholderText('Number of workers'), '3');
    await user.click(screen.getByRole('button', { name: /next: pick date/i }));
    await user.click(screen.getByRole('button', { name: String(today.getDate()) }));
    await user.click(screen.getByRole('button', { name: 'Add Trade' }));
    await save(user);

    await waitFor(() => expect(updateSite).toHaveBeenCalledTimes(1));
    expect(sentTrades().find((x) => x.name === 'Painter'))
      .toMatchObject({ budgetType: 'hours', maxAmount: null, totalHours: 4, totalWorkingHrs: 12, workers_no: 3 });
  });
});
