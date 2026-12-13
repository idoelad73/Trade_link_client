import { describe, it, expect } from 'vitest';
import { http, HttpResponse } from 'msw';
import { server } from '../../test/server.js';
import { API } from '../../test/mocks/handlers.js';
import { wakeServer } from '../public.js';
import mainSource from '../../main.jsx?raw';

/**
 * Review item 12 — "Slow first load: several seconds of spinner after login".
 *
 * On hosting that sleeps when idle, the first request waits for the server to
 * start. The app now asks the server for /health the moment it opens, so that
 * wait runs while the user reads the page and types — not after "Sign In".
 * (Always-on hosting is the real cure; that is a hosting setting, not code.)
 */

describe('wakeServer', () => {
  it('asks the server for /health', async () => {
    let asked = 0;
    server.use(http.get(`${API}/health`, () => { asked += 1; return HttpResponse.json({ status: 'ok' }); }));
    expect(await wakeServer()).toBe(true);
    expect(asked).toBe(1);
  });

  it.each([
    ['the server answers with an error', () => new HttpResponse(null, { status: 503 })],
    ['the server cannot be reached',     () => HttpResponse.error()],
  ])('never throws when %s', async (_label, answer) => {
    server.use(http.get(`${API}/health`, answer));
    await expect(wakeServer()).resolves.toBe(false);
  });

  it('is called when the app starts, before anything is drawn', () => {
    const call = mainSource.indexOf('\nwakeServer()');
    expect(call).toBeGreaterThan(-1);
    expect(call).toBeLessThan(mainSource.indexOf('createRoot('));
  });
});
