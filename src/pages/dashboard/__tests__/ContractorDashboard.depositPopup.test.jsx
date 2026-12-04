import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, waitFor, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { server } from '../../../test/server.js';
import { API } from '../../../test/mocks/handlers.js';
import { renderWithProviders, signInAsContractor, setLang } from '../../../test/utils.jsx';
import useLiveStore from '../../../stores/liveStore.js';

/**
 * The "place your deposit" popup and live updates. Every live update (any
 * booking / chat-request / payment change) re-checks the projects, and that
 * check used to:
 *
 *  • REPLACE the popup that was open with another project's deposit — while
 *    the card form on screen still belonged to the first project;
 *  • open the popup again every time, right after the contractor closed it.
 */

vi.mock('../../../components/contractor/ContractorInfoModal.jsx',         () => ({ default: () => null }));
vi.mock('../../../components/contractor/AddSiteModal.jsx',                () => ({ default: () => null }));
vi.mock('../../../components/contractor/UpdateSitePhotoModal.jsx',        () => ({ default: () => null }));
vi.mock('../../../components/contractor/ContractorApplicationsModal.jsx', () => ({ default: () => null }));
vi.mock('../../../components/contractor/TradeGradesListModal.jsx',        () => ({ default: () => null }));
vi.mock('../../../components/contractor/SiteMessagesModal.jsx',           () => ({ default: () => null }));
vi.mock('../../../components/contractor/ManageTradesModal.jsx',           () => ({ default: () => null }));
vi.mock('../../../components/contractor/DirectChatsBox.jsx',              () => ({ default: () => null }));
vi.mock('../../../components/shared/RateCommentModal.jsx',                () => ({ default: () => null }));
// Stand-in for the deposit popup: shows which deposit it is for, and buttons
// for "closed without paying" and "paid" (the real payment form calls
// onSuccess and then onClose).
vi.mock('../../../components/contractor/DepositSummaryModal.jsx', () => ({
  default: ({ siteName, total, onClose, onSuccess }) => (
    <div data-testid="deposit-popup">
      <p>deposit:{siteName}:{total}</p>
      <button onClick={onClose}>fake-close</button>
      <button onClick={() => { onSuccess(); onClose(); }}>fake-paid</button>
    </div>
  ),
}));

const { default: ContractorDashboard } = await import('../ContractorDashboard.jsx');

const site = (id, name, depositHeld = false) => ({
  _id: id, name, address: '1 Main St', tradesNeeded: [{ name: 'Painter', assigned: true, depositHeld, workers_no: 1 }],
});

// What the fake server answers — the tests change it between live updates
let world;
beforeEach(() => {
  world = { sites: [site('s1', 'Old Tower')], summaries: { s1: { siteName: 'Old Tower', rows: [], total: 400 } }, asked: [] };
  useLiveStore.setState({ messagesVersion: 0 });
  vi.spyOn(console, 'log').mockImplementation(() => {});
});

function mount() {
  server.use(
    http.get(`${API}/contractor/applications`, () =>
      HttpResponse.json({ applications: [], reschedules: [], workerOffers: [], sentRequests: [] })),
    http.get(`${API}/contractor/sites`,                   () => HttpResponse.json({ sites: world.sites })),
    http.get(`${API}/contractor/payment-approvals/count`, () => HttpResponse.json({ pendingCount: 0 })),
    http.get(`${API}/contractor/trade-grades/eligible`,   () => HttpResponse.json({ trades: [] })),
    http.get(`${API}/contractor/pending-deposits`,        () => HttpResponse.json({ pending: [], needsHours: [] })),
    http.get(`${API}/contractor/sites/:id/deposit-summary`, ({ params }) => {
      world.asked.push(params.id);
      return HttpResponse.json(world.summaries[params.id] ?? { siteName: '', rows: [], total: 0 });
    }),
  );
  signInAsContractor();
  setLang('en');
  return renderWithProviders(<ContractorDashboard />);
}

// A live update arrives, and the dashboard finishes re-checking the deposits
async function liveUpdate(expectAsked) {
  const before = world.asked.length;
  act(() => useLiveStore.getState().bumpMessages());
  await waitFor(() => expect(world.asked.slice(before)).toEqual(expectAsked));
  await act(async () => { await new Promise((r) => setTimeout(r, 30)); });   // let the answer reach the screen
}

describe('ContractorDashboard — the deposit popup and live updates', () => {
  it('opens for a fully booked project that has no deposit yet', async () => {
    mount();
    expect(await screen.findByText('deposit:Old Tower:400')).toBeInTheDocument();
  });

  it('a live update never swaps the open popup for another project\'s deposit', async () => {
    mount();
    expect(await screen.findByText('deposit:Old Tower:400')).toBeInTheDocument();

    // A second project becomes fully booked, and it now comes FIRST in the list
    world.sites = [site('s2', 'New Mall'), site('s1', 'Old Tower')];
    world.summaries.s2 = { siteName: 'New Mall', rows: [], total: 300 };
    await liveUpdate(['s2']);

    expect(screen.getByText('deposit:Old Tower:400')).toBeInTheDocument();
    expect(screen.queryByText('deposit:New Mall:300')).not.toBeInTheDocument();
    expect(screen.getAllByTestId('deposit-popup')).toHaveLength(1);
  });

  it('a popup the contractor closed is not opened again by a live update', async () => {
    const user = userEvent.setup();
    mount();
    await user.click(await screen.findByRole('button', { name: 'fake-close' }));
    expect(screen.queryByTestId('deposit-popup')).not.toBeInTheDocument();

    await liveUpdate(['s1']);
    await liveUpdate(['s1']);
    expect(screen.queryByTestId('deposit-popup')).not.toBeInTheDocument();
  });

  it('…but it does come back when the amount to hold has changed', async () => {
    const user = userEvent.setup();
    mount();
    await user.click(await screen.findByRole('button', { name: 'fake-close' }));

    world.summaries.s1 = { siteName: 'Old Tower', rows: [], total: 650 };     // another trade pro was approved
    await liveUpdate(['s1']);
    expect(await screen.findByText('deposit:Old Tower:650')).toBeInTheDocument();
  });

  it('closing one project\'s popup still lets a live update offer ANOTHER project\'s deposit', async () => {
    const user = userEvent.setup();
    mount();
    await user.click(await screen.findByRole('button', { name: 'fake-close' }));

    world.sites = [site('s1', 'Old Tower'), site('s2', 'New Mall')];
    world.summaries.s2 = { siteName: 'New Mall', rows: [], total: 300 };
    await liveUpdate(['s1', 's2']);
    expect(await screen.findByText('deposit:New Mall:300')).toBeInTheDocument();
  });

  it('a PAID deposit is not remembered as "closed": a later deposit of the same amount is offered', async () => {
    const user = userEvent.setup();
    mount();
    await screen.findByText('deposit:Old Tower:400');

    world.sites = [site('s1', 'Old Tower', true)];                            // the hold is in place
    await user.click(screen.getByRole('button', { name: 'fake-paid' }));
    await waitFor(() => expect(screen.queryByTestId('deposit-popup')).not.toBeInTheDocument());
    await liveUpdate([]);                                                     // deposit held → nothing to ask about
    expect(screen.queryByTestId('deposit-popup')).not.toBeInTheDocument();

    world.sites = [site('s1', 'Old Tower', false)];                           // a new booking on the same project, same amount
    await liveUpdate(['s1']);
    expect(await screen.findByText('deposit:Old Tower:400')).toBeInTheDocument();
  });
});
