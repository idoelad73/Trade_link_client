import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { server } from '../../../test/server.js';
import { API } from '../../../test/mocks/handlers.js';
import { renderWithProviders, signInAsContractor } from '../../../test/utils.jsx';

// The chat itself uses a socket — stub it and just record how it was opened
const chatProps = vi.fn();
vi.mock('../../shared/ChatPanel.jsx', () => ({ default: (p) => { chatProps(p); return <div data-testid="chat">{p.siteName}</div>; } }));

const { default: DirectChatsBox } = await import('../DirectChatsBox.jsx');

const PARTNERS = [
  { tradeProId: 't1', fullName: 'Ann Painter', trade: 'Painter', photo: null, lastDate: '2099-12-04', lastMessage: { text: 'On my way', sender: 'trade', at: '2099-12-03T10:00:00Z' }, lastAt: '2099-12-03T10:00:00Z' },
  { tradeProId: 't2', fullName: 'Bob Plumber', trade: 'Plumber', photo: null, lastDate: '2099-12-05', lastMessage: null, lastAt: '2099-12-02T10:00:00Z' },
];

beforeEach(() => { chatProps.mockClear(); signInAsContractor({ _id: 'c1' }); });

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

  it('explains how chats appear when there are none yet', async () => {
    server.use(http.get(`${API}/chat/direct/partners`, () => HttpResponse.json({ partners: [] })));
    const { findByText } = renderWithProviders(<DirectChatsBox />);
    expect(await findByText(/No direct chats yet/)).toBeInTheDocument();
  });
});
