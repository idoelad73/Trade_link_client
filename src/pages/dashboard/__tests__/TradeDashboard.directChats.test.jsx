import { describe, it, expect, vi, beforeEach } from 'vitest';
import { waitFor, screen, within, fireEvent, act } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { server } from '../../../test/server.js';
import { API } from '../../../test/mocks/handlers.js';
import { renderWithProviders, signInAsTrade } from '../../../test/utils.jsx';
import useLiveStore from '../../../stores/liveStore.js';

/**
 * D1 — a trade pro could not see that a contractor had written in a direct
 * chat: nothing on their dashboard reacted to a chat message, and the only way
 * into a direct chat was a booking row in the calendar. They now have a 💬
 * icon with the number of unread messages, which opens their Direct chats page.
 */

vi.mock('../../../components/trade/TradeInfoModal.jsx', () => ({ default: () => null }));
vi.mock('../../../components/trade/TradeSchedule.jsx', () => ({ default: () => <div data-testid="schedule" /> }));
vi.mock('../../../components/trade/AvailabilityMessagesModal.jsx', () => ({ default: () => null }));

const navigateTo = vi.fn();
vi.mock('react-router-dom', async (orig) => ({ ...(await orig()), useNavigate: () => navigateTo }));

const { default: TradeDashboard } = await import('../TradeDashboard.jsx');

const unreadIs = (count) => server.use(http.get(`${API}/chat/direct/unread`, () => HttpResponse.json({ count: count(), chats: 1 })));
const mount = async () => {
  renderWithProviders(<TradeDashboard />);
  await waitFor(() => expect(screen.getByTestId('schedule')).toBeInTheDocument());
};

beforeEach(() => {
  navigateTo.mockClear();
  signInAsTrade();
  server.use(http.get(`${API}/trade/contractor-grades/eligible`, () => HttpResponse.json({ contractors: [] })));
});

describe('TradeDashboard — direct chats', () => {
  it('has a 💬 icon that opens the trade pro\'s Direct chats page', async () => {
    unreadIs(() => 0);
    await mount();
    fireEvent.click(screen.getByRole('button', { name: 'Direct Chats' }));
    expect(navigateTo).toHaveBeenCalledWith('/dashboard/trade/direct-chats');
  });

  it('shows how many direct messages are unread on the icon', async () => {
    unreadIs(() => 4);
    await mount();
    const icon = screen.getByRole('button', { name: 'Direct Chats' });
    await waitFor(() => expect(within(icon).getByTestId('direct-chats-badge')).toHaveTextContent('4'));
  });

  it('shows no number when everything is read', async () => {
    unreadIs(() => 0);
    await mount();
    await new Promise((r) => setTimeout(r, 100));
    expect(screen.queryByTestId('direct-chats-badge')).not.toBeInTheDocument();
  });

  it('the number appears by itself when a contractor writes (a live chat event)', async () => {
    let count = 0;
    unreadIs(() => count);
    await mount();
    expect(screen.queryByTestId('direct-chats-badge')).not.toBeInTheDocument();

    count = 1;
    act(() => useLiveStore.getState().bumpChat());
    expect(await screen.findByTestId('direct-chats-badge', {}, { timeout: 3000 })).toHaveTextContent('1');
  });

  it('the menu has a Direct Chats entry with the same number, opening the same page', async () => {
    unreadIs(() => 7);
    await mount();
    const entry = await screen.findByRole('button', { name: /Direct Chats\s*7/ });
    fireEvent.click(entry);
    expect(navigateTo).toHaveBeenCalledWith('/dashboard/trade/direct-chats');
  });
});
