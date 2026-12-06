import { describe, it, expect } from 'vitest';
import { fireEvent, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { server } from '../../../test/server.js';
import { API } from '../../../test/mocks/handlers.js';
import { renderWithProviders, signInAsTrade } from '../../../test/utils.jsx';
import TradeWalletPage from '../TradeWalletPage.jsx';
import { startsMatch } from '../../../utils/searchMatch.js';

const job = (over) => ({ _id: over.project ?? 'direct', hours: 2, workers: 1, amount: 38, owed: 0, status: 'in_wallet', contractor: 'Ido solutions', ...over });
const JOBS = [
  job({ _id: 'j1', project: 'Church of the Heavenly Rest', date: '2026-12-06', amount: 38 }),
  job({ _id: 'j2', project: null, date: '2026-12-04', amount: 190, status: 'on_hold', owed: 190 }),
  job({ _id: 'j3', project: 'American Museum', date: '2026-12-02', amount: 19, contractor: 'Acme Build' }),
];

async function open() {
  server.use(http.get(`${API}/trade/wallet`, () => HttpResponse.json({
    hasAccount: true, available: 0, pending: 0, onHold: 0, earned: 247, bank: null, jobs: JOBS, payouts: [],
  })));
  signInAsTrade();
  const r = renderWithProviders(<TradeWalletPage />);
  await r.findByRole('searchbox');
  // Desktop table rows (the mobile list holds the same jobs)
  const projects = () => within(r.container.querySelector('table')).queryAllByRole('row').slice(1).map((tr) => tr.cells[1].textContent);
  return { ...r, projects };
}

describe('startsMatch', () => {
  it('matches the start of any word, as you type', () => {
    expect(startsMatch('chu', 'Church of the Heavenly Rest')).toBe(true);
    expect(startsMatch('heav', 'Church of the Heavenly Rest')).toBe(true);
    expect(startsMatch('ido sol', 'x', 'Ido solutions')).toBe(true);
    expect(startsMatch('urch', 'Church')).toBe(false);
    expect(startsMatch('', 'anything')).toBe(true);
  });
});

describe('TradeWalletPage — jobs search', () => {
  it('filters by project or contractor as you type', async () => {
    const { getByRole, projects } = await open();
    expect(projects()).toHaveLength(3);
    fireEvent.change(getByRole('searchbox'), { target: { value: 'ch' } });
    expect(projects()).toEqual(['Church of the Heavenly Rest']);
    fireEvent.change(getByRole('searchbox'), { target: { value: 'acme' } });
    expect(projects()).toEqual(['American Museum']);
    fireEvent.change(getByRole('searchbox'), { target: { value: 'direct' } });
    expect(projects()).toEqual(['Direct booking']);
  });

  it('filters by date and by status, and says when nothing matches', async () => {
    const { getByLabelText, getByTestId, getByRole, projects } = await open();
    fireEvent.change(getByLabelText('Date'), { target: { value: '2026-12-02' } });
    expect(projects()).toEqual(['American Museum']);

    fireEvent.change(getByLabelText('Date'), { target: { value: '' } });
    fireEvent.change(getByLabelText('Status'), { target: { value: 'on_hold' } });
    expect(projects()).toEqual(['Direct booking']);

    fireEvent.change(getByRole('searchbox'), { target: { value: 'zzz' } });
    expect(getByTestId('jobs-no-match')).toBeInTheDocument();
    fireEvent.click(within(getByTestId('jobs-no-match')).getByRole('button', { name: 'Clear' }));
    expect(projects()).toHaveLength(3);
  });
});
