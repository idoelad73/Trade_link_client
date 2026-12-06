import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, waitFor, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders, signInAsTrade, setLang } from '../../../test/utils.jsx';
import useLiveStore from '../../../stores/liveStore.js';

/**
 * Two bugs on the trade pro's schedule:
 *
 *  • The calendar reloads on every live update (e.g. a contractor sends a
 *    request). That reload put the SAVED busy days back over the days the
 *    trade pro had just marked and not saved yet — "Save Schedule" then stored
 *    the old list and said "saved".
 *
 *  • When a chat could not be loaded the chat was opened anyway, with no
 *    contractor in it: every message typed there was refused and lost.
 */

const api = {
  getMe: vi.fn(), updateSchedule: vi.fn(), getScheduleBookings: vi.fn(),
  getTradeChatBySite: vi.fn(), getTradeDirectChat: vi.fn(), getDepositStatus: vi.fn(), checkWorkLog: vi.fn(),
};
vi.mock('../../../api/trade.js', () => ({
  getMe:               (...a) => api.getMe(...a),
  updateSchedule:      (...a) => api.updateSchedule(...a),
  getScheduleBookings: (...a) => api.getScheduleBookings(...a),
  getTradeChatBySite:  (...a) => api.getTradeChatBySite(...a),
  getTradeDirectChat:  (...a) => api.getTradeDirectChat(...a),
  getDepositStatus:    (...a) => api.getDepositStatus(...a),
  checkWorkLog:        (...a) => api.checkWorkLog(...a),
  findJobs: vi.fn(), requestReschedule: vi.fn(), removeBooking: vi.fn(), uploadChatFile: vi.fn(),
}));
const toastError = vi.fn();
vi.mock('../../../utils/toast.js', () => ({ toast: { error: (...a) => toastError(...a), warning: vi.fn(), success: vi.fn(), info: vi.fn() } }));
vi.mock('../../shared/ChatPanel.jsx',    () => ({ default: (p) => <div data-testid="chat">chat:{p.contractorId}:{p.siteId}</div> }));
vi.mock('../WorkingHoursModal.jsx',      () => ({ default: () => null }));

const { default: TradeSchedule } = await import('../TradeSchedule.jsx');

const now = new Date();
const pad = (n) => String(n).padStart(2, '0');
const TODAY = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
const FAR   = '2099-01-01';                       // a saved busy day outside the month on screen

// Today is never "past", so its calendar cell is always a button
const todayCell = () => screen.getByRole('button', { name: new RegExp(`^${now.getDate()}$`) });
const saveButton = () => screen.getByRole('button', { name: 'Save Schedule' });
const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });

async function liveUpdate() {
  const before = api.getMe.mock.calls.length;
  act(() => useLiveStore.getState().bumpMessages());
  await waitFor(() => expect(api.getMe.mock.calls.length).toBe(before + 1));
  await settle();
}

beforeEach(() => {
  Object.values(api).forEach((fn) => fn.mockReset());
  toastError.mockReset();
  api.getMe.mockResolvedValue({ bookings: [], busyDays: [] });
  api.getScheduleBookings.mockResolvedValue([]);
  api.updateSchedule.mockResolvedValue({});
  api.getDepositStatus.mockResolvedValue({ hasDeposit: false });
  api.checkWorkLog.mockResolvedValue({ hasPending: false });
  useLiveStore.setState({ messagesVersion: 0 });
  signInAsTrade({ _id: 't1' });
  setLang('en');
});

describe('TradeSchedule — unsaved busy days survive a live update', () => {
  it('a day marked but not saved yet is still there after a live update, and Save stores it', async () => {
    const user = userEvent.setup();
    renderWithProviders(<TradeSchedule />);
    await settle();

    await user.click(todayCell());
    await liveUpdate();                                        // the server still says: no busy days
    await liveUpdate();

    await user.click(saveButton());
    await waitFor(() => expect(api.updateSchedule).toHaveBeenCalledWith([TODAY]));
    expect(await screen.findByRole('button', { name: '✓ Schedule saved' })).toBeInTheDocument();
  });

  it('an answer that was requested BEFORE the change does not undo it either', async () => {
    const user = userEvent.setup();
    let answer;
    api.getMe.mockReturnValueOnce(new Promise((resolve) => { answer = resolve; }));
    renderWithProviders(<TradeSchedule />);

    await user.click(todayCell());                             // the first load is still on its way
    await act(async () => { answer({ bookings: [], busyDays: [FAR] }); });
    await settle();

    await user.click(saveButton());
    await waitFor(() => expect(api.updateSchedule).toHaveBeenCalledWith([TODAY]));
  });

  it('with nothing unsaved, a live update still shows the busy days from the server', async () => {
    const user = userEvent.setup();
    renderWithProviders(<TradeSchedule />);
    await settle();

    api.getMe.mockResolvedValue({ bookings: [], busyDays: [FAR] });
    await liveUpdate();

    await user.click(todayCell());
    await user.click(saveButton());
    await waitFor(() => expect(api.updateSchedule).toHaveBeenCalledWith([FAR, TODAY]));
  });

  it('after a save, live updates are applied again', async () => {
    const user = userEvent.setup();
    renderWithProviders(<TradeSchedule />);
    await settle();

    await user.click(todayCell());
    await user.click(saveButton());
    await screen.findByRole('button', { name: '✓ Schedule saved' });

    api.getMe.mockResolvedValue({ bookings: [], busyDays: [TODAY, FAR] });   // e.g. changed on another device
    await liveUpdate();

    await user.click(todayCell());                             // un-mark today
    await user.click(saveButton());
    await waitFor(() => expect(api.updateSchedule).toHaveBeenLastCalledWith([FAR]));
  });

  it('a day changed WHILE the save is running stays unsaved — no "saved" until it is stored', async () => {
    const user = userEvent.setup();
    let finishSave;
    api.updateSchedule.mockReturnValueOnce(new Promise((resolve) => { finishSave = resolve; }));
    renderWithProviders(<TradeSchedule />);
    await settle();

    await user.click(todayCell());
    await user.click(saveButton());                            // saving [TODAY]…
    await user.click(todayCell());                             // …and the trade pro un-marks it meanwhile
    await act(async () => { finishSave({}); });

    expect(screen.queryByRole('button', { name: '✓ Schedule saved' })).not.toBeInTheDocument();
    await user.click(saveButton());
    await waitFor(() => expect(api.updateSchedule).toHaveBeenLastCalledWith([]));
    expect(await screen.findByRole('button', { name: '✓ Schedule saved' })).toBeInTheDocument();
  });
});

describe('TradeSchedule — a chat that could not be loaded is not opened', () => {
  const BOOKING = { dates: [TODAY], status: 'booked', siteId: 's1', siteName: 'Old Tower', contractorId: 'c1' };
  const ENTRY   = { date: TODAY, status: 'booked', siteId: 's1', siteName: 'Old Tower', contractorId: 'c1', workers: 1, totalHours: 8 };

  async function openBookedDay(user) {
    api.getMe.mockResolvedValue({ bookings: [BOOKING], busyDays: [] });
    api.getScheduleBookings.mockResolvedValue([ENTRY]);
    renderWithProviders(<TradeSchedule />);
    await user.click(await screen.findByRole('button', { name: /Old Tower/ }));
    return screen.findByRole('button', { name: 'Open chat' });
  }

  it('load failed: an error is shown and no chat opens', async () => {
    const user = userEvent.setup();
    api.getTradeChatBySite.mockRejectedValue(new Error('Network Error'));
    vi.spyOn(console, 'error').mockImplementation(() => {});

    await user.click(await openBookedDay(user));

    await waitFor(() => expect(toastError).toHaveBeenCalledWith('Could not open this chat. Please try again.'));
    expect(screen.queryByTestId('chat')).not.toBeInTheDocument();
  });

  it('load worked: the chat opens with the contractor in it', async () => {
    const user = userEvent.setup();
    api.getTradeChatBySite.mockResolvedValue({ chat: { messages: [] }, contractorId: 'c1' });

    await user.click(await openBookedDay(user));

    expect((await screen.findAllByText('chat:c1:s1')).length).toBeGreaterThan(0);
    expect(toastError).not.toHaveBeenCalled();
  });

  // D8 — there used to be two chat panels at once (a mobile and a desktop one,
  // one hidden with CSS): both joined the chat and both listened.
  it('opens exactly ONE chat panel', async () => {
    const user = userEvent.setup();
    api.getTradeChatBySite.mockResolvedValue({ chat: { messages: [] }, contractorId: 'c1' });

    await user.click(await openBookedDay(user));

    expect(await screen.findAllByTestId('chat')).toHaveLength(1);
  });
});
