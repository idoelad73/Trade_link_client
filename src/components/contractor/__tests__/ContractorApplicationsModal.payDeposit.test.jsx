import { describe, it, expect, vi } from 'vitest';
import { screen, fireEvent, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { server } from '../../../test/server.js';
import { API } from '../../../test/mocks/handlers.js';
import { renderWithProviders, signInAsContractor, setLang } from '../../../test/utils.jsx';
import ContractorApplicationsModal from '../ContractorApplicationsModal.jsx';

/**
 * Review item 1 — "an approved booking never reaches deposit".
 *
 * A Quick Search booking the trade pro agreed to exactly as asked now arrives
 * already confirmed. So the first thing the contractor sees of it in Job
 * Applications is an approved offer — it must say the deposit is not paid and
 * let them pay it right there. (It used to show "confirmed" and nothing else.)
 */

const tradePro = { _id: 't1', fullName: 'Pat Tradesman', professionality: 'Painter', photo: null, hourlyRate: 50 };
const direct = (over = {}) => ({
  _id: 'o1', tradePro, site: null, tradeName: 'Painter', requestedDate: '2099-12-01',
  workersOffered: 2, totalHours: 8, status: 'approved', min_deposit: 800, nextStep: 'deposit', ...over,
});
const site = { _id: 's1', name: 'Bennet House', tradesNeeded: [{ name: 'Painter', workers_no: 2, totalHours: 8 }] };

const open = (workerOffers, lang = 'en') => {
  server.use(http.get(`${API}/contractor/applications`, () =>
    HttpResponse.json({ applications: [], reschedules: [], workerOffers, sentRequests: [] })));
  signInAsContractor();
  setLang(lang);
  renderWithProviders(<ContractorApplicationsModal asPage onClose={vi.fn()} onApproved={vi.fn()} />);
};

describe('Job Applications — a confirmed booking whose deposit is not paid', () => {
  it('says so, with the amount, and "Pay deposit" opens the payment window', async () => {
    open([direct()]);

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Deposit of $800.00 not paid yet');
    expect(alert).toHaveTextContent(/not final/i);

    fireEvent.click(within(alert).getByRole('button', { name: 'Pay deposit' }));

    expect(await screen.findByText(/Authorize Deposit \$800\.00/)).toBeInTheDocument();
  });

  it('a project booking: "Pay deposit" opens the project\'s deposit', async () => {
    server.use(http.get(`${API}/contractor/sites/s1/deposit-summary`, () => HttpResponse.json({
      siteName: 'Bennet House', total: 800,
      rows: [{ messageId: 'o1', tradeName: 'Painter', professionality: 'Painter', tradeProName: 'Pat Tradesman', workers: 2, hourlyRate: 50, totalHours: 8, min_deposit: 800 }],
    })));
    open([direct({ site })]);

    fireEvent.click(await screen.findByRole('button', { name: 'Pay deposit' }));

    expect(await screen.findByText(/Authorize Deposit \$800\.00/)).toBeInTheDocument();
  });

  it('deposit paid: says "booked" and offers nothing to pay', async () => {
    open([direct({ nextStep: 'booked', depositStatus: 'held' })]);
    expect(await screen.findByText('✓ Deposit paid — booked')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Pay deposit' })).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it.each([
    ['still waiting for the contractor\'s confirmation', { status: 'pending', min_deposit: null, nextStep: 'confirm' }],
    ['confirmed but without an amount',                  { min_deposit: null, nextStep: 'no_amount' }],
    ['an older server answer (no next step)',            { nextStep: undefined }],
  ])('no "Pay deposit" when %s', async (_label, over) => {
    open([direct(over)]);
    await screen.findByText('Pat Tradesman');
    expect(screen.queryByRole('button', { name: 'Pay deposit' })).not.toBeInTheDocument();
  });

  it('Spanish', async () => {
    open([direct()], 'es');
    expect(await screen.findByRole('button', { name: 'Pagar depósito' })).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Depósito de $800.00 sin pagar');
  });
});

describe('Job Applications — a trade pro with no hourly rate (0)', () => {
  it('shows no "$0/hr" box', async () => {
    open([direct({ status: 'pending', min_deposit: null, nextStep: 'confirm', tradePro: { ...tradePro, hourlyRate: 0 } })]);
    await screen.findByText('Pat Tradesman');
    expect(screen.queryByText(/\$0\/hr/)).not.toBeInTheDocument();
    expect(screen.queryByText('Hourly Rate')).not.toBeInTheDocument();
  });

  it('shows the rate when there is one', async () => {
    open([direct({ status: 'pending', min_deposit: null, nextStep: 'confirm' })]);
    expect((await screen.findAllByText(/\$50\/hr/)).length).toBeGreaterThan(0);
  });
});
