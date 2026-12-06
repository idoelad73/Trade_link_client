import { describe, it, expect, vi } from 'vitest';
import { screen, waitFor, fireEvent, within, act } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { server } from '../../../test/server.js';
import { API } from '../../../test/mocks/handlers.js';
import { renderWithProviders, signInAsContractor } from '../../../test/utils.jsx';
import useLiveStore from '../../../stores/liveStore.js';

/**
 * getApplications returns approved worker offers and reschedules as well as
 * pending ones, so the contractor can review what they actioned. The navbar
 * badge must still count ONLY what is outstanding — counting array lengths
 * would leave it permanently lit.
 */

// Heavy children that fetch on mount and are irrelevant to the badge.
vi.mock('../../../components/contractor/ContractorInfoModal.jsx',         () => ({ default: () => null }));
vi.mock('../../../components/contractor/AddSiteModal.jsx',                () => ({ default: () => null }));
vi.mock('../../../components/contractor/ManageTradesModal.jsx',           () => ({ default: () => null }));
vi.mock('../../../components/contractor/UpdateSitePhotoModal.jsx',        () => ({ default: () => null }));
vi.mock('../../../components/contractor/ContractorApplicationsModal.jsx', () => ({ default: () => null }));
vi.mock('../../../components/contractor/DepositSummaryModal.jsx',         () => ({ default: () => null }));
vi.mock('../../../components/contractor/TradeGradesListModal.jsx',        () => ({ default: () => null }));
vi.mock('../../../components/contractor/SiteMessagesModal.jsx',           () => ({ default: () => null }));
vi.mock('../../../components/shared/RateCommentModal.jsx',                () => ({ default: () => null }));

const navigateTo = vi.fn();
vi.mock('react-router-dom', async (orig) => ({ ...(await orig()), useNavigate: () => navigateTo }));

const { default: ContractorDashboard } = await import('../ContractorDashboard.jsx');

const tradePro = { _id: 't1', fullName: 'Pat Tradesman', professionality: 'Painter', photo: null, hourlyRate: 50 };
const site     = { _id: 's1', name: 'Downtown Tower', tradesNeeded: [] };

function mountWith({ applications = [], reschedules = [], workerOffers = [] }) {
  server.use(
    http.get(`${API}/contractor/applications`, () =>
      HttpResponse.json({ applications, reschedules, workerOffers, sentRequests: [] })),
    http.get(`${API}/contractor/sites`,                     () => HttpResponse.json({ sites: [] })),
    http.get(`${API}/contractor/payment-approvals/count`,   () => HttpResponse.json({ pendingCount: 0 })),
    http.get(`${API}/contractor/trade-grades/eligible`,     () => HttpResponse.json({ trades: [] })),
    http.get(`${API}/contractor/pending-deposits`,          () => HttpResponse.json({ pending: [] })),
  );
  signInAsContractor();
  return renderWithProviders(<ContractorDashboard />);
}

const app     = (status) => ({ _id: `a-${status}`, tradePro, site, status, requestedDate: '2026-12-01' });
const offer   = (status) => ({ _id: `o-${status}`, tradePro, site, status, requestedDate: '2026-12-01', workersOffered: 1 });
const resched = (status) => ({ _id: `r-${status}`, tradePro, site, status, requestedDate: '2026-12-09' });

describe('ContractorDashboard — applications badge', () => {
  it('counts only pending items across all three lists', async () => {
    mountWith({
      applications: [app('pending'),     app('accepted')],
      workerOffers: [offer('pending'),   offer('approved')],
      reschedules:  [resched('pending'), resched('approved')],
    });

    // 3 pending out of 6 returned — not 6.
    await waitFor(() => expect(screen.getByText('3 apps')).toBeInTheDocument());
    expect(screen.queryByText('6 apps')).not.toBeInTheDocument();
  });

  it('clears the badge entirely once everything is actioned', async () => {
    mountWith({
      applications: [app('accepted')],
      workerOffers: [offer('approved')],
      reschedules:  [resched('approved')],
    });

    // signInAsContractor() seeds this company name; it renders in more than one
    // place, so wait on it with getAllBy before asserting the badge's absence —
    // an absence check that runs before load would pass for the wrong reason.
    await waitFor(() => expect(screen.getAllByText('Acme Builders').length).toBeGreaterThan(0));
    expect(screen.queryByText(/^\d+ apps?$/)).not.toBeInTheDocument();
  });

  it('uses the singular when exactly one item is outstanding', async () => {
    mountWith({ workerOffers: [offer('pending'), offer('approved')] });
    await waitFor(() => expect(screen.getByText('1 app')).toBeInTheDocument());
  });
});

describe('ContractorDashboard — direct chats', () => {
  it('are reached from a 💬 icon in the top bar, not shown on the dashboard', async () => {
    mountWith({});
    const icon = await screen.findByRole('button', { name: 'Direct Chats' });
    expect(screen.queryByText(/Direct chats/)).not.toBeInTheDocument();
    fireEvent.click(icon);
    expect(navigateTo).toHaveBeenCalledWith('/dashboard/contractor/direct-chats');
  });
});

// D1 — nothing showed that a trade pro had written in a direct chat: the 💬
// icon had no number, and the box with the last message left the dashboard.
describe('ContractorDashboard — unread direct messages on the 💬 icon', () => {
  const unreadIs = (count) => server.use(http.get(`${API}/chat/direct/unread`, () => HttpResponse.json({ count: count(), chats: 1 })));

  it('shows how many direct messages are unread', async () => {
    unreadIs(() => 3);
    mountWith({});
    const icon = await screen.findByRole('button', { name: 'Direct Chats' });
    await waitFor(() => expect(within(icon).getByTestId('direct-chats-badge')).toHaveTextContent('3'));
  });

  it('shows no number when everything is read', async () => {
    unreadIs(() => 0);
    mountWith({});
    await waitFor(() => expect(screen.getAllByText('Acme Builders').length).toBeGreaterThan(0));
    expect(screen.queryByTestId('direct-chats-badge')).not.toBeInTheDocument();
  });

  it('caps a very large number at 99+', async () => {
    unreadIs(() => 250);
    mountWith({});
    expect(await screen.findByTestId('direct-chats-badge')).toHaveTextContent('99+');
  });

  it('updates by itself when a chat message arrives, and clears when the chat is read', async () => {
    let count = 0;
    unreadIs(() => count);
    mountWith({});
    await waitFor(() => expect(screen.getAllByText('Acme Builders').length).toBeGreaterThan(0));
    expect(screen.queryByTestId('direct-chats-badge')).not.toBeInTheDocument();

    count = 2;
    act(() => useLiveStore.getState().bumpChat());          // the server says: a chat changed
    expect(await screen.findByTestId('direct-chats-badge', {}, { timeout: 3000 })).toHaveTextContent('2');

    count = 0;
    act(() => useLiveStore.getState().bumpChat());          // … and now: it was read
    await waitFor(() => expect(screen.queryByTestId('direct-chats-badge')).not.toBeInTheDocument(), { timeout: 3000 });
  });
});
