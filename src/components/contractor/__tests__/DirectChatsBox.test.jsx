import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { server } from '../../../test/server.js';
import { API } from '../../../test/mocks/handlers.js';
import { renderWithProviders, signInAsContractor } from '../../../test/utils.jsx';
import useAuthStore from '../../../stores/authStore.js';

// The chat itself uses a socket — stub it and just record how it was opened.
// `chatMounted` is called once per NEW panel (not on a re-render), so the tests
// can tell "a new chat panel" from "the old panel with other props".
const chatProps = vi.fn();
const chatMounted = vi.fn();
vi.mock('../../shared/ChatPanel.jsx', async () => {
  const { useEffect } = await import('react');
  return {
    default: (p) => {
      chatProps(p);
      useEffect(() => { chatMounted(p.tradeProId); }, []); // eslint-disable-line react-hooks/exhaustive-deps
      return <div data-testid="chat">{p.siteName}</div>;
    },
  };
});

const { default: DirectChatsBox } = await import('../DirectChatsBox.jsx');

const PARTNERS = [
  { tradeProId: 't1', fullName: 'Ann Painter', trade: 'Painter', photo: null, lastDate: '2099-12-04', lastMessage: { text: 'On my way', sender: 'trade', at: '2099-12-03T10:00:00Z' }, lastAt: '2099-12-03T10:00:00Z' },
  { tradeProId: 't2', fullName: 'Bob Plumber', trade: 'Plumber', photo: null, lastDate: '2099-12-05', lastMessage: null, lastAt: '2099-12-02T10:00:00Z' },
];

beforeEach(() => { chatProps.mockClear(); chatMounted.mockClear(); signInAsContractor({ _id: 'c1' }); });

describe('DirectChatsBox (contractor dashboard)', () => {
  it('lists quick-search trade pros with their last message, and opens the DIRECT chat', async () => {
    let historyUrl;
    server.use(
      http.get(`${API}/chat/direct/partners`, () => HttpResponse.json({ partners: PARTNERS })),
      http.get(`${API}/chat/:c/:t/:s`, ({ request }) => { historyUrl = new URL(request.url).pathname; return HttpResponse.json({ chat: { messages: [{ _id: 'm', sender: 'trade', text: 'On my way' }] } }); }),
    );
    const { findByRole, getByText, findAllByTestId } = renderWithProviders(<DirectChatsBox />);

    const ann = await findByRole('button', { name: /Ann Painter/ });
    expect(getByText('On my way')).toBeInTheDocument();
    expect(getByText(/Requested for/)).toBeInTheDocument();          // Bob: no messages yet → booking date

    fireEvent.click(ann);
    await findAllByTestId('chat');
    expect(historyUrl).toMatch(/\/chat\/[^/]+\/t1\/direct$/);
    await waitFor(() => expect(chatProps).toHaveBeenCalledWith(expect.objectContaining({ tradeProId: 't1', siteId: 'direct', userType: 'contractor' })));
  });

  // The real login answer calls the id `id` (not `_id`). The box read only
  // `_id`, asked the server for the chat of contractor "undefined", got an
  // error, and no direct chat ever opened for a real user.
  it('opens the chat for a user shaped like the real login answer ({ id }, no _id)', async () => {
    useAuthStore.setState({ user: { id: 'c1', companyName: 'Acme Builders', type: 'contractor' }, token: 'test-token', isAuthenticated: true });
    let historyUrl;
    server.use(
      http.get(`${API}/chat/direct/partners`, () => HttpResponse.json({ partners: PARTNERS })),
      http.get(`${API}/chat/:c/:t/:s`, ({ request }) => { historyUrl = new URL(request.url).pathname; return HttpResponse.json({ chat: { messages: [] } }); }),
    );
    const { findByRole, findAllByTestId } = renderWithProviders(<DirectChatsBox />);

    fireEvent.click(await findByRole('button', { name: /Ann Painter/ }));
    await findAllByTestId('chat');
    expect(historyUrl).toMatch(/\/chat\/c1\/t1\/direct$/);
    expect(chatProps).toHaveBeenCalledWith(expect.objectContaining({ contractorId: 'c1', tradeProId: 't1', siteId: 'direct' }));
  });

  it('says so — and asks the server nothing — when the signed-in user has no id at all', async () => {
    useAuthStore.setState({ user: { companyName: 'Acme Builders' }, token: 'test-token', isAuthenticated: true });
    let asked = false;
    server.use(
      http.get(`${API}/chat/direct/partners`, () => HttpResponse.json({ partners: PARTNERS })),
      http.get(`${API}/chat/:c/:t/:s`, () => { asked = true; return HttpResponse.json({ chat: { messages: [] } }); }),
    );
    const { findByRole, findByText, queryByTestId } = renderWithProviders(<DirectChatsBox />);

    fireEvent.click(await findByRole('button', { name: /Ann Painter/ }));
    expect(await findByText('Could not open this chat. Please try again.')).toBeInTheDocument();
    expect(queryByTestId('chat')).not.toBeInTheDocument();
    expect(asked).toBe(false);
  });

  // Clicking a second person while a chat was open kept the SAME chat panel:
  // the first person's messages stayed on screen under the second person's name.
  it('clicking another person opens a NEW chat panel with that person\'s messages', async () => {
    server.use(
      http.get(`${API}/chat/direct/partners`, () => HttpResponse.json({ partners: PARTNERS })),
      http.get(`${API}/chat/:c/:t/:s`, ({ params }) => HttpResponse.json({ chat: { messages: [{ _id: `m-${params.t}`, sender: 'trade', text: `from ${params.t}` }] } })),
    );
    const { findByRole, getByRole, findAllByTestId, findAllByText } = renderWithProviders(<DirectChatsBox />);

    fireEvent.click(await findByRole('button', { name: /Ann Painter/ }));
    await findAllByTestId('chat');
    await waitFor(() => expect(chatMounted.mock.calls.map((c) => c[0])).toEqual(['t1']));   // ONE panel (there used to be a mobile and a desktop one)

    fireEvent.click(getByRole('button', { name: /Bob Plumber/ }));
    await findAllByText(/Bob Plumber · Direct booking/);
    await waitFor(() => expect(chatMounted.mock.calls.map((c) => c[0])).toEqual(['t1', 't2']));
    expect(chatProps).toHaveBeenLastCalledWith(expect.objectContaining({
      tradeProId: 't2', initialMessages: [expect.objectContaining({ text: 'from t2' })],
    }));
  });

  it('explains how chats appear when there are none yet', async () => {
    server.use(http.get(`${API}/chat/direct/partners`, () => HttpResponse.json({ partners: [] })));
    const { findByText } = renderWithProviders(<DirectChatsBox />);
    expect(await findByText(/No direct chats yet/)).toBeInTheDocument();
  });
});
