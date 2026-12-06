import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import useAuthStore from '../../../stores/authStore.js';
import { signInAsContractor, signInAsTrade, setLang } from '../../../test/utils.jsx';

/**
 * D9 — the Direct chats page had no check of who is looking: a trade pro (or
 * nobody at all) at the contractor's address saw the contractor's page, empty.
 * D1 — a trade pro now has their own Direct chats page.
 */

vi.mock('../../../components/contractor/DirectChatsBox.jsx', () => ({
  default: ({ userType }) => <div data-testid="box">{`box for ${userType}`}</div>,
}));

const { default: DirectChatsPage } = await import('../DirectChatsPage.jsx');

const at = (path) => render(
  <MemoryRouter initialEntries={[path]}>
    <Routes>
      <Route path="/" element={<p>start page</p>} />
      <Route path="/dashboard/contractor" element={<p>contractor dashboard</p>} />
      <Route path="/dashboard/trade" element={<p>trade dashboard</p>} />
      <Route path="/dashboard/contractor/direct-chats" element={<DirectChatsPage />} />
      <Route path="/dashboard/trade/direct-chats" element={<DirectChatsPage userType="trade" />} />
    </Routes>
  </MemoryRouter>,
);

describe('DirectChatsPage — who may see it', () => {
  it('a contractor sees their direct chats', () => {
    signInAsContractor();
    at('/dashboard/contractor/direct-chats');
    expect(screen.getByTestId('box')).toHaveTextContent('box for contractor');
  });

  it('a trade pro has their own page', () => {
    signInAsTrade();
    at('/dashboard/trade/direct-chats');
    expect(screen.getByTestId('box')).toHaveTextContent('box for trade');
  });

  it('a trade pro at the contractor\'s address is sent to the trade dashboard', () => {
    signInAsTrade();
    at('/dashboard/contractor/direct-chats');
    expect(screen.getByText('trade dashboard')).toBeInTheDocument();
    expect(screen.queryByTestId('box')).not.toBeInTheDocument();
  });

  it('a contractor at the trade pro\'s address is sent to the contractor dashboard', () => {
    signInAsContractor();
    at('/dashboard/trade/direct-chats');
    expect(screen.getByText('contractor dashboard')).toBeInTheDocument();
    expect(screen.queryByTestId('box')).not.toBeInTheDocument();
  });

  it('nobody signed in → the start page, on both addresses', () => {
    for (const path of ['/dashboard/contractor/direct-chats', '/dashboard/trade/direct-chats']) {
      const { unmount } = at(path);
      expect(screen.getByText('start page')).toBeInTheDocument();
      expect(screen.queryByTestId('box')).not.toBeInTheDocument();
      unmount();
    }
  });

  it('a login that was cleared (token gone, user gone) is "nobody signed in"', () => {
    signInAsContractor();
    useAuthStore.getState().clearAuth();
    at('/dashboard/contractor/direct-chats');
    expect(screen.getByText('start page')).toBeInTheDocument();
  });

  it('Back goes to the dashboard of the person looking', () => {
    signInAsTrade();
    at('/dashboard/trade/direct-chats');
    fireEvent.click(screen.getByRole('button', { name: /Back to Dashboard/ }));
    expect(screen.getByText('trade dashboard')).toBeInTheDocument();
  });

  it('Back for a contractor (Spanish) goes to the contractor dashboard', () => {
    signInAsContractor();
    setLang('es');
    at('/dashboard/contractor/direct-chats');
    fireEvent.click(screen.getByRole('button', { name: /Volver al Panel/ }));
    expect(screen.getByText('contractor dashboard')).toBeInTheDocument();
  });
});
