import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fireEvent, waitFor, act } from '@testing-library/react';
import { http, HttpResponse, delay } from 'msw';
import { server } from '../../../test/server.js';
import { API } from '../../../test/mocks/handlers.js';
import { renderWithProviders, signInAsContractor, signInAsTrade } from '../../../test/utils.jsx';
import useLiveStore from '../../../stores/liveStore.js';

/**
 * Regression tests for the direct-chat QA findings (the list of direct chats):
 *
 *  D1  nothing showed that a person had written; a trade pro had no list at all
 *  D2  a failed load looked like "No direct chats yet"; a failed reload wiped
 *      the list that was on screen
 *  D5  click Ann, then Bob quickly → Ann's chat opened if her answer came last
 *  D6  every live chat event fetched the list again (5 events = 5 fetches)
 *  D8  two chat panels were mounted at once (mobile + desktop, one hidden)
 */

// The chat itself uses a socket — stub it and record how it was opened.
// `chatMounted` is called once per NEW panel (not on a re-render).
const chatProps = vi.fn();
const chatMounted = vi.fn();
vi.mock('../../shared/ChatPanel.jsx', async () => {
  const { useEffect } = await import('react');
  return {
    default: (p) => {
      chatProps(p);
      useEffect(() => { chatMounted(p.tradeProId); }, []); // eslint-disable-line react-hooks/exhaustive-deps
      return <div data-testid="chat" data-height={p.style?.height}>{p.siteName}<button onClick={p.onClose}>close chat</button></div>;
    },
  };
});

const { default: DirectChatsBox } = await import('../DirectChatsBox.jsx');

const PARTNERS = [
  { partnerId: 't1', contractorId: 'c1', tradeProId: 't1', fullName: 'Ann Painter', trade: 'Painter', photo: null, lastDate: '2099-12-04', lastMessage: { text: 'On my way', sender: 'trade', at: '2099-12-03T10:00:00Z' }, lastAt: '2099-12-03T10:00:00Z', unread: 2 },
  { partnerId: 't2', contractorId: 'c1', tradeProId: 't2', fullName: 'Bob Plumber', trade: 'Plumber', photo: null, lastDate: '2099-12-05', lastMessage: null, lastAt: '2099-12-02T10:00:00Z', unread: 0 },
];
const partnersOk = (list = PARTNERS) => http.get(`${API}/chat/direct/partners`, () => HttpResponse.json({ partners: list }));
const historyOk  = () => http.get(`${API}/chat/:c/:t/:s`, ({ params }) => HttpResponse.json({ chat: { messages: [{ _id: `m-${params.t}`, sender: 'trade', text: `from ${params.t}` }], hasMore: false } }));

const realMatchMedia = window.matchMedia;
beforeEach(() => { chatProps.mockClear(); chatMounted.mockClear(); signInAsContractor({ _id: 'c1' }); });
afterEach(() => { window.matchMedia = realMatchMedia; });

describe('D1 — new messages are visible in the list', () => {
  it('shows how many messages are unread for each person, and none where there are none', async () => {
    server.use(partnersOk());
    const { findByRole, getByRole, queryByLabelText, getByLabelText } = renderWithProviders(<DirectChatsBox />);

    const ann = await findByRole('button', { name: /Ann Painter/ });
    expect(getByLabelText('2 new messages')).toHaveTextContent('2');
    expect(ann).toContainElement(getByLabelText('2 new messages'));
    expect(getByRole('button', { name: /Bob Plumber/ })).toBeInTheDocument();
    expect(queryByLabelText(/^0 new/)).not.toBeInTheDocument();
  });

  it('says "1 new message" for one, and 99+ for very many', async () => {
    server.use(partnersOk([{ ...PARTNERS[0], unread: 1 }, { ...PARTNERS[1], unread: 250 }]));
    const { findByLabelText, getByLabelText } = renderWithProviders(<DirectChatsBox />);
    expect(await findByLabelText('1 new message')).toHaveTextContent('1');
    expect(getByLabelText('250 new messages')).toHaveTextContent('99+');
  });

  it('opening the chat reads it: the number goes away at once', async () => {
    server.use(partnersOk(), historyOk());
    const { findByRole, findByTestId, queryByLabelText } = renderWithProviders(<DirectChatsBox />);

    fireEvent.click(await findByRole('button', { name: /Ann Painter/ }));
    await findByTestId('chat');
    expect(queryByLabelText('2 new messages')).not.toBeInTheDocument();
  });

  it('a trade pro has the same list — of contractors — and opens the same direct chat from their side', async () => {
    signInAsTrade({ _id: undefined, id: 't9' });        // shaped like the real login answer
    let historyUrl;
    server.use(
      partnersOk([{ partnerId: 'c7', contractorId: 'c7', tradeProId: 't9', fullName: 'Acme Builders', trade: null, photo: null, lastDate: '2099-12-04', lastMessage: { text: 'See you at 8', sender: 'trade', at: '2099-12-03T10:00:00Z' }, lastAt: '2099-12-03T10:00:00Z', unread: 0 }]),
      http.get(`${API}/chat/:c/:t/:s`, ({ request }) => { historyUrl = new URL(request.url).pathname; return HttpResponse.json({ chat: { messages: [], hasMore: false } }); }),
    );
    const { findByRole, getByText, findByTestId } = renderWithProviders(<DirectChatsBox userType="trade" />);

    const acme = await findByRole('button', { name: /Acme Builders/ });
    expect(getByText(/Chat with contractors who asked for you/)).toBeInTheDocument();
    expect(getByText('You: See you at 8')).toBeInTheDocument();     // the trade pro's own last message

    fireEvent.click(acme);
    await findByTestId('chat');
    expect(historyUrl).toMatch(/\/chat\/c7\/t9\/direct$/);
    expect(chatProps).toHaveBeenLastCalledWith(expect.objectContaining({ contractorId: 'c7', tradeProId: 't9', siteId: 'direct', userType: 'trade' }));
  });

  it('a trade pro with no direct chats is told how they will appear', async () => {
    signInAsTrade();
    server.use(partnersOk([]));
    const { findByText } = renderWithProviders(<DirectChatsBox userType="trade" />);
    expect(await findByText(/When a contractor asks you for a date through the Quick Search/)).toBeInTheDocument();
  });
});

describe('D2 — a failed load is not "you have no chats"', () => {
  it('first load fails → an error with Try again (not the empty text); trying again shows the list', async () => {
    let fail = true;
    server.use(http.get(`${API}/chat/direct/partners`, () => (fail ? HttpResponse.json({ message: 'boom' }, { status: 500 }) : HttpResponse.json({ partners: PARTNERS }))));
    const { findByRole, findByText, queryByText } = renderWithProviders(<DirectChatsBox />);

    expect(await findByText(/Could not load your direct chats/)).toBeInTheDocument();
    expect(queryByText(/No direct chats yet/)).not.toBeInTheDocument();

    fail = false;
    fireEvent.click(await findByRole('button', { name: 'Try again' }));
    expect(await findByRole('button', { name: /Ann Painter/ })).toBeInTheDocument();
    expect(queryByText(/Could not load your direct chats/)).not.toBeInTheDocument();
  });

  it('a reload that fails keeps the list on screen and says it may be out of date', async () => {
    let fail = false;
    server.use(http.get(`${API}/chat/direct/partners`, () => (fail ? HttpResponse.error() : HttpResponse.json({ partners: PARTNERS }))));
    const { findByRole, findByText, getByRole, queryByText } = renderWithProviders(<DirectChatsBox />);
    await findByRole('button', { name: /Ann Painter/ });

    fail = true;
    act(() => useLiveStore.getState().bumpChat());        // a live event → the list reloads, and fails
    expect(await findByText(/Could not refresh this list/, {}, { timeout: 3000 })).toBeInTheDocument();
    expect(getByRole('button', { name: /Ann Painter/ })).toBeInTheDocument();
    expect(getByRole('button', { name: /Bob Plumber/ })).toBeInTheDocument();
    expect(queryByText(/No direct chats yet/)).not.toBeInTheDocument();

    fail = false;
    fireEvent.click(getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(queryByText(/Could not refresh this list/)).not.toBeInTheDocument());
    expect(getByRole('button', { name: /Ann Painter/ })).toBeInTheDocument();
  });

  it('an empty list from the server is still the friendly empty text', async () => {
    server.use(partnersOk([]));
    const { findByText, queryByRole } = renderWithProviders(<DirectChatsBox />);
    expect(await findByText(/No direct chats yet/)).toBeInTheDocument();
    expect(queryByRole('alert')).not.toBeInTheDocument();
  });
});

describe('D5 — the person clicked last is the chat that opens', () => {
  it('click Ann, then Bob, Ann\'s answer comes last → Bob\'s chat opens, Ann\'s never does', async () => {
    server.use(
      partnersOk(),
      http.get(`${API}/chat/:c/:t/:s`, async ({ params }) => {
        if (params.t === 't1') await delay(300);          // Ann's answer is the slow one
        return HttpResponse.json({ chat: { messages: [{ _id: `m-${params.t}`, sender: 'trade', text: `from ${params.t}` }], hasMore: false } });
      }),
    );
    const { findByRole, getByRole, findByText, queryByText } = renderWithProviders(<DirectChatsBox />);

    fireEvent.click(await findByRole('button', { name: /Ann Painter/ }));
    fireEvent.click(getByRole('button', { name: /Bob Plumber/ }));

    expect(await findByText(/Bob Plumber · Direct booking/)).toBeInTheDocument();
    await new Promise((r) => setTimeout(r, 500));           // Ann's late answer has arrived by now
    expect(queryByText(/Ann Painter · Direct booking/)).not.toBeInTheDocument();
    expect(chatMounted.mock.calls.map((c) => c[0])).toEqual(['t2']);
    expect(chatProps).toHaveBeenLastCalledWith(expect.objectContaining({ tradeProId: 't2', initialMessages: [expect.objectContaining({ text: 'from t2' })] }));
  });

  it('a chat that fails to open says so — but not when another person was clicked meanwhile', async () => {
    server.use(
      partnersOk(),
      http.get(`${API}/chat/:c/:t/:s`, async ({ params }) => {
        if (params.t === 't1') { await delay(200); return HttpResponse.json({ message: 'boom' }, { status: 500 }); }
        return HttpResponse.json({ chat: { messages: [], hasMore: false } });
      }),
    );
    const { findByRole, getByRole, findByText, queryByText } = renderWithProviders(<DirectChatsBox />);

    fireEvent.click(await findByRole('button', { name: /Ann Painter/ }));
    fireEvent.click(getByRole('button', { name: /Bob Plumber/ }));
    await findByText(/Bob Plumber · Direct booking/);
    await new Promise((r) => setTimeout(r, 400));
    expect(queryByText('Could not open this chat. Please try again.')).not.toBeInTheDocument();
  });
});

describe('D6 — a burst of live events is one reload', () => {
  it('5 chat events in a row → the list is fetched once more, not 5 times', async () => {
    let fetches = 0;
    server.use(http.get(`${API}/chat/direct/partners`, () => { fetches += 1; return HttpResponse.json({ partners: PARTNERS }); }));
    const { findByRole } = renderWithProviders(<DirectChatsBox />);
    await findByRole('button', { name: /Ann Painter/ });
    expect(fetches).toBe(1);

    for (let i = 0; i < 5; i += 1) act(() => useLiveStore.getState().bumpChat());
    await waitFor(() => expect(fetches).toBe(2), { timeout: 3000 });
    await new Promise((r) => setTimeout(r, 700));           // … and nothing more follows
    expect(fetches).toBe(2);
  });

  it('a live event still brings the new message into the list', async () => {
    let list = PARTNERS;
    server.use(http.get(`${API}/chat/direct/partners`, () => HttpResponse.json({ partners: list })));
    const { findByRole, findByText } = renderWithProviders(<DirectChatsBox />);
    await findByRole('button', { name: /Bob Plumber/ });

    list = [{ ...PARTNERS[1], lastMessage: { text: 'Running late', sender: 'trade', at: '2099-12-06T10:00:00Z' }, unread: 1 }, PARTNERS[0]];
    act(() => useLiveStore.getState().bumpChat());
    expect(await findByText('Running late', {}, { timeout: 3000 })).toBeInTheDocument();
  });
});

describe('D8 — ONE chat panel, shaped for the screen', () => {
  const screenIs = (desktop) => {
    window.matchMedia = (query) => ({
      matches: desktop, media: query, onchange: null,
      addListener: vi.fn(), removeListener: vi.fn(), addEventListener: vi.fn(), removeEventListener: vi.fn(), dispatchEvent: vi.fn(),
    });
  };

  it('on a phone: one panel, as a sheet from the bottom', async () => {
    screenIs(false);
    server.use(partnersOk(), historyOk());
    const { findByRole, findAllByTestId } = renderWithProviders(<DirectChatsBox />);

    fireEvent.click(await findByRole('button', { name: /Ann Painter/ }));
    const panels = await findAllByTestId('chat');
    expect(panels).toHaveLength(1);
    expect(panels[0]).toHaveAttribute('data-height', '88dvh');
    expect(chatMounted).toHaveBeenCalledTimes(1);
    expect(chatProps).toHaveBeenLastCalledWith(expect.objectContaining({ className: expect.stringContaining('rounded-t-3xl') }));
  });

  it('on a desktop: one panel, as a centred window', async () => {
    screenIs(true);
    server.use(partnersOk(), historyOk());
    const { findByRole, findAllByTestId } = renderWithProviders(<DirectChatsBox />);

    fireEvent.click(await findByRole('button', { name: /Ann Painter/ }));
    const panels = await findAllByTestId('chat');
    expect(panels).toHaveLength(1);
    expect(panels[0]).toHaveAttribute('data-height', 'min(80dvh, 720px)');
    expect(chatMounted).toHaveBeenCalledTimes(1);
    expect(chatProps).toHaveBeenLastCalledWith(expect.objectContaining({ className: 'w-full' }));
  });

  it('tells the panel whether older messages exist, and closing the chat works', async () => {
    server.use(
      partnersOk(),
      http.get(`${API}/chat/:c/:t/:s`, () => HttpResponse.json({ chat: { messages: [{ _id: 'm', sender: 'trade', text: 'hi' }], hasMore: true } })),
    );
    const { findByRole, findByTestId, queryByTestId, getByRole } = renderWithProviders(<DirectChatsBox />);

    fireEvent.click(await findByRole('button', { name: /Ann Painter/ }));
    await findByTestId('chat');
    expect(chatProps).toHaveBeenLastCalledWith(expect.objectContaining({ initialHasMore: true }));

    fireEvent.click(getByRole('button', { name: 'close chat' }));
    await waitFor(() => expect(queryByTestId('chat')).not.toBeInTheDocument());
  });
});
