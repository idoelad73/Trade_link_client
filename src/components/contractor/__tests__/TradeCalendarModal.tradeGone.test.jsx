import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders, signInAsContractor, setLang } from '../../../test/utils.jsx';

/**
 * QA finding B17 — a request for a trade that was removed from the project
 * after the search was made is refused by the server. The contractor must be
 * told why, not "Failed to send. Please try again." (trying again cannot work).
 */

vi.mock('../../../utils/toast.js', () => ({ toast: { error: vi.fn(), success: vi.fn(), warning: vi.fn(), info: vi.fn() } }));
vi.mock('../../../api/contractor.js', () => ({ getTradeBusyDays: vi.fn(), askAvailability: vi.fn() }));
const { getTradeBusyDays, askAvailability } = await import('../../../api/contractor.js');
const { default: TradeCalendarModal } = await import('../TradeCalendarModal.jsx');

const refuse = (status, data) => askAvailability.mockRejectedValue({ response: { status, data } });
async function sendRequest(lang = 'en') {
  const user = userEvent.setup();
  getTradeBusyDays.mockResolvedValue({ _id: 't1', fullName: 'Pat Tradesman', busyDays: [], bookings: [] });
  signInAsContractor();
  setLang(lang);
  renderWithProviders(
    <TradeCalendarModal tradeId="t1" siteName="Tower" siteAddress="3 Main St" siteId="s1" tradeName="Painter"
      requiredDate="2099-12-01" onClose={vi.fn()} />,
  );
  await user.click(await screen.findByRole('button', { name: lang === 'es' ? 'Solicitar Disponibilidad' : 'Ask for Availability' }));
  await user.click(screen.getByRole('button', { name: lang === 'es' ? /enviar/i : 'Send Request' }));
}

beforeEach(() => { getTradeBusyDays.mockReset(); askAvailability.mockReset(); });

describe('Asking for a day on a project', () => {
  it('the trade is no longer on the project: says so and what to do', async () => {
    refuse(409, { code: 'trade_not_on_project', message: 'server text' });

    await sendRequest();

    expect(await screen.findByText('This project no longer lists Painter. Add the trade to the project again, or use Quick Search.')).toBeInTheDocument();
    expect(screen.queryByText('Failed to send. Please try again.')).not.toBeInTheDocument();
    expect(askAvailability.mock.calls[0].slice(5, 7)).toEqual(['s1', 'Painter']);
  });

  it('the project is gone: says so', async () => {
    refuse(404, { code: 'project_not_found' });
    await sendRequest();
    expect(await screen.findByText('This project was not found. It may have been deleted.')).toBeInTheDocument();
  });

  it('any other failure keeps the plain message', async () => {
    refuse(500, {});
    await sendRequest();
    expect(await screen.findByText('Failed to send. Please try again.')).toBeInTheDocument();
  });

  it('Spanish', async () => {
    refuse(409, { code: 'trade_not_on_project' });
    await sendRequest('es');
    expect(await screen.findByText(/Este proyecto ya no incluye Painter/)).toBeInTheDocument();
  });
});
