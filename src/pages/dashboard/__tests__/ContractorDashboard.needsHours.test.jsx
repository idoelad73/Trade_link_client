import { describe, it, expect, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { server } from '../../../test/server.js';
import { API } from '../../../test/mocks/handlers.js';
import { renderWithProviders, signInAsContractor, setLang } from '../../../test/utils.jsx';

/**
 * A booking approved on a trade that has no job hours has no deposit amount
 * (deposit = workers × rate × hours): the contractor was never asked for it and
 * the trade pro could not start work. The dashboard now lists these bookings
 * and sends the contractor to the project editor to add the hours.
 */

vi.mock('../../../components/contractor/ContractorInfoModal.jsx',         () => ({ default: () => null }));
vi.mock('../../../components/contractor/AddSiteModal.jsx',                () => ({ default: () => null }));
vi.mock('../../../components/contractor/UpdateSitePhotoModal.jsx',        () => ({ default: () => null }));
vi.mock('../../../components/contractor/ContractorApplicationsModal.jsx', () => ({ default: () => null }));
vi.mock('../../../components/contractor/DepositSummaryModal.jsx',         () => ({ default: () => null }));
vi.mock('../../../components/contractor/TradeGradesListModal.jsx',        () => ({ default: () => null }));
vi.mock('../../../components/contractor/SiteMessagesModal.jsx',           () => ({ default: () => null }));
vi.mock('../../../components/shared/RateCommentModal.jsx',                () => ({ default: () => null }));
// Stand-in for the project editor: shows which project it was opened for, and
// a button that reports a save (as the real one does through onUpdated).
vi.mock('../../../components/contractor/ManageTradesModal.jsx', () => ({
  default: ({ site, onUpdated }) => (
    <div>
      <p>editing:{site.name}</p>
      <button onClick={() => onUpdated(site)}>fake-save</button>
    </div>
  ),
}));

const { default: ContractorDashboard } = await import('../ContractorDashboard.jsx');

const SITE = { _id: 's9', name: 'Old Tower', tradesNeeded: [{ name: 'Painter', assigned: true, budgetType: 'amount', maxAmount: 500, totalHours: null }] };
const STUCK = { messageId: 'm1', siteId: 's9', siteName: 'Old Tower', tradeName: 'Painter', tradeProName: 'Pat Tradesman' };

function mount(pendingDeposits) {
  server.use(
    http.get(`${API}/contractor/applications`, () =>
      HttpResponse.json({ applications: [], reschedules: [], workerOffers: [], sentRequests: [] })),
    http.get(`${API}/contractor/sites`,                   () => HttpResponse.json({ sites: [] })),
    http.get(`${API}/contractor/sites/s9`,                () => HttpResponse.json({ site: SITE })),
    http.get(`${API}/contractor/payment-approvals/count`, () => HttpResponse.json({ pendingCount: 0 })),
    http.get(`${API}/contractor/trade-grades/eligible`,   () => HttpResponse.json({ trades: [] })),
    http.get(`${API}/contractor/pending-deposits`,        pendingDeposits),
  );
  signInAsContractor();
  setLang('en');
  return renderWithProviders(<ContractorDashboard />);
}

describe('ContractorDashboard — bookings stuck because the trade has no job hours', () => {
  it('lists them and explains what is missing', async () => {
    mount(() => HttpResponse.json({ pending: [], needsHours: [STUCK] }));

    expect(await screen.findByText(/1 booking can't get a deposit — job hours are missing/)).toBeInTheDocument();
    expect(screen.getByText('Old Tower')).toBeInTheDocument();
    expect(screen.getByText('Painter · Pat Tradesman')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /add hours/i })).toBeInTheDocument();
  });

  it('"Add hours" opens that project in the editor; after saving, the deposit request replaces the warning', async () => {
    const user = userEvent.setup();
    let hoursAdded = false;
    mount(() => HttpResponse.json(hoursAdded
      ? { pending: [{ key: 's9', siteId: 's9', messageId: null, siteName: 'Old Tower', total: 400,
            rows: [{ messageId: 'm1', tradeProName: 'Pat Tradesman', professionality: 'Painter', workers: 1, hourlyRate: 50, totalHours: 8, min_deposit: 400 }] }],
          needsHours: [] }
      : { pending: [], needsHours: [STUCK] }));

    await user.click(await screen.findByRole('button', { name: /add hours/i }));
    expect(await screen.findByText('editing:Old Tower')).toBeInTheDocument();

    hoursAdded = true;                                   // the contractor saved hours on the trade
    await user.click(screen.getByRole('button', { name: 'fake-save' }));

    await waitFor(() => expect(screen.queryByText(/job hours are missing/)).not.toBeInTheDocument());
    expect(screen.getByText(/1 job waiting on a deposit/)).toBeInTheDocument();
    expect(screen.getByText(/\$400\.00 deposit/)).toBeInTheDocument();
  });

  it('shows nothing when no booking is stuck — also with an older server reply that has no needsHours', async () => {
    mount(() => HttpResponse.json({ pending: [] }));
    await waitFor(() => expect(screen.getAllByText('Acme Builders').length).toBeGreaterThan(0));
    expect(screen.queryByText(/job hours are missing/)).not.toBeInTheDocument();
    expect(screen.queryByText(/waiting on a deposit/)).not.toBeInTheDocument();
  });
});
