import { describe, it, expect, afterEach, vi } from 'vitest';
import { http, HttpResponse } from 'msw';
import { server } from '../../test/server.js';
import { API } from '../../test/mocks/handlers.js';
import { signInAsTrade } from '../../test/utils.jsx';
import { findJobs, applyToJob, localToday } from '../trade.js';

/**
 * N22 — the calendar works on the user's own day; the server used New York's.
 * From 9 PM to midnight Pacific a job dated "today" was hidden from the job
 * search and refused on apply. Both calls now tell the server which day it is
 * for the user.
 */

afterEach(() => { vi.useRealTimers(); });

describe('N22 — the browser sends its own "today"', () => {
  it('localToday is the LOCAL calendar day, not the UTC one', () => {
    // 11:30 PM on Dec 2, local time
    expect(localToday(new Date(2026, 11, 2, 23, 30))).toBe('2026-12-02');
    // 00:30 AM on Jan 5, local time — single digits are padded
    expect(localToday(new Date(2027, 0, 5, 0, 30))).toBe('2027-01-05');
  });

  it('findJobs adds today to the search, next to the other filters', async () => {
    signInAsTrade();
    let url;
    server.use(http.get(`${API}/trade/find-jobs`, ({ request }) => {
      url = new URL(request.url);
      return HttpResponse.json({ results: [] });
    }));

    await findJobs(25, 'mi', 4, 'commercial');

    expect(url.searchParams.get('today')).toBe(localToday());
    expect(url.searchParams.get('today')).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(Object.fromEntries(url.searchParams)).toMatchObject({ distance: '25', unit: 'mi', minGrade: '4', siteType: 'commercial' });
  });

  it('applyToJob sends today with the application', async () => {
    signInAsTrade();
    let body;
    server.use(http.post(`${API}/trade/jobs/:siteId/apply`, async ({ request }) => {
      body = await request.json();
      return HttpResponse.json({ ok: true });
    }));

    await applyToJob('site1', 'en', '2026-12-02', 2);

    expect(body).toEqual({ lang: 'en', date: '2026-12-02', workers_no: 2, today: localToday() });
  });

  it('late in the evening it is still the evening\'s date that is sent', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 2, 23, 45));     // 11:45 PM local, Dec 2
    signInAsTrade();
    let today;
    server.use(http.get(`${API}/trade/find-jobs`, ({ request }) => {
      today = new URL(request.url).searchParams.get('today');
      return HttpResponse.json({ results: [] });
    }));
    await findJobs(25, 'mi');
    expect(today).toBe('2026-12-02');
  });
});
