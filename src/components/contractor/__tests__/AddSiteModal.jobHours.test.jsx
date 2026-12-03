import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders, signInAsContractor, setLang } from '../../../test/utils.jsx';

/**
 * The deposit is workers × hourly rate × job hours. A trade added with "No
 * budget", or with a "$ amount" budget (which never asked for hours), had no
 * hours — its bookings got no deposit and the trade pro could not start work.
 * So the budget step now always asks for the job hours and has no skip button.
 */

vi.mock('../../../api/contractor.js', () => ({ createSite: vi.fn() }));
const { createSite } = await import('../../../api/contractor.js');
const { default: AddSiteModal } = await import('../AddSiteModal.jsx');

const today = new Date();

function open() {
  signInAsContractor();
  setLang('en');
  const onCreated = vi.fn();
  const onClose   = vi.fn();
  renderWithProviders(<AddSiteModal onClose={onClose} onCreated={onCreated} />);
  return { onCreated, onClose };
}

const openBudgetStep = (user) => user.click(screen.getByRole('button', { name: 'Painter' }));
const next           = (user) => user.click(screen.getByRole('button', { name: /next: pick date/i }));
const onDateStep     = () => screen.queryByText('Start date for Painter');

async function fillProject(user) {
  await user.type(screen.getByPlaceholderText('Downtown Office Renovation'), 'Hours Tower');
  await user.click(screen.getByRole('button', { name: /commercial/i }));
  await user.type(screen.getByPlaceholderText('456 Oak Ave, Los Angeles, CA 90001'), '5 Main St');
  await user.type(screen.getByPlaceholderText('10001'), '10001');
}

beforeEach(() => { createSite.mockReset(); });

describe('AddSiteModal — job hours are mandatory on every trade', () => {
  it('the budget step has no "No budget" shortcut and says the hours are required', async () => {
    const user = userEvent.setup();
    open();
    await openBudgetStep(user);

    expect(screen.queryByRole('button', { name: /no budget/i })).not.toBeInTheDocument();
    expect(screen.getByText(/hours are required/i)).toBeInTheDocument();
    // A "$ amount" budget asks for the amount AND the hours
    expect(screen.getByPlaceholderText('Max amount ($)')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Job hours (for the deposit)')).toBeInTheDocument();
  });

  it('"$ amount" budget without hours: stops with a message, the trade is not added', async () => {
    const user = userEvent.setup();
    open();
    await openBudgetStep(user);
    await user.type(screen.getByPlaceholderText('Max amount ($)'), '500');
    await next(user);

    expect(screen.getByRole('alert')).toHaveTextContent(/enter the job hours/i);
    expect(onDateStep()).not.toBeInTheDocument();
  });

  it('hours of 0 are not accepted', async () => {
    const user = userEvent.setup();
    open();
    await openBudgetStep(user);
    await user.click(screen.getByRole('button', { name: /total hours/i }));
    await user.type(screen.getByPlaceholderText('Total hours'), '0');
    await next(user);

    expect(screen.getByRole('alert')).toHaveTextContent(/enter the job hours/i);
    expect(onDateStep()).not.toBeInTheDocument();
  });

  it('"$ amount" budget with nothing typed: asks for the amount', async () => {
    const user = userEvent.setup();
    open();
    await openBudgetStep(user);
    await next(user);
    expect(screen.getByRole('alert')).toHaveTextContent(/enter a maximum amount of at least \$180/i);
    expect(onDateStep()).not.toBeInTheDocument();
  });

  it('"$ amount" budget with hours is saved with both — the project is created', async () => {
    const user = userEvent.setup();
    createSite.mockResolvedValue({ _id: 's1', name: 'Hours Tower' });
    const { onCreated } = open();
    await fillProject(user);

    await openBudgetStep(user);
    await user.type(screen.getByPlaceholderText('Max amount ($)'), '500');
    await user.type(screen.getByPlaceholderText('Job hours (for the deposit)'), '8');
    await user.type(screen.getByPlaceholderText('Number of workers'), '2');
    await next(user);

    expect(onDateStep()).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: String(today.getDate()) }));
    await user.click(screen.getByRole('button', { name: 'Add Trade' }));
    await user.click(screen.getByRole('button', { name: 'Create Project' }));

    await waitFor(() => expect(createSite).toHaveBeenCalledTimes(1));
    const trades = JSON.parse(createSite.mock.calls[0][0].get('tradesNeeded'));
    expect(trades).toHaveLength(1);
    expect(trades[0]).toMatchObject({ name: 'Painter', budgetType: 'amount', maxAmount: 500, totalHours: 8, workers_no: 2 });
    await waitFor(() => expect(onCreated).toHaveBeenCalled());
  });

  it('"Total hours" budget shows one hours field and saves it', async () => {
    const user = userEvent.setup();
    createSite.mockResolvedValue({ _id: 's1', name: 'Hours Tower' });
    open();
    await fillProject(user);

    await openBudgetStep(user);
    await user.click(screen.getByRole('button', { name: /total hours/i }));
    expect(screen.queryByPlaceholderText('Max amount ($)')).not.toBeInTheDocument();
    await user.type(screen.getByPlaceholderText('Total hours'), '6');
    await user.type(screen.getByPlaceholderText('Number of workers'), '3');
    await next(user);
    await user.click(screen.getByRole('button', { name: String(today.getDate()) }));
    await user.click(screen.getByRole('button', { name: 'Add Trade' }));
    await user.click(screen.getByRole('button', { name: 'Create Project' }));

    await waitFor(() => expect(createSite).toHaveBeenCalledTimes(1));
    const [trade] = JSON.parse(createSite.mock.calls[0][0].get('tradesNeeded'));
    expect(trade).toMatchObject({ name: 'Painter', budgetType: 'hours', maxAmount: null, totalHours: 6, totalWorkingHrs: 18, workers_no: 3 });
  });

  it('shows the server\'s message if the project is still refused for missing hours', async () => {
    const user = userEvent.setup();
    createSite.mockRejectedValue({ response: { status: 400, data: { code: 'job_hours_required', message: 'Enter the number of job hours for "Painter".' } } });
    open();
    await fillProject(user);
    await openBudgetStep(user);
    await user.click(screen.getByRole('button', { name: /total hours/i }));
    await user.type(screen.getByPlaceholderText('Total hours'), '6');
    await user.type(screen.getByPlaceholderText('Number of workers'), '1');
    await next(user);
    await user.click(screen.getByRole('button', { name: String(today.getDate()) }));
    await user.click(screen.getByRole('button', { name: 'Add Trade' }));
    await user.click(screen.getByRole('button', { name: 'Create Project' }));

    expect(await screen.findByText('Enter the number of job hours for "Painter".')).toBeInTheDocument();
  });
});
