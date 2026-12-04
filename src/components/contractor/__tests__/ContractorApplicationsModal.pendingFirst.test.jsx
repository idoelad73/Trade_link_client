import { describe, it, expect, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { server } from '../../../test/server.js';
import { API } from '../../../test/mocks/handlers.js';
import { renderWithProviders, signInAsContractor } from '../../../test/utils.jsx';
import ContractorApplicationsModal from '../ContractorApplicationsModal.jsx';

// Items waiting for the contractor's answer are listed first — inside each
// section, and the section holding them comes before sections with nothing pending.

const pro = (id, name) => ({ _id: id, fullName: name, professionality: 'Painter', photo: null, hourlyRate: 50 });
const site = { _id: 's1', name: 'Downtown Tower', address: '1 Main St', tradesNeeded: [{ name: 'Painter', workers_no: 3, totalHours: 6 }] };

const app = (id, name, status) => ({ _id: id, tradePro: pro(`t${id}`, name), site, tradeName: 'Painter', status, requestedDate: '2026-12-10', createdAt: '2026-12-01T10:00:00Z' });
const offer = (id, name, status) => ({ _id: id, tradePro: pro(`t${id}`, name), site: null, tradeName: 'Painter', status, requestedDate: '2026-12-04', workersOffered: 1, totalHours: 10 });

const reply = (body) => http.get(`${API}/contractor/applications`, () =>
  HttpResponse.json({ applications: [], reschedules: [], workerOffers: [], sentRequests: [], ...body }));

const order = (names) => names.map((n) => document.body.innerHTML.indexOf(n));

describe('ContractorApplicationsModal — pending first', () => {
  it('lists pending items before accepted ones inside a section', async () => {
    server.use(reply({ applications: [app('a1', 'Old Accepted', 'accepted'), app('a2', 'New Pending', 'pending')] }));
    signInAsContractor();
    renderWithProviders(<ContractorApplicationsModal onClose={vi.fn()} onApproved={vi.fn()} />);

    await waitFor(() => expect(screen.getByText('New Pending')).toBeInTheDocument());
    const [pending, accepted] = order(['New Pending', 'Old Accepted']);
    expect(pending).toBeLessThan(accepted);
  });

  it('shows a section with something pending before a section with nothing pending', async () => {
    server.use(reply({
      applications: [app('a1', 'Accepted Applicant', 'accepted')],
      workerOffers: [offer('o1', 'Pending Offer Pro', 'pending')],
    }));
    signInAsContractor();
    renderWithProviders(<ContractorApplicationsModal onClose={vi.fn()} onApproved={vi.fn()} />);

    await waitFor(() => expect(screen.getByText('Pending Offer Pro')).toBeInTheDocument());
    // The worker-offers section is placed first with CSS order
    const offersSection = screen.getByText('Pending Offer Pro').closest('[style]');
    const appsSection   = screen.getByText('Accepted Applicant').closest('[style]');
    expect(offersSection.style.order).toBe('0');
    expect(appsSection.style.order).toBe('1');
  });
});
