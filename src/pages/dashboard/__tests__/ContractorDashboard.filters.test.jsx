import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Routes, Route, useNavigate } from 'react-router-dom';
import { http, HttpResponse } from 'msw';
import { server } from '../../../test/server.js';
import { API } from '../../../test/mocks/handlers.js';
import { renderWithProviders, signInAsContractor, setLang } from '../../../test/utils.jsx';
import useSearchWatchStore from '../../../stores/searchWatchStore.js';

/**
 * QA findings B8 and B9 — the contractor's search filters.
 *
 * B8  With "km" the big radius label showed the slider's number converted
 *     ("40 km" for 25) while 25 km was searched. The label is now the number
 *     that is searched.
 * B9  "Refine search" on an empty results page came back to the dashboard with
 *     every filter at its default. The filters now start as they were in the
 *     contractor's last search.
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

const SITE = {
  _id: 's1', name: 'Paint Tower', address: '3 Main St, New York, NY 10001', zip: '10001', city: 'New York', type: 'commercial', status: 'active',
  tradesNeeded: [{ name: 'Painter', assigned: false, budgetType: 'hours', totalHours: 8, workers_no: 1, requiredDate: '2099-12-01' }],
};

/** Stand-in for the results page: its "Refine search" goes back to the dashboard */
function Results() {
  const navigate = useNavigate();
  return <button onClick={() => navigate('/dashboard/contractor')}>Refine search</button>;
}

let searched;
function mount() {
  searched = [];
  server.use(
    http.get(`${API}/contractor/applications`, () => HttpResponse.json({ applications: [], reschedules: [], workerOffers: [], sentRequests: [] })),
    http.get(`${API}/contractor/sites`,                   () => HttpResponse.json({ sites: [SITE] })),
    http.get(`${API}/contractor/payment-approvals/count`, () => HttpResponse.json({ pendingCount: 0 })),
    http.get(`${API}/contractor/trade-grades/eligible`,   () => HttpResponse.json({ trades: [] })),
    http.get(`${API}/contractor/pending-deposits`,        () => HttpResponse.json({ pending: [], needsHours: [] })),
    http.get(`${API}/contractor/sites/:id/find-trades`, ({ request }) => {
      searched.push(Object.fromEntries(new URL(request.url).searchParams));
      return HttpResponse.json({ results: [], total: 0, requiredDate: null, nearest: null });
    }),
  );
  signInAsContractor();
  setLang('en');
  renderWithProviders(
    <Routes>
      <Route path="/dashboard/contractor" element={<ContractorDashboard />} />
      <Route path="/dashboard/contractor/trade-search" element={<Results />} />
    </Routes>,
    { route: '/dashboard/contractor' },
  );
}
// The three sliders, in page order: radius, max rate, min rating
const sliders = () => screen.getAllByRole('slider').map((s) => s.value);
const setSlider = (index, value) => fireEvent.change(screen.getAllByRole('slider')[index], { target: { value: String(value) } });
const tradeBox = () => screen.getByPlaceholderText('e.g. Painter, Plumber…');
async function quickSearch(user, text) {
  await user.clear(tradeBox());
  await user.type(tradeBox(), text);
  await user.click(screen.getByRole('button', { name: /search for trade/i }));
}
const saved = (search) => useSearchWatchStore.getState().saveSearch('contractor1', { kind: 'trades', siteId: 's1', siteName: 'Paint Tower', ...search }, []);

beforeEach(() => { useSearchWatchStore.setState({ byUser: {} }); });

describe('B8 — the radius label is the radius that is searched', () => {
  it('miles: "25 mi", and 25 mi is searched', async () => {
    const user = userEvent.setup();
    mount();
    await screen.findByText('Paint Tower');

    expect(screen.getAllByText('25 mi').length).toBeGreaterThan(0);
    await quickSearch(user, 'Painter');
    await screen.findByRole('button', { name: 'Refine search' });
    expect(searched[0]).toMatchObject({ distance: '25', unit: 'mi' });
  });

  it('miles, slider moved: the label and the search follow the slider', async () => {
    const user = userEvent.setup();
    mount();
    await screen.findByText('Paint Tower');

    setSlider(0, 60);

    expect(screen.getAllByText('60 mi').length).toBeGreaterThan(0);
    expect(screen.queryByText('25 mi')).not.toBeInTheDocument();
    await quickSearch(user, 'Painter');
    await screen.findByRole('button', { name: 'Refine search' });
    expect(searched[0]).toMatchObject({ distance: '60', unit: 'mi' });
  });

  it('switching km → mi keeps the number and changes only the unit that is searched', async () => {
    const user = userEvent.setup();
    mount();
    await screen.findByText('Paint Tower');

    setSlider(0, 40);
    await user.click(screen.getByRole('button', { name: 'km' }));
    expect(screen.getAllByText('40 km').length).toBeGreaterThan(0);
    await user.click(screen.getByRole('button', { name: 'mi' }));
    expect(screen.getAllByText('40 mi').length).toBeGreaterThan(0);
    expect(screen.queryByText(/\d+ km$/)).not.toBeInTheDocument();

    await quickSearch(user, 'Painter');
    await screen.findByRole('button', { name: 'Refine search' });
    expect(searched[0]).toMatchObject({ distance: '40', unit: 'mi' });
  });

  it('the project card\'s Find button names the same radius', async () => {
    mount();
    await screen.findByText('Paint Tower');
    setSlider(0, 45);
    expect(screen.getAllByText('45 mi').length).toBeGreaterThan(0);
    expect(screen.queryByText('25 mi')).not.toBeInTheDocument();
  });

  it('kilometres: the label says "25 km" — not "40 km" — and 25 km is searched', async () => {
    const user = userEvent.setup();
    mount();
    await screen.findByText('Paint Tower');

    await user.click(screen.getByRole('button', { name: 'km' }));

    expect(screen.getAllByText('25 km').length).toBeGreaterThan(0);
    expect(screen.queryByText('40 km')).not.toBeInTheDocument();

    setSlider(0, 60);
    expect(screen.getAllByText('60 km').length).toBeGreaterThan(0);
    expect(screen.queryByText('97 km')).not.toBeInTheDocument();

    await quickSearch(user, 'Painter');
    await screen.findByRole('button', { name: 'Refine search' });
    expect(searched[0]).toMatchObject({ distance: '60', unit: 'km' });
  });
});

describe('B8 — the "Find" button on a project card names the same radius', () => {
  // (the button shows when a trade is selected on the card — here through the last Quick Search)
  it.each([['mi'], ['km']])('%s', async (unit) => {
    saved({ trade: 'Painter', distance: 25, unit, maxRate: null, minRating: null, directSearch: true });
    mount();
    await screen.findByText('Paint Tower');

    expect(screen.getByText(`within 25 ${unit}`)).toBeInTheDocument();
    expect(screen.queryByText(/40 km/)).not.toBeInTheDocument();
  });
});

describe('B9 — the filters start as they were in the last search', () => {
  it('search with chosen filters → "Refine search" → the same filters are still set', async () => {
    const user = userEvent.setup();
    mount();
    await screen.findByText('Paint Tower');
    expect(sliders()).toEqual(['25', '300', '0']);

    await user.click(screen.getByRole('button', { name: 'km' }));
    setSlider(0, 60);
    setSlider(1, 80);
    setSlider(2, 4);
    await quickSearch(user, 'Painter');

    await user.click(await screen.findByRole('button', { name: 'Refine search' }));

    await screen.findByText('Paint Tower');
    expect(sliders()).toEqual(['60', '80', '4']);
    expect(screen.getAllByText('60 km').length).toBeGreaterThan(0);
    expect(tradeBox()).toHaveValue('Painter');
  });

  it('a search widened on the results page ("Search within 35 mi") comes back as 35', async () => {
    saved({ trade: 'Painter', distance: 35, unit: 'mi', maxRate: null, minRating: null, directSearch: true });
    mount();
    await screen.findByText('Paint Tower');

    expect(sliders()).toEqual(['35', '300', '0']);     // "any rate" and "any rating" stay at any
    expect(tradeBox()).toHaveValue('Painter');
  });

  it('a search made from a project card does not fill the Quick Search box', async () => {
    saved({ trade: 'Painter', distance: 50, unit: 'mi', maxRate: 100, minRating: null, directSearch: false });
    mount();
    await screen.findByText('Paint Tower');

    expect(sliders()).toEqual(['50', '100', '0']);
    expect(tradeBox()).toHaveValue('');
  });

  it('no search yet: the defaults', async () => {
    mount();
    await screen.findByText('Paint Tower');
    expect(sliders()).toEqual(['25', '300', '0']);
    expect(tradeBox()).toHaveValue('');
  });

  it('another user\'s search, or a trade pro\'s job search, is not used', async () => {
    useSearchWatchStore.getState().saveSearch('someone-else', { kind: 'trades', siteId: 's1', trade: 'Painter', distance: 90, unit: 'km', maxRate: 50, minRating: 5, directSearch: true }, []);
    useSearchWatchStore.getState().saveSearch('contractor1', { kind: 'jobs', distance: 120, unit: 'km', minGrade: 4, siteType: 'commercial' }, []);
    mount();
    await screen.findByText('Paint Tower');
    expect(sliders()).toEqual(['25', '300', '0']);
    expect(screen.getAllByText('25 mi').length).toBeGreaterThan(0);
  });

  it('odd saved values never break the sliders', async () => {
    saved({ trade: 'Not A Trade', distance: 9999, unit: 'parsecs', maxRate: 5000, minRating: 99, directSearch: true });
    mount();
    await screen.findByText('Paint Tower');
    expect(sliders()).toEqual(['200', '300', '5']);
    expect(screen.getAllByText('200 mi').length).toBeGreaterThan(0);
    expect(tradeBox()).toHaveValue('');
  });
});
