import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, act, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Routes, Route, useNavigate } from 'react-router-dom';
import { renderWithProviders, signInAsTrade, setLang } from '../../../test/utils.jsx';
import useSearchWatchStore from '../../../stores/searchWatchStore.js';

/**
 * QA findings B8 and B9 on the trade pro's "Find a Job" filters:
 *  B8  with "km" the label showed the slider's number converted ("40 km" for
 *      25) while 25 km was searched;
 *  B9  "Refine search" came back to default filters.
 */

const api = {
  getMe: vi.fn(), updateSchedule: vi.fn(), getScheduleBookings: vi.fn(), findJobs: vi.fn(), watchJobs: vi.fn(),
  getTradeChatBySite: vi.fn(), getTradeDirectChat: vi.fn(), getDepositStatus: vi.fn(), checkWorkLog: vi.fn(),
};
vi.mock('../../../api/trade.js', () => ({
  getMe:               (...a) => api.getMe(...a),
  updateSchedule:      (...a) => api.updateSchedule(...a),
  getScheduleBookings: (...a) => api.getScheduleBookings(...a),
  findJobs:            (...a) => api.findJobs(...a),
  watchJobs:           (...a) => api.watchJobs(...a),
  getTradeChatBySite:  (...a) => api.getTradeChatBySite(...a),
  getTradeDirectChat:  (...a) => api.getTradeDirectChat(...a),
  getDepositStatus:    (...a) => api.getDepositStatus(...a),
  checkWorkLog:        (...a) => api.checkWorkLog(...a),
  requestReschedule: vi.fn(), removeBooking: vi.fn(), uploadChatFile: vi.fn(),
}));
vi.mock('../../../utils/toast.js', () => ({ toast: { error: vi.fn(), warning: vi.fn(), success: vi.fn(), info: vi.fn() } }));
vi.mock('../../shared/ChatPanel.jsx', () => ({ default: () => null }));
vi.mock('../WorkingHoursModal.jsx',   () => ({ default: () => null }));

const { default: TradeSchedule } = await import('../TradeSchedule.jsx');

function Results() {
  const navigate = useNavigate();
  return <button onClick={() => navigate('/dashboard/trade')}>Refine search</button>;
}
const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });
async function mount() {
  renderWithProviders(
    <Routes>
      <Route path="/dashboard/trade" element={<TradeSchedule />} />
      <Route path="/dashboard/trade/jobs" element={<Results />} />
    </Routes>,
    { route: '/dashboard/trade' },
  );
  await settle();
}
const radius = () => screen.getAllByRole('slider')[0];
const findButton = () => screen.getByRole('button', { name: /find a job/i });

beforeEach(() => {
  Object.values(api).forEach((fn) => fn.mockReset());
  api.getMe.mockResolvedValue({ bookings: [], busyDays: [] });
  api.getScheduleBookings.mockResolvedValue([]);
  api.getDepositStatus.mockResolvedValue({ hasDeposit: false });
  api.checkWorkLog.mockResolvedValue({ hasPending: false });
  api.findJobs.mockResolvedValue({ results: [], professionality: 'Painter', hourlyRate: 50 });
  useSearchWatchStore.setState({ byUser: {} });
  signInAsTrade();
  setLang('en');
});

describe('B8 — the radius label is the radius that is searched', () => {
  it('miles: "25 mi" and 25 mi is searched; move the slider and both follow', async () => {
    const user = userEvent.setup();
    await mount();
    expect(screen.getAllByText('25 mi').length).toBeGreaterThan(0);

    fireEvent.change(radius(), { target: { value: '55' } });

    expect(screen.getAllByText('55 mi').length).toBeGreaterThan(0);
    expect(screen.queryByText('25 mi')).not.toBeInTheDocument();
    await user.click(findButton());
    await screen.findByRole('button', { name: 'Refine search' });
    expect(api.findJobs.mock.calls[0].slice(0, 2)).toEqual([55, 'mi']);
  });

  it('kilometres: "25 km" — not "40 km" — and 25 km is searched', async () => {
    const user = userEvent.setup();
    await mount();
    expect(screen.getAllByText('25 mi').length).toBeGreaterThan(0);

    await user.click(screen.getByRole('button', { name: 'km' }));

    expect(screen.getAllByText('25 km').length).toBeGreaterThan(0);
    expect(screen.queryByText('40 km')).not.toBeInTheDocument();

    await user.click(findButton());
    await screen.findByRole('button', { name: 'Refine search' });
    expect(api.findJobs.mock.calls[0].slice(0, 2)).toEqual([25, 'km']);
  });
});

describe('B9 — the filters start as they were in the last search', () => {
  it('search with chosen filters → "Refine search" → the same filters are still set', async () => {
    const user = userEvent.setup();
    await mount();

    await user.click(screen.getByRole('button', { name: 'km' }));
    fireEvent.change(radius(), { target: { value: '70' } });
    await user.click(screen.getByRole('button', { name: /commercial/i }));
    await user.click(findButton());
    await user.click(await screen.findByRole('button', { name: 'Refine search' }));
    await settle();

    expect(radius().value).toBe('70');
    expect(screen.getAllByText('70 km').length).toBeGreaterThan(0);

    // …and searching again sends the same filters
    await user.click(findButton());
    await screen.findByRole('button', { name: 'Refine search' });
    expect(api.findJobs.mock.calls[1]).toEqual([70, 'km', null, 'commercial']);
  });

  it('starts from the saved job search', async () => {
    useSearchWatchStore.getState().saveSearch('trade1', { kind: 'jobs', distance: 40, unit: 'km', minGrade: 3, siteType: 'residential', trade: 'Painter' }, []);
    const user = userEvent.setup();
    await mount();

    expect(radius().value).toBe('40');
    await user.click(findButton());
    await screen.findByRole('button', { name: 'Refine search' });
    expect(api.findJobs.mock.calls[0]).toEqual([40, 'km', 3, 'residential']);
  });

  it('no search yet, or only a contractor-type search: the defaults', async () => {
    useSearchWatchStore.getState().saveSearch('trade1', { kind: 'trades', distance: 90, unit: 'km' }, []);
    const user = userEvent.setup();
    await mount();

    expect(radius().value).toBe('25');
    await user.click(findButton());
    await screen.findByRole('button', { name: 'Refine search' });
    expect(api.findJobs.mock.calls[0]).toEqual([25, 'mi', null, null]);
  });
});
