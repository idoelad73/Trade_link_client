import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, act, fireEvent, waitFor } from '@testing-library/react';
import useAuthStore from '../../../stores/authStore.js';

/**
 * Direct-chat QA findings, inside the chat panel:
 *
 *  D1  a message that arrives while the chat is OPEN is read — the panel tells
 *      the server, so the 💬 badge does not count what the person is looking at
 *  D6  a chat opens with its newest messages only; older ones are loaded a
 *      page at a time with "Show earlier messages"
 */

function makeSocket(connected = true) {
  const listeners = {};
  return {
    connected,
    sent: [],
    on(ev, fn)  { (listeners[ev] ||= new Set()).add(fn); },
    off(ev, fn) { listeners[ev]?.delete(fn); },
    emit(ev, data) { this.sent.push({ ev, data }); },
    fire(ev, data) { [...(listeners[ev] ?? [])].forEach((fn) => fn(data)); },
    sentOf(ev) { return this.sent.filter((s) => s.ev === ev).map((s) => s.data); },
  };
}

let socket;
vi.mock('../../../api/socket.js', () => ({ getSocket: () => socket, disconnectSocket: vi.fn() }));

const getChatHistory = vi.fn();
vi.mock('../../../api/contractor.js', () => ({
  getChatHistory: (...a) => getChatHistory(...a),
  uploadChatFile: vi.fn(),
}));
const getEarlierChatMessages = vi.fn();
vi.mock('../../../api/chat.js', () => ({
  getEarlierChatMessages: (...a) => getEarlierChatMessages(...a),
}));

const { default: ChatPanel } = await import('../ChatPanel.jsx');

const KEY = { contractorId: 'c1', tradeProId: 't1', siteId: 'direct' };
const msg = (over = {}) => ({ _id: 'm1', sender: 'trade', text: 'Hello', timestamp: '2099-12-04T10:00:00Z', ...over });
const many = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => msg({ _id: `m${from + i}`, text: `text ${from + i}` }));
const panel = (over = {}) => (
  <ChatPanel {...KEY} siteName="Ann Painter" userType="contractor" initialMessages={[]} {...over} />
);
const earlierButton = () => screen.queryByRole('button', { name: 'Show earlier messages' });

beforeEach(() => {
  socket = makeSocket(true);
  getChatHistory.mockReset();
  getChatHistory.mockResolvedValue({ messages: [] });
  getEarlierChatMessages.mockReset();
  useAuthStore.setState({ token: 'tok-1', user: { id: 'c1' }, isAuthenticated: true });
});

describe('ChatPanel — D1: a message seen in the open chat is read', () => {
  it('tells the server when the OTHER person\'s message arrives in this chat', () => {
    render(panel());
    act(() => socket.fire('new_message', msg({ _id: 'a', ...KEY })));
    expect(socket.sentOf('mark_read')).toEqual([KEY]);
  });

  it('does not for my own message, nor for a message of another chat', () => {
    render(panel());
    act(() => socket.fire('new_message', msg({ _id: 'a', sender: 'contractor', ...KEY })));
    act(() => socket.fire('new_message', msg({ _id: 'b', ...KEY, tradeProId: 't2' })));
    act(() => socket.fire('new_message', msg({ _id: 'c', ...KEY, siteId: 's77' })));
    expect(socket.sentOf('mark_read')).toEqual([]);
  });

  it('a trade pro\'s panel does the same for the contractor\'s messages', () => {
    render(panel({ userType: 'trade' }));
    act(() => socket.fire('new_message', msg({ _id: 'a', sender: 'trade', ...KEY })));
    expect(socket.sentOf('mark_read')).toEqual([]);
    act(() => socket.fire('new_message', msg({ _id: 'b', sender: 'contractor', ...KEY })));
    expect(socket.sentOf('mark_read')).toEqual([KEY]);
  });
});

describe('ChatPanel — D6: older messages are loaded a page at a time', () => {
  it('a short chat has no "Show earlier messages"', () => {
    render(panel({ initialMessages: many(1, 5), initialHasMore: false }));
    expect(screen.getByText('text 5')).toBeInTheDocument();
    expect(earlierButton()).not.toBeInTheDocument();
  });

  it('loads the page before the oldest message on screen and puts it on top, in order', async () => {
    getEarlierChatMessages.mockResolvedValueOnce({ messages: many(1, 100), hasMore: false });
    const { container } = render(panel({ initialMessages: many(101, 200), initialHasMore: true }));
    expect(screen.queryByText('text 100')).not.toBeInTheDocument();

    fireEvent.click(earlierButton());
    expect(await screen.findByText('text 1')).toBeInTheDocument();
    expect(getEarlierChatMessages).toHaveBeenCalledWith('c1', 't1', 'direct', 'm101');

    const texts = [...container.querySelectorAll('p.break-words')].map((p) => p.textContent);
    expect(texts).toHaveLength(200);
    expect(texts[0]).toBe('text 1');
    expect(texts[99]).toBe('text 100');
    expect(texts[100]).toBe('text 101');
    expect(texts[199]).toBe('text 200');
    // Nothing older is left → the button goes away
    expect(earlierButton()).not.toBeInTheDocument();
  });

  it('keeps the button while the server says there is more, and asks from the new oldest message', async () => {
    getEarlierChatMessages
      .mockResolvedValueOnce({ messages: many(101, 200), hasMore: true })
      .mockResolvedValueOnce({ messages: many(1, 100), hasMore: false });
    render(panel({ initialMessages: many(201, 300), initialHasMore: true }));

    fireEvent.click(earlierButton());
    await screen.findByText('text 101');
    expect(earlierButton()).toBeInTheDocument();

    fireEvent.click(earlierButton());
    await screen.findByText('text 1');
    expect(getEarlierChatMessages).toHaveBeenLastCalledWith('c1', 't1', 'direct', 'm101');
    expect(earlierButton()).not.toBeInTheDocument();
  });

  it('never shows a message twice if the server sends one that is already on screen', async () => {
    getEarlierChatMessages.mockResolvedValueOnce({ messages: [...many(99, 100), msg({ _id: 'm101', text: 'text 101' })], hasMore: false });
    render(panel({ initialMessages: many(101, 200), initialHasMore: true }));

    fireEvent.click(earlierButton());
    await screen.findByText('text 99');
    expect(screen.getAllByText('text 101')).toHaveLength(1);
  });

  it('without the flag it is offered for a full first page (older callers) and not for a shorter one', () => {
    const { unmount } = render(panel({ initialMessages: many(1, 100) }));
    expect(earlierButton()).toBeInTheDocument();
    unmount();
    render(panel({ initialMessages: many(1, 99) }));
    expect(earlierButton()).not.toBeInTheDocument();
  });

  it('says so when the older messages cannot be loaded, and can be tried again', async () => {
    getEarlierChatMessages.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({ messages: many(1, 100), hasMore: false });
    render(panel({ initialMessages: many(101, 200), initialHasMore: true }));

    fireEvent.click(earlierButton());
    expect(await screen.findByText('Could not load earlier messages. Please try again.')).toBeInTheDocument();
    expect(screen.getByText('text 150')).toBeInTheDocument();          // what was on screen stays

    fireEvent.click(earlierButton());
    expect(await screen.findByText('text 1')).toBeInTheDocument();
    expect(screen.queryByText('Could not load earlier messages. Please try again.')).not.toBeInTheDocument();
  });

  it('a live message still lands at the end after older ones were loaded', async () => {
    getEarlierChatMessages.mockResolvedValueOnce({ messages: many(1, 100), hasMore: false });
    const { container } = render(panel({ initialMessages: many(101, 200), initialHasMore: true }));
    fireEvent.click(earlierButton());
    await screen.findByText('text 1');

    act(() => socket.fire('new_message', msg({ _id: 'live', text: 'brand new', ...KEY })));
    const texts = [...container.querySelectorAll('p.break-words')].map((p) => p.textContent);
    expect(texts[texts.length - 1]).toBe('brand new');
    expect(texts).toHaveLength(201);
  });

  it('after a reconnect the reload takes the server\'s word on whether older messages exist', async () => {
    getChatHistory.mockResolvedValue({ messages: many(101, 200), hasMore: true });
    render(panel({ initialMessages: many(1, 3), initialHasMore: false }));
    expect(earlierButton()).not.toBeInTheDocument();

    act(() => { socket.fire('disconnect'); socket.fire('connect'); });
    await waitFor(() => expect(earlierButton()).toBeInTheDocument());
    expect(screen.getByText('text 200')).toBeInTheDocument();
  });
});
