import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, act } from '@testing-library/react';
import useAuthStore from '../../../stores/authStore.js';
import useLiveStore from '../../../stores/liveStore.js';

// Fake socket: records handlers so the test can play the server's events
const handlers = {};
const ioHandlers = {};
const fakeSocket = {
  on:  vi.fn((ev, fn) => { handlers[ev] = fn; }),
  off: vi.fn((ev) => { delete handlers[ev]; }),
  io:  { on: vi.fn((ev, fn) => { ioHandlers[ev] = fn; }), off: vi.fn((ev) => { delete ioHandlers[ev]; }) },
};
const getSocket = vi.fn(() => fakeSocket);
const disconnectSocket = vi.fn();
vi.mock('../../../api/socket.js', () => ({ getSocket: () => getSocket(), disconnectSocket: () => disconnectSocket() }));

const { default: LiveUpdates } = await import('../LiveUpdates.jsx');

beforeEach(() => {
  vi.clearAllMocks();
  for (const k of Object.keys(handlers)) delete handlers[k];
  useLiveStore.setState({ messagesVersion: 0 });
});

describe('LiveUpdates', () => {
  it('signed in: a "messages:changed" event from the server makes every view reload', () => {
    useAuthStore.setState({ token: 'tok', user: { _id: 'u1' }, isAuthenticated: true });
    render(<LiveUpdates />);

    expect(getSocket).toHaveBeenCalled();
    act(() => handlers['messages:changed']());
    act(() => handlers['messages:changed']());
    expect(useLiveStore.getState().messagesVersion).toBe(2);
  });

  it('reconnecting after a drop also triggers a reload (catch up on missed changes)', () => {
    useAuthStore.setState({ token: 'tok', user: { _id: 'u1' }, isAuthenticated: true });
    render(<LiveUpdates />);
    act(() => ioHandlers.reconnect());
    expect(useLiveStore.getState().messagesVersion).toBe(1);
  });

  it('signed out: no socket, and any open one is closed', () => {
    useAuthStore.setState({ token: null, user: null, isAuthenticated: false });
    render(<LiveUpdates />);
    expect(getSocket).not.toHaveBeenCalled();
    expect(disconnectSocket).toHaveBeenCalled();
  });
});
