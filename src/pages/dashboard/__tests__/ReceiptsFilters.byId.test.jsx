import { describe, it, expect } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { server } from '../../../test/server.js';
import { API } from '../../../test/mocks/handlers.js';
import { renderWithProviders, signInAsContractor, signInAsTrade } from '../../../test/utils.jsx';
import MyReceiptsPage from '../MyReceiptsPage.jsx';
import TradeReceiptsPage from '../TradeReceiptsPage.jsx';

/**
 * N28 — the receipts pickers sent the NAME of the chosen trade pro / company /
 * project. A receipt keeps the name it was issued with, so after a rename the
 * filter found nothing; and the server read the name as a search pattern
 * ("A+ Electric", "Tower (Phase 2)"). The pickers now send ids.
 */

function capture(side, filters) {
  const searches = [];
  server.use(
    http.get(`${API}/${side}/receipts/filters`, () => HttpResponse.json(filters)),
    http.get(`${API}/${side}/receipts`, ({ request }) => {
      searches.push(Object.fromEntries(new URL(request.url).searchParams));
      return HttpResponse.json({ receipts: [] });
    }),
  );
  return searches;
}
const last = (list) => list[list.length - 1];

describe('N28 — contractor receipts: the pickers filter by id', () => {
  const FILTERS = {
    trades: [{ id: 'aaaaaaaaaaaaaaaaaaaaaaa1', name: 'A+ Electric', professionality: 'Electrician' }],
    sites:  [{ id: 'bbbbbbbbbbbbbbbbbbbbbbb1', name: 'Tower (Phase 2)', address: '3 Main St' }],
  };

  it('choosing a trade pro and a project sends their ids, not their names', async () => {
    signInAsContractor();
    const searches = capture('contractor', FILTERS);
    const user = userEvent.setup();
    renderWithProviders(<MyReceiptsPage />);

    const option = await screen.findByRole('option', { name: 'A+ Electric · Electrician' });
    const [tradeSelect, siteSelect] = screen.getAllByRole('combobox');
    await user.selectOptions(tradeSelect, option);
    await user.selectOptions(siteSelect, screen.getByRole('option', { name: 'Tower (Phase 2)' }));

    await waitFor(() => expect(last(searches)).toEqual({
      tradeId: 'aaaaaaaaaaaaaaaaaaaaaaa1', siteId: 'bbbbbbbbbbbbbbbbbbbbbbb1',
    }), { timeout: 3000 });
    expect(searches.some((s) => 'tradeName' in s || 'siteName' in s)).toBe(false);
  });
});

describe('N28 — trade pro receipts: the pickers filter by id', () => {
  const FILTERS = {
    contractors: [{ id: 'ccccccccccccccccccccccc1', name: 'A+ Builders (NYC)' }],
    sites:       [{ id: 'bbbbbbbbbbbbbbbbbbbbbbb1', name: 'Tower (Phase 2)', address: '3 Main St' }],
  };

  it('choosing a company and a project sends their ids, not their names', async () => {
    signInAsTrade();
    const searches = capture('trade', FILTERS);
    const user = userEvent.setup();
    renderWithProviders(<TradeReceiptsPage />);

    const option = await screen.findByRole('option', { name: 'A+ Builders (NYC)' });
    const [companySelect, siteSelect] = screen.getAllByRole('combobox');
    await user.selectOptions(companySelect, option);
    await user.selectOptions(siteSelect, screen.getByRole('option', { name: 'Tower (Phase 2)' }));

    await waitFor(() => expect(last(searches)).toEqual({
      contractorId: 'ccccccccccccccccccccccc1', siteId: 'bbbbbbbbbbbbbbbbbbbbbbb1',
    }), { timeout: 3000 });
    expect(searches.some((s) => 'contractorName' in s || 'siteName' in s)).toBe(false);
  });
});
