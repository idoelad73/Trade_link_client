import { describe, it, expect, vi } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders, signInAsContractor, setLang } from '../../../test/utils.jsx';

/**
 * Review item 8 — "Total Amount budget still requires hours".
 *
 * The hours cannot be dropped: the deposit is workers × the booked trade pro's
 * hourly rate × hours, and that rate is not known when the budget is set. So
 * the step now explains it: with "Total Amount" chosen, the note under the
 * hours field says what the amount is for and why the hours are still needed.
 */

vi.mock('../../../api/contractor.js', () => ({
  createSite: vi.fn(), updateSite: vi.fn(), deleteSite: vi.fn(), getSiteOpenItems: vi.fn(),
}));
const { default: AddSiteModal }      = await import('../AddSiteModal.jsx');
const { default: ManageTradesModal } = await import('../ManageTradesModal.jsx');

const WHY       = /hours are required even with a total amount/i;
const WHY_PARTS = [/the amount is the most you will pay/i, /workers × their hourly rate × these hours/i];
const SHORT     = 'Hours are required — the deposit is workers × hourly rate × hours.';

const today   = new Date();
const dateKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
const amountTrade = { name: 'Painter', assigned: false, budgetType: 'amount', maxAmount: 500, totalHours: 8, workers_no: 2, requiredDate: dateKey, rateComment: '' };
const hoursTrade  = { ...amountTrade, name: 'Plumber', budgetType: 'hours', maxAmount: null };

function openAddProject(lang = 'en') {
  signInAsContractor();
  setLang(lang);
  renderWithProviders(<AddSiteModal onClose={vi.fn()} onCreated={vi.fn()} />);
}
function openManageTrades(tradesNeeded) {
  signInAsContractor();
  setLang('en');
  const site = { _id: 's1', name: 'Old Tower', address: '3 Main St, New York, NY 10001', zip: '10001', city: 'New York', tradesNeeded };
  renderWithProviders(<ManageTradesModal site={site} onClose={vi.fn()} onUpdated={vi.fn()} />);
}

describe('Add Project — budget step', () => {
  it('"Total Amount": explains why the hours are still needed', async () => {
    const user = userEvent.setup();
    openAddProject();
    await user.click(screen.getByRole('button', { name: 'Painter' }));
    await user.click(screen.getByRole('button', { name: /total amount/i }));

    const note = screen.getByText(WHY);
    for (const part of WHY_PARTS) expect(note).toHaveTextContent(part);
    expect(screen.queryByText(SHORT, { exact: false })).not.toBeInTheDocument();
  });

  it('"Total Hours": keeps the short note — nothing to explain', async () => {
    const user = userEvent.setup();
    openAddProject();
    await user.click(screen.getByRole('button', { name: 'Painter' }));
    await user.click(screen.getByRole('button', { name: /total hours/i }));

    expect(screen.getByText(SHORT, { exact: false })).toBeInTheDocument();
    expect(screen.queryByText(WHY)).not.toBeInTheDocument();
  });

  it('Spanish', async () => {
    const user = userEvent.setup();
    openAddProject('es');
    await user.click(screen.getByRole('button', { name: 'Painter' }));
    await user.click(screen.getByRole('button', { name: /monto total/i }));
    expect(screen.getByText(/las horas son obligatorias también con un monto total/i)).toBeInTheDocument();
  });
});

describe('Manage Trades — editing a trade\'s budget', () => {
  it('a "Total Amount" trade: explains why the hours are still needed', async () => {
    const user = userEvent.setup();
    openManageTrades([amountTrade]);
    await user.click(screen.getByText('Painter'));
    await user.click(screen.getByRole('button', { name: /manage trade/i }));

    const note = screen.getByText(WHY);
    for (const part of WHY_PARTS) expect(note).toHaveTextContent(part);
  });

  it('a "Total Hours" trade: the short note', async () => {
    const user = userEvent.setup();
    openManageTrades([hoursTrade]);
    await user.click(screen.getByText('Plumber'));
    await user.click(screen.getByRole('button', { name: /manage trade/i }));

    expect(screen.getByText(SHORT, { exact: false })).toBeInTheDocument();
    expect(screen.queryByText(WHY)).not.toBeInTheDocument();
  });
});
