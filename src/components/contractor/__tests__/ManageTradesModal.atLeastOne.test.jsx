import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders, signInAsContractor, setLang } from '../../../test/utils.jsx';

/**
 * O13 — Add Project needs at least one trade, but Manage Trades could remove
 * the last one and save a project with zero trades.
 */

vi.mock('../../../api/contractor.js', () => ({
  updateSite: vi.fn(), deleteSite: vi.fn(), getSiteOpenItems: vi.fn(),
}));
const { updateSite } = await import('../../../api/contractor.js');
const { default: ManageTradesModal } = await import('../ManageTradesModal.jsx');

const today = new Date();
const dateKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
const trade = (name) => ({ name, assigned: false, budgetType: 'hours', maxAmount: null, totalHours: 6, workers_no: 1, requiredDate: dateKey, rateComment: '' });

function open(tradesNeeded, lang = 'en') {
  signInAsContractor();
  setLang(lang);
  const site = { _id: 's1', name: 'Old Tower', address: '3 Main St, New York, NY 10001', zip: '10001', city: 'New York', tradesNeeded };
  const onClose = vi.fn();
  renderWithProviders(<ManageTradesModal site={site} onClose={onClose} onUpdated={vi.fn()} />);
  return { site, onClose };
}
const save       = (user) => user.click(screen.getByRole('button', { name: 'Save Changes' }));
const removeBtns = () => screen.getAllByTitle('Remove');

beforeEach(() => { updateSite.mockReset(); });

describe('O13 — Manage Trades keeps at least one trade', () => {
  it('removing the last trade and saving is refused; nothing is sent and the popup stays open', async () => {
    const { onClose } = open([trade('Painter')]);
    const user = userEvent.setup();

    await user.click(removeBtns()[0]);
    await save(user);

    expect(await screen.findByText('A project needs at least one trade. Add a trade before saving.')).toBeInTheDocument();
    expect(updateSite).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('removing one of two trades still saves', async () => {
    const { site } = open([trade('Painter'), trade('Electrician')]);
    updateSite.mockResolvedValue({ ...site, tradesNeeded: [trade('Electrician')] });
    const user = userEvent.setup();

    await user.click(removeBtns()[0]);
    await save(user);

    await waitFor(() => expect(updateSite).toHaveBeenCalledTimes(1));
    expect(updateSite.mock.calls[0][1].tradesNeeded.map((t) => t.name)).toEqual(['Electrician']);
  });

  it('the message is in Spanish when the app is', async () => {
    open([trade('Painter')], 'es');
    const user = userEvent.setup();

    await user.click(await screen.findByTitle('Remove'));
    await user.click(screen.getByRole('button', { name: 'Guardar Cambios' }));

    expect(await screen.findByText(/Un proyecto necesita al menos un oficio/)).toBeInTheDocument();
    expect(updateSite).not.toHaveBeenCalled();
  });
});
