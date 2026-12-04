import { describe, it, expect, beforeEach } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { server } from '../../../test/server.js';
import { API } from '../../../test/mocks/handlers.js';
import { renderWithProviders, signInAsContractor, setLang } from '../../../test/utils.jsx';
import ContractorInfoModal from '../ContractorInfoModal.jsx';

/**
 * Contractor profile ("Account Details"):
 *   O10 — company name, phone and office address made of spaces were saved as blanks;
 *   O13 — expertise is mandatory at sign-up but could be emptied here.
 */

const CONTRACTOR = {
  _id: 'contractor1', companyName: 'Acme Builders', email: 'acme@test.local', phone: '5550100',
  address: '1 Main St, New York, NY', expertise: ['Residential Construction'], sites: [],
};

let saves;
function wire(answer) {
  saves = [];
  server.use(
    http.get(`${API}/contractor/me`, () => HttpResponse.json({ contractor: CONTRACTOR })),
    http.patch(`${API}/contractor/me`, async ({ request }) => {
      const body = await request.json();
      saves.push(body);
      if (answer) return answer;
      return HttpResponse.json({ contractor: { ...CONTRACTOR, ...body, expertise: JSON.parse(body.expertise) } });
    }),
  );
}

async function openEdit(user) {
  renderWithProviders(<ContractorInfoModal onClose={() => {}} />);
  await user.click(await screen.findByRole('button', { name: /update details/i }));
}
const field  = (name) => screen.getByLabelText(name, { selector: 'input' });
const save   = (user) => user.click(screen.getByRole('button', { name: /save changes/i }));
const retype = async (user, input, text) => { await user.clear(input); await user.type(input, text); };

beforeEach(() => { signInAsContractor(); setLang('en'); });

describe('O10 — spaces-only is not a value', () => {
  it.each([
    ['Company Name',   'Please enter your company name.'],
    ['Phone',          'Please enter your phone number.'],
    ['Office Address', 'Please enter your office address.'],
  ])('%s made of spaces is refused; nothing is sent', async (label, message) => {
    wire();
    const user = userEvent.setup();
    await openEdit(user);
    await retype(user, field(label), '   ');
    await save(user);
    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(saves).toEqual([]);
  });

  it('text is sent without the spaces around it', async () => {
    wire();
    const user = userEvent.setup();
    await openEdit(user);
    await retype(user, field('Phone'), '  5558888 ');
    await retype(user, field('Office Address'), ' 9 Oak Ave ');
    await save(user);
    await waitFor(() => expect(saves).toHaveLength(1));
    expect(saves[0]).toMatchObject({ companyName: 'Acme Builders', phone: '5558888', address: '9 Oak Ave' });
    expect(JSON.parse(saves[0].expertise)).toEqual(['Residential Construction']);
  });
});

describe('O13 — expertise is mandatory here too', () => {
  it('un-selecting the last one is refused at Save; nothing is sent', async () => {
    wire();
    const user = userEvent.setup();
    await openEdit(user);
    await user.click(screen.getByRole('button', { name: /Residential Construction/ }));   // un-select the only one
    await save(user);
    expect(await screen.findByText('Please select at least one area of expertise.')).toBeInTheDocument();
    expect(saves).toEqual([]);
  });

  it('with one selected again, it saves', async () => {
    wire();
    const user = userEvent.setup();
    await openEdit(user);
    await user.click(screen.getByRole('button', { name: /Residential Construction/ }));
    await user.click(screen.getByRole('button', { name: /Residential Construction/ }));
    await save(user);
    await waitFor(() => expect(saves).toHaveLength(1));
    expect(JSON.parse(saves[0].expertise)).toEqual(['Residential Construction']);
  });

  it('a refusal from the server is shown in its own words', async () => {
    wire(HttpResponse.json({ code: 'field_required', message: 'Phone is required.' }, { status: 400 }));
    const user = userEvent.setup();
    await openEdit(user);
    await save(user);
    expect(await screen.findByText('Phone is required.')).toBeInTheDocument();
  });
});
