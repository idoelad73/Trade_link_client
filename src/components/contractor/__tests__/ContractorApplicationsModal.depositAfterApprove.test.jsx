import { describe, it, expect, vi } from 'vitest';
import { screen, waitFor, fireEvent } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { server } from '../../../test/server.js';
import { API } from '../../../test/mocks/handlers.js';
import { renderWithProviders, signInAsContractor } from '../../../test/utils.jsx';
import ContractorApplicationsModal from '../ContractorApplicationsModal.jsx';

// Approving a project booking that fills the trade must ask for the deposit
// right away — it used to appear only after going back to the dashboard.

const tradePro = { _id: 't1', fullName: 'Wallet Test', professionality: 'Painter', photo: null, hourlyRate: 20 };
const site     = { _id: 's1', name: 'Ziv Segev', tradesNeeded: [{ name: 'Painter', workers_no: 2, totalHours: 3 }] };
const offer    = { _id: 'o1', tradePro, site, tradeName: 'Painter', requestedDate: '2099-12-04', workersOffered: 2, totalHours: 3, status: 'pending' };
const summary  = {
  siteName: 'Ziv Segev', total: 120,
  rows: [{ messageId: 'o1', tradeName: 'Painter', professionality: 'Painter', tradeProName: 'Wallet Test', workers: 2, hourlyRate: 20, totalHours: 3, min_deposit: 120 }],
};

const setup = (slotsRemaining) => {
  const summaryCalls = vi.fn();
  server.use(
    http.get(`${API}/contractor/applications`, () =>
      HttpResponse.json({ applications: [], reschedules: [], workerOffers: [offer], sentRequests: [] })),
    http.patch(`${API}/contractor/messages/o1/approve-worker-offer`, () =>
      HttpResponse.json({ ok: true, slotsRemaining, siteId: 's1', minDeposit: 120, messageId: 'o1' })),
    http.get(`${API}/contractor/sites/s1/deposit-summary`, () => { summaryCalls(); return HttpResponse.json(summary); }),
  );
  signInAsContractor();
  renderWithProviders(<ContractorApplicationsModal asPage onClose={vi.fn()} onApproved={vi.fn()} />);
  return summaryCalls;
};

describe('ContractorApplicationsModal — deposit right after approval', () => {
  it('opens the deposit popup when the approval fills the project trade', async () => {
    setup(0);
    fireEvent.click(await screen.findByRole('button', { name: /approve 2 worker/i }));
    expect(await screen.findByText(/Authorize Deposit \$120\.00/)).toBeInTheDocument();
  });

  it('waits while the trade still has open slots', async () => {
    const summaryCalls = setup(1);
    fireEvent.click(await screen.findByRole('button', { name: /approve 2 worker/i }));
    await waitFor(() => expect(screen.queryByRole('button', { name: /approve 2 worker/i })).not.toBeInTheDocument());
    expect(summaryCalls).not.toHaveBeenCalled();
    expect(screen.queryByText(/Authorize Deposit/)).not.toBeInTheDocument();
  });
});
