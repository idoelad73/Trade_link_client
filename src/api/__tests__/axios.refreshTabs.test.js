import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { http, HttpResponse } from 'msw';
import { server } from '../../test/server.js';
import { API } from '../../test/mocks/handlers.js';
import api from '../axios.js';
import useAuthStore from '../../stores/authStore.js';

/**
 * QA finding B2 — the app open in two tabs with an expired access token. Both
 * tabs got a 401 at the same moment (their hourly search checks) and each sent
 * its own POST /auth/refresh with the same cookie. The server answered both,
 * but one of the two new cookies was already dead; if the browser kept that
 * one, the next refresh failed and the user was signed out.
 *
 * The refresh now runs under a lock shared by all tabs, and a tab that waited
 * uses the token the other tab just received instead of refreshing again.
 */

const PROTECTED = `${API}/trade/me`;
// A token shaped like the server's (JWT) that expires `seconds` from now
const jwt = (seconds, name = 't') => `h.${btoa(JSON.stringify({ id: name, exp: Math.floor(Date.now() / 1000) + seconds }))}.s`;
/** What ANOTHER tab stored after it renewed the session */
const otherTabStored = (token) =>
  localStorage.setItem('tl-auth', JSON.stringify({ state: { user: { id: 'u1' }, token, isAuthenticated: true }, version: 0 }));

let refreshes, seen;
function backend({ accept, refreshed = 'fresh-token' }) {
  refreshes = 0; seen = [];
  server.use(
    http.get(PROTECTED, ({ request }) => {
      const auth = request.headers.get('authorization');
      seen.push(auth);
      return accept.includes(auth?.replace('Bearer ', '')) ? HttpResponse.json({ ok: true }) : new HttpResponse(null, { status: 401 });
    }),
    http.post(`${API}/auth/refresh`, () => { refreshes += 1; return HttpResponse.json({ token: refreshed, user: { id: 'u1' } }); }),
  );
}

beforeEach(() => {
  useAuthStore.setState({ user: { id: 'u1' }, token: 'expired-token', isAuthenticated: true });
});
afterEach(() => { delete navigator.locks; });

describe('session renewal with several tabs', () => {
  it('another tab already renewed the session: its token is used — no second refresh', async () => {
    const theirs = jwt(7200, 'from-other-tab');
    backend({ accept: [theirs] });
    otherTabStored(theirs);

    const res = await api.get('/trade/me');

    expect(res.data).toEqual({ ok: true });
    expect(refreshes).toBe(0);                                   // the cookie is not rotated again
    expect(seen).toEqual(['Bearer expired-token', `Bearer ${theirs}`]);
    expect(useAuthStore.getState().token).toBe(theirs);
    expect(useAuthStore.getState().isAuthenticated).toBe(true);
  });

  it('the token another tab left is itself expired: a real refresh', async () => {
    backend({ accept: ['fresh-token'] });
    otherTabStored(jwt(-60));

    const res = await api.get('/trade/me');

    expect(res.data).toEqual({ ok: true });
    expect(refreshes).toBe(1);
    expect(useAuthStore.getState().token).toBe('fresh-token');
  });

  it.each([
    ['is about to expire (seconds left)', jwt(2)],
    ['is not a readable token',           'something-else'],
    ['is missing',                        null],
  ])('the stored token %s: a real refresh', async (_label, token) => {
    backend({ accept: ['fresh-token'] });
    otherTabStored(token);

    await api.get('/trade/me');

    expect(refreshes).toBe(1);
  });

  it('damaged storage does not break the renewal', async () => {
    backend({ accept: ['fresh-token'] });
    localStorage.setItem('tl-auth', '{not json');

    const res = await api.get('/trade/me');

    expect(res.data).toEqual({ ok: true });
    expect(refreshes).toBe(1);
  });

  it('the refresh runs under the lock that all tabs share', async () => {
    const request = vi.fn((_name, run) => Promise.resolve().then(run));
    navigator.locks = { request };
    backend({ accept: ['fresh-token'] });

    await api.get('/trade/me');

    expect(request).toHaveBeenCalledTimes(1);
    expect(request.mock.calls[0][0]).toBe('tl-auth-refresh');
    expect(refreshes).toBe(1);
  });

  it('while this tab waits for the lock the other tab renews: this tab does not refresh', async () => {
    const theirs = jwt(7200, 'from-other-tab');
    backend({ accept: [theirs] });
    // the lock is held by the other tab; it stores its new token, then lets go
    navigator.locks = { request: (_name, run) => Promise.resolve().then(() => { otherTabStored(theirs); return run(); }) };

    const res = await api.get('/trade/me');

    expect(res.data).toEqual({ ok: true });
    expect(refreshes).toBe(0);
    expect(useAuthStore.getState().token).toBe(theirs);
  });

  it('three requests of this tab still share one refresh', async () => {
    navigator.locks = { request: (_name, run) => Promise.resolve().then(run) };
    backend({ accept: ['fresh-token'] });

    const all = await Promise.all([api.get('/trade/me'), api.get('/trade/me'), api.get('/trade/me')]);

    expect(all.map((r) => r.data)).toEqual([{ ok: true }, { ok: true }, { ok: true }]);
    expect(refreshes).toBe(1);
  });
});
