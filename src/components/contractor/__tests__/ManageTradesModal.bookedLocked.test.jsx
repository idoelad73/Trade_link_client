import { describe, it, expect, vi } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders, signInAsContractor, setLang } from '../../../test/utils.jsx';

// A trade with a booked pro (green on the dashboard) is locked in the project
// editor: no Manage Trade, no ×. Other trades stay editable.

vi.mock('../../../api/contractor.js', () => ({
  updateSite: vi.fn(), deleteSite: vi.fn(), getSiteOpenItems: vi.fn(),
}));
const { default: ManageTradesModal } = await import('../ManageTradesModal.jsx');

const booked = { name: 'Painter', assigned: true,  depositHeld: true, budgetType: 'hours', totalHours: 3, workers_no: 2, requiredDate: '2099-12-04', rateComment: '' };
const open   = { name: 'Plumber', assigned: false, budgetType: 'hours', totalHours: 4, workers_no: 1, requiredDate: '2099-12-05', rateComment: '' };

const render = () => {
  signInAsContractor();
  setLang('en');
  renderWithProviders(<ManageTradesModal site={{ _id: 's1', name: 'Church', address: '1 Main St', zip: '10128', city: 'New York', tradesNeeded: [booked, open] }} onClose={vi.fn()} onUpdated={vi.fn()} />);
};
const chip = (name) => screen.getByText(name, { selector: 'span' }).closest('div');

describe('ManageTradesModal — booked trades are locked', () => {
  it('a booked trade shows a locked button instead of Manage Trade, and no remove ×', async () => {
    const user = userEvent.setup();
    render();
    expect(chip('Painter').querySelector('button[title="Remove"]')).toBeNull();
    await user.click(chip('Painter'));
    expect(screen.queryByRole('button', { name: /Manage Trade/ })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Booked — locked/ })).toBeDisabled();
  });

  it('a trade with no booking can still be managed and removed', async () => {
    const user = userEvent.setup();
    render();
    expect(chip('Plumber').querySelector('button[title="Remove"]')).not.toBeNull();
    await user.click(chip('Plumber'));
    expect(screen.getByRole('button', { name: /Manage Trade/ })).toBeEnabled();
  });
});
