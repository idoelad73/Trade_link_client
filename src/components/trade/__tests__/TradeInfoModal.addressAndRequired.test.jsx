import { describe, it, expect, beforeEach } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { server } from '../../../test/server.js';
import { API } from '../../../test/mocks/handlers.js';
import { renderWithProviders, signInAsTrade, setLang } from '../../../test/utils.jsx';
import TradeInfoModal from '../TradeInfoModal.jsx';

/**
 * Trade Info:
 *   O10 — a phone or name made of spaces was saved as a blank;
 *   O12 — no city / state / ZIP fields: the ZIP asked for at sign-up could never
 *         be changed, and a pro with a ZIP only saw an empty Address line;
 *   O13 — work type was mandatory at sign-up but "optional" and clearable here;
 *   O14 — the reason a working-hours save was refused was not shown.
 */

const TRADE = {
  _id: 'trade1', fullName: 'Pat Tradesman', email: 'pat@test.local', phone: '5550200',
  address: '', city: 'Brooklyn', state: 'NY', zip: '11201',
  professionality: 'Painter', employmentType: 'self_employed', hourlyRate: 50, locationConsent: false,
  bookings: [], busyDays: [],
};

let saves;
function wire(trade = TRADE) {
  saves = [];
  server.use(
    http.get(`${API}/trade/me`, () => HttpResponse.json({ trade })),
    http.patch(`${API}/trade/me`, async ({ request }) => {
      const body = await request.json();
      saves.push(body);
      return HttpResponse.json({ trade: { ...trade, ...body, hourlyRate: Number(body.hourlyRate) } });
    }),
  );
}

async function openEdit(user) {
  renderWithProviders(<TradeInfoModal onClose={() => {}} />);
  await user.click(await screen.findByRole('button', { name: /update details/i }));
}
const field    = (name) => screen.getByLabelText(name, { selector: 'input' });
const workType = () => screen.getByLabelText('Work Type', { selector: 'select' });
const save     = (user) => user.click(screen.getByRole('button', { name: /save changes/i }));
const retype   = async (user, input, text) => { await user.clear(input); if (text) await user.type(input, text); };

beforeEach(() => { signInAsTrade(); setLang('en'); });

describe('O12 — city, state and ZIP in Trade Info', () => {
  it('view: a pro with no street still has an address line (city, state, ZIP)', async () => {
    wire();
    renderWithProviders(<TradeInfoModal onClose={() => {}} />);
    expect(await screen.findByText('Brooklyn, NY 11201')).toBeInTheDocument();
  });

  it('view: street, city, state and ZIP are shown together', async () => {
    wire({ ...TRADE, address: '12 Main St' });
    renderWithProviders(<TradeInfoModal onClose={() => {}} />);
    expect(await screen.findByText('12 Main St, Brooklyn, NY 11201')).toBeInTheDocument();
  });

  it('edit: the three fields are there, filled in, and a change is sent', async () => {
    wire();
    const user = userEvent.setup();
    await openEdit(user);

    expect(field('City')).toHaveValue('Brooklyn');
    expect(field('State')).toHaveValue('NY');
    expect(field('ZIP Code')).toHaveValue('11201');

    await retype(user, field('City'), ' Queens ');
    await retype(user, field('State'), 'ny');
    await retype(user, field('ZIP Code'), '11101');
    await retype(user, field('Street Address'), ' 5 Oak Ave ');
    await save(user);

    await waitFor(() => expect(saves).toHaveLength(1));
    expect(saves[0]).toMatchObject({ address: '5 Oak Ave', city: 'Queens', state: 'NY', zip: '11101' });
    // back in view mode with the new address
    expect(await screen.findByText('5 Oak Ave, Queens, NY 11101')).toBeInTheDocument();
  });

  it('the ZIP field takes digits only, five at most', async () => {
    wire();
    const user = userEvent.setup();
    await openEdit(user);
    await retype(user, field('ZIP Code'), '1a2b3-45678');
    expect(field('ZIP Code')).toHaveValue('12345');
  });

  it.each([['', 'empty'], ['1120', 'four digits']])('ZIP "%s" (%s) is refused; nothing is sent', async (zip) => {
    wire();
    const user = userEvent.setup();
    await openEdit(user);
    await retype(user, field('ZIP Code'), zip);
    await save(user);
    expect(await screen.findByText('Please enter a 5-digit ZIP code.')).toBeInTheDocument();
    expect(saves).toEqual([]);
  });

  it('a one-letter state is refused; an empty state is fine', async () => {
    wire();
    const user = userEvent.setup();
    await openEdit(user);
    await retype(user, field('State'), 'N');
    await save(user);
    expect(await screen.findByText(/State must be a 2-letter code/)).toBeInTheDocument();
    expect(saves).toEqual([]);

    await retype(user, field('State'), '');
    await save(user);
    await waitFor(() => expect(saves).toHaveLength(1));
    expect(saves[0].state).toBe('');
  });

  it('an old account without a ZIP is asked for one before anything is saved', async () => {
    wire({ ...TRADE, city: '', state: '', zip: undefined, address: '2 Main St' });
    const user = userEvent.setup();
    await openEdit(user);
    expect(field('ZIP Code')).toHaveValue('');
    await save(user);
    expect(await screen.findByText('Please enter a 5-digit ZIP code.')).toBeInTheDocument();
    expect(saves).toEqual([]);
  });
});

describe('O10 — spaces-only is not a value', () => {
  it.each([
    ['Phone', 'Please enter your phone number.'],
    ['Full Name', 'Please enter your full name.'],
  ])('%s made of spaces is refused; nothing is sent', async (label, message) => {
    wire();
    const user = userEvent.setup();
    await openEdit(user);
    await retype(user, field(label), '   ');
    await save(user);
    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(saves).toEqual([]);
  });

  it('name and phone are sent without the spaces around them', async () => {
    wire();
    const user = userEvent.setup();
    await openEdit(user);
    await retype(user, field('Phone'), '  5559999 ');
    await retype(user, field('Full Name'), ' Pat T. ');
    await save(user);
    await waitFor(() => expect(saves).toHaveLength(1));
    expect(saves[0]).toMatchObject({ phone: '5559999', fullName: 'Pat T.' });
  });
});

describe('O13 — work type is mandatory here too', () => {
  it('it is not marked optional and has no "Not specified" choice', async () => {
    wire();
    const user = userEvent.setup();
    await openEdit(user);

    const options = within(workType()).getAllByRole('option').map((o) => o.textContent);
    expect(options).toEqual(['Self-employed', 'Subcontractor']);
    expect(screen.queryByText('Not specified')).not.toBeInTheDocument();
    // the only "(optional)" marks are on street and city
    expect(screen.getAllByText('(optional)')).toHaveLength(2);
  });

  it('it can be changed', async () => {
    wire();
    const user = userEvent.setup();
    await openEdit(user);
    await user.selectOptions(workType(), 'subcontractor');
    await save(user);
    await waitFor(() => expect(saves).toHaveLength(1));
    expect(saves[0].employmentType).toBe('subcontractor');
  });

  it('an old account that never chose one must choose before saving', async () => {
    wire({ ...TRADE, employmentType: null });
    const user = userEvent.setup();
    await openEdit(user);

    expect(workType()).toHaveValue('');
    await save(user);
    expect(await screen.findByText('Please choose your work type.')).toBeInTheDocument();
    expect(saves).toEqual([]);

    await user.selectOptions(workType(), 'self_employed');
    await save(user);
    await waitFor(() => expect(saves).toHaveLength(1));
    expect(saves[0].employmentType).toBe('self_employed');
  });
});

describe('O14 — working hours', () => {
  it('the server\'s reason for refusing a save is shown', async () => {
    wire();
    server.use(http.patch(`${API}/trade/working-hours`, () =>
      HttpResponse.json({ code: 'working_hours_invalid', message: 'The start time for monday must look like 08:00.' }, { status: 400 })));
    const user = userEvent.setup();
    renderWithProviders(<TradeInfoModal onClose={() => {}} />);
    await screen.findByRole('button', { name: /update details/i });

    await user.click(screen.getByRole('button', { name: /working hours/i }));
    await user.click(screen.getByRole('button', { name: /save working hours/i }));

    expect(await screen.findByText('The start time for monday must look like 08:00.')).toBeInTheDocument();
  });
});
