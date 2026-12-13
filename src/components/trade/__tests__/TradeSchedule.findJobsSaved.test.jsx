import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Routes, Route, useLocation } from 'react-router-dom';
import { renderWithProviders, signInAsTrade, setLang } from '../../../test/utils.jsx';
import useSearchWatchStore from '../../../stores/searchWatchStore.js';

/**
 * Review item 6 — the trade pro's "Find Jobs" search is remembered as their
 * last search (so the app can tell them when a new project matches it), and a
 * search that FAILED no longer says "no open jobs found".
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
  const { state } = useLocation();
  return <p>job results: {state.results.length} for {state.trade}</p>;
}
const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });
async function mount() {
  renderWithProviders(
    <Routes>
      <Route path="/" element={<TradeSchedule />} />
      <Route path="/dashboard/trade/jobs" element={<Results />} />
    </Routes>,
  );
  await settle();
}
const findButton = () => screen.getByRole('button', { name: /find a job/i });

beforeEach(() => {
  Object.values(api).forEach((fn) => fn.mockReset());
  api.getMe.mockResolvedValue({ bookings: [], busyDays: [] });
  api.getScheduleBookings.mockResolvedValue([]);
  api.getDepositStatus.mockResolvedValue({ hasDeposit: false });
  api.checkWorkLog.mockResolvedValue({ hasPending: false });
  useSearchWatchStore.setState({ byUser: {} });
  signInAsTrade();
  setLang('en');
});

describe('TradeSchedule — Find Jobs', () => {
  it('an empty search opens the results page and is remembered as the last search', async () => {
    const user = userEvent.setup();
    api.findJobs.mockResolvedValue({ results: [], professionality: 'Painter', hourlyRate: 50 });
    await mount();

    await user.click(findButton());

    expect(await screen.findByText('job results: 0 for Painter')).toBeInTheDocument();
    expect(api.findJobs).toHaveBeenCalledTimes(1);
    const [distance, unit] = api.findJobs.mock.calls[0];
    expect(useSearchWatchStore.getState().byUser.trade1).toMatchObject({
      search: { kind: 'jobs', distance, unit, trade: 'Painter' },
      seenIds: [], newIds: [],
    });
  });

  it('the jobs it found are remembered as already seen', async () => {
    const user = userEvent.setup();
    api.findJobs.mockResolvedValue({ results: [{ _id: 'j1', tradeEntry: {} }, { _id: 'j2', tradeEntry: {} }], professionality: 'Painter', hourlyRate: 50 });
    await mount();

    await user.click(findButton());

    await screen.findByText('job results: 2 for Painter');
    expect(useSearchWatchStore.getState().byUser.trade1.seenIds).toEqual(['j1', 'j2']);
  });

  it('a search that failed says so — not "no open jobs found" — and is not remembered', async () => {
    const user = userEvent.setup();
    api.findJobs.mockRejectedValue(new Error('network'));
    await mount();

    await user.click(findButton());

    expect(await screen.findByText('The job search failed. Please try again.')).toBeInTheDocument();
    expect(screen.queryByText(/no open jobs found/i)).not.toBeInTheDocument();
    expect(useSearchWatchStore.getState().byUser.trade1).toBeUndefined();
  });
});
