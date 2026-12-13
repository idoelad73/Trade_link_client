import { describe, it, expect, vi } from 'vitest';
import { screen } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { server } from '../../../test/server.js';
import { API } from '../../../test/mocks/handlers.js';
import { renderWithProviders, signInAsContractor, setLang } from '../../../test/utils.jsx';
import ContractorApplicationsModal from '../ContractorApplicationsModal.jsx';

/**
 * QA finding A2 — a trade pro changed their hourly rate after the contractor
 * asked, then said yes. The booking now waits for the contractor instead of
 * being confirmed at the new price; Job Applications must say WHY it waits and
 * what changed, before the contractor presses Approve.
 */

const tradePro = { _id: 't1', fullName: 'Pat Tradesman', professionality: 'Painter', photo: null, hourlyRate: 80 };
const offer = (over = {}) => ({
  _id: 'o1', tradePro, site: null, tradeName: 'Painter', requestedDate: '2099-12-01',
  workersOffered: 2, totalHours: 8, status: 'pending', min_deposit: null, nextStep: 'confirm',
  rateAtRequest: 50, rateChange: { from: 50, to: 80 }, ...over,
});

const open = (workerOffers, lang = 'en') => {
  server.use(http.get(`${API}/contractor/applications`, () =>
    HttpResponse.json({ applications: [], reschedules: [], workerOffers, sentRequests: [] })));
  signInAsContractor();
  setLang(lang);
  renderWithProviders(<ContractorApplicationsModal asPage onClose={vi.fn()} onApproved={vi.fn()} />);
};

describe('Job Applications — the trade pro\'s rate changed after the request', () => {
  it('says what the rate was, what it is now, and that approving accepts it', async () => {
    open([offer()]);

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('The hourly rate changed since you sent the request');
    expect(alert).toHaveTextContent('Pat Tradesman charged $50/hr then and charges $80/hr now');
    expect(alert).toHaveTextContent('Approving accepts the new rate');
    // the cost on the card is the one at the new rate: 2 × 8h × $80
    expect(screen.getByText('$1280.00')).toBeInTheDocument();
  });

  it('the trade pro had no rate when asked: says so, with the rate now — and never "$0/hr"', async () => {
    open([offer({ rateAtRequest: 0, rateChange: { from: 0, to: 80 } })]);

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Pat Tradesman had no hourly rate when you sent the request. Their rate is now $80/hr. Approving accepts this rate.');
    expect(alert).not.toHaveTextContent('$0/hr');
  });

  it('…in Spanish', async () => {
    open([offer({ rateAtRequest: 0, rateChange: { from: 0, to: 80 } })], 'es');
    expect(await screen.findByRole('alert')).toHaveTextContent('Pat Tradesman no tenía tarifa por hora cuando enviaste la solicitud. Su tarifa ahora es $80/h.');
  });

  it('no notice when the rate is the one that was asked at', async () => {
    open([offer({ rateChange: null })]);
    await screen.findByText('Pat Tradesman');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('no notice from an older server answer', async () => {
    open([offer({ rateChange: undefined })]);
    await screen.findByText('Pat Tradesman');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('no notice once the offer is confirmed', async () => {
    open([offer({ status: 'approved', nextStep: 'booked', min_deposit: 1280 })]);
    await screen.findByText('Pat Tradesman');
    expect(screen.queryByText(/hourly rate changed/i)).not.toBeInTheDocument();
  });

  it('Spanish', async () => {
    open([offer()], 'es');
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('La tarifa por hora cambió desde que enviaste la solicitud');
    expect(alert).toHaveTextContent('cobraba $50/h y ahora cobra $80/h');
  });
});
