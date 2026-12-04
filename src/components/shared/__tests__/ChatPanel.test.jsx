import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, act, fireEvent, waitFor } from '@testing-library/react';
import useAuthStore from '../../../stores/authStore.js';

/**
 * The chat panel and the one shared socket:
 *
 *  • a live message for ANOTHER chat was shown inside the open chat;
 *  • after a network drop the panel said "Live" but had left its room on the
 *    server — no message arrived until the page was reloaded;
 *  • when the login token was refreshed the socket was replaced and the panel
 *    stayed on the old, closed one;
 *  • a message the server refused just disappeared;
 *  • pointing the panel at another person kept the previous person's messages.
 */

// A small stand-in for a socket.io client socket
function makeSocket(connected = true) {
  const listeners = {};
  return {
    connected,
    sent: [],
    on(ev, fn)  { (listeners[ev] ||= new Set()).add(fn); },
    off(ev, fn) { listeners[ev]?.delete(fn); },
    emit(ev, data) { this.sent.push({ ev, data }); },
    // test side: play an event coming from the server
    fire(ev, data) { [...(listeners[ev] ?? [])].forEach((fn) => fn(data)); },
    count(ev) { return listeners[ev]?.size ?? 0; },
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

const { default: ChatPanel } = await import('../ChatPanel.jsx');

const KEY = { contractorId: 'c1', tradeProId: 't1', siteId: 'direct' };
const msg = (over = {}) => ({ _id: 'm1', sender: 'trade', text: 'Hello', timestamp: '2099-12-04T10:00:00Z', ...over });
const panel = (over = {}) => (
  <ChatPanel {...KEY} siteName="Ann Painter" userType="contractor" initialMessages={[]} {...over} />
);

beforeEach(() => {
  socket = makeSocket(true);
  getChatHistory.mockReset();
  getChatHistory.mockResolvedValue({ messages: [] });
  useAuthStore.setState({ token: 'tok-1', user: { id: 'c1' }, isAuthenticated: true });
});

describe('ChatPanel — only this chat\'s messages', () => {
  it('joins its chat when it opens', () => {
    render(panel());
    expect(socket.sentOf('join_chat')).toEqual([KEY]);
    expect(screen.getByText('Live')).toBeInTheDocument();
  });

  it('shows a live message for this chat and ignores one for another chat', () => {
    render(panel());
    act(() => socket.fire('new_message', msg({ _id: 'a', text: 'For Bob only', ...KEY, tradeProId: 't2' })));
    act(() => socket.fire('new_message', msg({ _id: 'b', text: 'Other project', ...KEY, siteId: 's77' })));
    act(() => socket.fire('new_message', msg({ _id: 'c', text: 'For this chat', ...KEY })));

    expect(screen.getByText('For this chat')).toBeInTheDocument();
    expect(screen.queryByText('For Bob only')).not.toBeInTheDocument();
    expect(screen.queryByText('Other project')).not.toBeInTheDocument();
  });

  it('still accepts a message with no address (older server), and never shows the same message twice', () => {
    render(panel());
    act(() => socket.fire('new_message', msg({ _id: 'x', text: 'No address' })));
    act(() => socket.fire('new_message', msg({ _id: 'x', text: 'No address' })));
    expect(screen.getAllByText('No address')).toHaveLength(1);
  });

  it('leaves the chat room when it closes, and stops listening', () => {
    const { unmount } = render(panel());
    unmount();
    expect(socket.sentOf('leave_chat')).toEqual([KEY]);
    expect(socket.count('new_message')).toBe(0);
    expect(socket.count('connect')).toBe(0);
  });
});

describe('ChatPanel — after a network drop or a new login token', () => {
  it('joins again on every reconnect and reloads the messages it missed', async () => {
    render(panel({ initialMessages: [msg({ _id: 'old', text: 'Before the drop' })] }));
    expect(getChatHistory).not.toHaveBeenCalled();           // first open: the opener already loaded the history

    act(() => socket.fire('disconnect'));
    expect(screen.getByText('Connecting…')).toBeInTheDocument();

    getChatHistory.mockResolvedValue({ messages: [
      msg({ _id: 'old', text: 'Before the drop' }),
      msg({ _id: 'missed', text: 'Sent while you were offline' }),
    ] });
    act(() => socket.fire('connect'));

    expect(socket.sentOf('join_chat')).toEqual([KEY, KEY]);
    expect(getChatHistory).toHaveBeenCalledWith('c1', 't1', 'direct');
    expect(await screen.findByText('Sent while you were offline')).toBeInTheDocument();
    expect(screen.getAllByText('Before the drop')).toHaveLength(1);
    expect(screen.getByText('Live')).toBeInTheDocument();
  });

  it('a live message that arrives while the reload is running is kept', async () => {
    render(panel());
    let answer;
    getChatHistory.mockReturnValue(new Promise((resolve) => { answer = resolve; }));
    act(() => socket.fire('connect'));                                         // reload starts
    act(() => socket.fire('new_message', msg({ _id: 'live', text: 'Just now', ...KEY })));
    await act(async () => { answer({ messages: [msg({ _id: 'h1', text: 'From history' })] }); });

    expect(screen.getByText('From history')).toBeInTheDocument();
    expect(screen.getByText('Just now')).toBeInTheDocument();
  });

  it('moves to the new socket when the login token is refreshed', async () => {
    render(panel());
    const first = socket;
    const second = makeSocket(true);

    socket = second;                                          // api/socket.js hands out a new socket…
    first.connected = false;                                  // …and closes the old one
    act(() => useAuthStore.setState({ token: 'tok-2' }));

    expect(first.count('new_message')).toBe(0);               // no longer listening on the old socket
    expect(second.sentOf('join_chat')).toEqual([KEY]);
    expect(screen.getByText('Live')).toBeInTheDocument();

    act(() => second.fire('new_message', msg({ _id: 'n', text: 'On the new socket', ...KEY })));
    expect(await screen.findByText('On the new socket')).toBeInTheDocument();
  });

  it('opened while offline: shows "Connecting…", then joins when the socket connects', () => {
    socket = makeSocket(false);
    render(panel());
    expect(socket.sentOf('join_chat')).toEqual([]);
    expect(screen.getByText('Connecting…')).toBeInTheDocument();

    socket.connected = true;
    act(() => socket.fire('connect'));
    expect(socket.sentOf('join_chat')).toEqual([KEY]);
    expect(screen.getByText('Live')).toBeInTheDocument();
  });
});

describe('ChatPanel — a message the server refused', () => {
  const type = (text) => fireEvent.change(screen.getByPlaceholderText('Message…'), { target: { value: text } });
  const pressEnter = () => fireEvent.keyDown(screen.getByPlaceholderText('Message…'), { key: 'Enter' });

  it('says so and gives the typed text back', () => {
    render(panel());
    type('Can you start Monday?');
    pressEnter();
    expect(socket.sentOf('send_message')).toEqual([{ ...KEY, text: 'Can you start Monday?' }]);
    expect(screen.getByPlaceholderText('Message…')).toHaveValue('');

    act(() => socket.fire('chat_error', { message: 'You cannot write in this chat.', ...KEY }));

    expect(screen.getByRole('alert')).toHaveTextContent('You cannot write in this chat.');
    expect(screen.getByPlaceholderText('Message…')).toHaveValue('Can you start Monday?');
  });

  it('ignores a refusal that is about another chat', () => {
    render(panel());
    act(() => socket.fire('chat_error', { message: 'Not yours', ...KEY, tradeProId: 't2' }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('the error goes away with the next message, and a delivered message is not given back', () => {
    render(panel());
    type('First');
    pressEnter();
    act(() => socket.fire('chat_error', { message: 'Something went wrong. Please try again.' }));
    expect(screen.getByRole('alert')).toBeInTheDocument();

    pressEnter();                                             // sends the restored text again
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    act(() => socket.fire('new_message', msg({ _id: 'ok', sender: 'contractor', text: 'First', ...KEY })));

    // a later, unrelated error must not put the delivered text back in the box
    act(() => socket.fire('chat_error', { message: 'Later problem', ...KEY }));
    expect(screen.getByPlaceholderText('Message…')).toHaveValue('');
  });
});

describe('ChatPanel — pointed at another person', () => {
  it('loads that person\'s conversation instead of keeping the previous one', async () => {
    const { rerender } = render(panel({ initialMessages: [msg({ _id: 'ann1', text: 'Ann says hi' })] }));
    expect(screen.getByText('Ann says hi')).toBeInTheDocument();

    getChatHistory.mockResolvedValue({ messages: [msg({ _id: 'bob1', text: 'Bob says hi' })] });
    rerender(panel({ tradeProId: 't2', siteName: 'Bob Plumber', initialMessages: [msg({ _id: 'ann1', text: 'Ann says hi' })] }));

    expect(await screen.findByText('Bob says hi')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText('Ann says hi')).not.toBeInTheDocument());
    expect(getChatHistory).toHaveBeenCalledWith('c1', 't2', 'direct');
    expect(socket.sentOf('leave_chat')).toEqual([KEY]);
    expect(socket.sentOf('join_chat')).toEqual([KEY, { ...KEY, tradeProId: 't2' }]);
  });
});
