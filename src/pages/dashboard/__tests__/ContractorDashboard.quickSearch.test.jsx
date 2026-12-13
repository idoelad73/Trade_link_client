import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Routes, Route, useLocation } from 'react-router-dom';
import { http, HttpResponse } from 'msw';
import { server } from '../../../test/server.js';
import { API } from '../../../test/mocks/handlers.js';
import { swalFire } from '../../../test/mocks/swal.js';
import { renderWithProviders, signInAsContractor, setLang } from '../../../test/utils.jsx';
import useSearchWatchStore from '../../../stores/searchWatchStore.js';

/**
 * Review item 6 — Quick Search on the contractor dashboard.
 *
 * Searching for a real trade that none of the contractor's projects lists
 * (the review's screenshot: "HVAC Technician") was answered with "Trade not
 * found — there is no such profession". It now searches near the first
 * project. And every search is remembered as the contractor's last search.
 */

vi.mock('../../../components/contractor/ContractorInfoModal.jsx',         () => ({ default: () => null }));
vi.mock('../../../components/contractor/AddSiteModal.jsx',                () => ({ default: () => null }));
vi.mock('../../../components/contractor/UpdateSitePhotoModal.jsx',        () => ({ default: () => null }));
vi.mock('../../../components/contractor/ContractorApplicationsModal.jsx', () => ({ default: () => null }));
vi.mock('../../../components/contractor/DepositSummaryModal.jsx',         () => ({ default: () => null }));
vi.mock('../../../components/contractor/TradeGradesListModal.jsx',        () => ({ default: () => null }));
vi.mock('../../../components/contractor/SiteMessagesModal.jsx',           () => ({ default: () => null }));
vi.mock('../../../components/contractor/ManageTradesModal.jsx',           () => ({ default: () => null }));
vi.mock('../../../components/shared/RateCommentModal.jsx',                () => ({ default: () => null }));
vi.mock('../../../hooks/useTradeRate.js', () => ({ default: () => null }));

const { default: ContractorDashboard } = await import('../ContractorDashboard.jsx');

const site = (id, name, trades) => ({
  _id: id, name, address: '3 Main St, New York, NY 10001', zip: '10001', city: 'New York', type: 'commercial', status: 'active',
  tradesNeeded: trades.map((t) => ({ name: t, assigned: false, budgetType: 'hours', totalHours: 8, workers_no: 1, requiredDate: '2099-12-01' })),
});
const PAINT   = site('s1', 'Paint Tower', ['Painter']);
const PLUMB   = site('s2', 'Pipe House',  ['Plumber']);

function Results() {
  const { state } = useLocation();
  return <p>results for {state.trade} near {state.siteName} ({state.directSearch ? 'quick' : 'project'})</p>;
}

let searched;
function mount(sites) {
  searched = [];
  server.use(
    http.get(`${API}/contractor/applications`, () => HttpResponse.json({ applications: [], reschedules: [], workerOffers: [], sentRequests: [] })),
    http.get(`${API}/contractor/sites`,                   () => HttpResponse.json({ sites })),
    http.get(`${API}/contractor/payment-approvals/count`, () => HttpResponse.json({ pendingCount: 0 })),
    http.get(`${API}/contractor/trade-grades/eligible`,   () => HttpResponse.json({ trades: [] })),
    http.get(`${API}/contractor/pending-deposits`,        () => HttpResponse.json({ pending: [], needsHours: [] })),
    http.get(`${API}/contractor/sites/:id/find-trades`, ({ params, request }) => {
      searched.push({ siteId: params.id, ...Object.fromEntries(new URL(request.url).searchParams) });
      return HttpResponse.json({ results: [], total: 0, requiredDate: null, nearest: null });
    }),
  );
  signInAsContractor();
  setLang('en');
  renderWithProviders(
    <Routes>
      <Route path="/" element={<ContractorDashboard />} />
      <Route path="/dashboard/contractor/trade-search" element={<Results />} />
    </Routes>,
  );
}

async function quickSearch(user, text) {
  await user.type(await screen.findByPlaceholderText('e.g. Painter, Plumber…'), text);
  await user.click(screen.getByRole('button', { name: /search for trade/i }));
}

beforeEach(() => { useSearchWatchStore.setState({ byUser: {} }); });

describe('Quick Search', () => {
  it('a real trade that no project lists: searches near the first project — no "no such profession"', async () => {
    const user = userEvent.setup();
    mount([PAINT, PLUMB]);
    await screen.findByText('Paint Tower');

    await quickSearch(user, 'HVAC Technician');

    expect(await screen.findByText('results for HVAC Technician near Paint Tower (quick)')).toBeInTheDocument();
    expect(searched).toEqual([expect.objectContaining({ siteId: 's1', trade: 'HVAC Technician', distance: '25', unit: 'mi' })]);
    expect(swalFire).not.toHaveBeenCalled();
  });

  it('a trade one of the projects lists: searches near THAT project, as before', async () => {
    const user = userEvent.setup();
    mount([PAINT, PLUMB]);
    await screen.findByText('Pipe House');

    await quickSearch(user, 'Plumber');

    expect(await screen.findByText('results for Plumber near Pipe House (quick)')).toBeInTheDocument();
    expect(searched[0].siteId).toBe('s2');
  });

  it('the search is remembered as the contractor\'s last search', async () => {
    const user = userEvent.setup();
    mount([PAINT]);
    await screen.findByText('Paint Tower');

    await quickSearch(user, 'HVAC Technician');
    await screen.findByText(/results for HVAC Technician/);

    expect(useSearchWatchStore.getState().byUser.contractor1).toMatchObject({
      search: { kind: 'trades', siteId: 's1', siteName: 'Paint Tower', trade: 'HVAC Technician', distance: 25, unit: 'mi', maxRate: null, minRating: null, directSearch: true },
      seenIds: [], newIds: [],
    });
  });

  it('a word that is not a trade still gets "Trade not found"', async () => {
    const user = userEvent.setup();
    mount([PAINT]);
    await screen.findByText('Paint Tower');

    await quickSearch(user, 'Dragon Tamer');

    await waitFor(() => expect(swalFire).toHaveBeenCalledTimes(1));
    expect(swalFire.mock.calls[0][0]).toMatchObject({ icon: 'error', title: 'Trade not found' });
    expect(searched).toEqual([]);
  });
});
