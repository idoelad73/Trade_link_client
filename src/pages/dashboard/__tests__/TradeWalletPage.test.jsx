import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { waitFor, fireEvent, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { server } from '../../../test/server.js';
import { API } from '../../../test/mocks/handlers.js';
import { renderWithProviders, signInAsTrade } from '../../../test/utils.jsx';
import TradeWalletPage from '../TradeWalletPage.jsx';

const WALLET = {
  hasAccount: true,
  available:  360,
  pending:    50,
  onHold:     0,
  earned:     720,
  bank:       null,
  payouts:    [],
  jobs: [
    { _id: 'o1', date: '2026-11-21', project: 'Downtown Tower', contractor: 'Acme Builders', hours: 8, workers: 1, rate: 50, total: 400, fee: 40, amount: 360, status: 'in_wallet' },
    { _id: 'o2', date: '2026-11-20', project: 'Riverside Lofts', contractor: 'Acme Builders', hours: 8, workers: 1, rate: 50, total: 400, fee: 40, amount: 360, status: 'on_hold' },
  ],
};

const walletWith = (payload) => server.use(http.get(`${API}/trade/wallet`, () => HttpResponse.json(payload)));

let createToken;
beforeEach(() => {
  signInAsTrade();
  createToken = vi.fn(async () => ({ token: { id: 'btok_test_123' } }));
  window.Stripe = vi.fn(() => ({ createToken }));
});
afterEach(() => { delete window.Stripe; });

describe('TradeWalletPage', () => {
  it('shows the available balance, totals and every job with the amount after commission', async () => {
    walletWith(WALLET);
    const { findByTestId, getByText, getAllByText } = renderWithProviders(<TradeWalletPage />);

    expect((await findByTestId('wallet-available')).textContent).toBe('$360.00');
    expect(getAllByText('Downtown Tower').length).toBeGreaterThan(0);
    expect(getAllByText('Riverside Lofts').length).toBeGreaterThan(0);
    expect(getAllByText('$720.00').length).toBeGreaterThan(0);          // total earned
    expect(getAllByText('In wallet').length).toBeGreaterThan(0);
    expect(getAllByText('Being collected').length).toBeGreaterThan(0);
    expect(getByText(/add your bank account when you pay out/i)).toBeInTheDocument();
  });

  it('shows how much of a partly paid job is still to come', async () => {
    walletWith({
      ...WALLET, onHold: 260,
      jobs: [
        { ...WALLET.jobs[0], owed: 0 },                                   // fully in the wallet
        { ...WALLET.jobs[1], owed: 260 },                                 // $100 of $360 delivered
      ],
    });
    const { findByTestId, getAllByText } = renderWithProviders(<TradeWalletPage />);

    await findByTestId('wallet-available');
    expect(getAllByText('$260.00 still to come').length).toBeGreaterThan(0);
    // Only the partly paid job gets the line (desktop table + mobile card = 2)
    expect(getAllByText(/still to come/i)).toHaveLength(2);
  });

  it('disables Payout when there is nothing to pay out', async () => {
    walletWith({ ...WALLET, available: 0, onHold: 0, pending: 0, jobs: [] });
    const { findByRole } = renderWithProviders(<TradeWalletPage />);
    expect(await findByRole('button', { name: /payout/i })).toBeDisabled();
  });

  it('payout asks only for routing + account (plus the account password), tokenizes them, and sends only the token', async () => {
    walletWith(WALLET);
    let sentBody;
    server.use(http.post(`${API}/trade/wallet/payout`, async ({ request }) => {
      sentBody = await request.json();
      return HttpResponse.json({ payout: { id: 'po_1', amount: 360, status: 'pending', arrivalDate: '2026-12-01' }, bank: { last4: '6789', bankName: 'STRIPE TEST BANK' } });
    }));

    const { findByRole, getByRole } = renderWithProviders(<TradeWalletPage />);
    fireEvent.click(await findByRole('button', { name: /payout/i }));

    const dialog = within(getByRole('dialog'));
    const inputs = dialog.getAllByRole('textbox');
    expect(inputs).toHaveLength(2);                                     // routing + account, nothing else
    expect(dialog.queryByText(/ssn|social security/i)).toBeNull();

    fireEvent.change(inputs[0], { target: { value: '110000000' } });
    fireEvent.change(inputs[1], { target: { value: '000123456789' } });
    fireEvent.change(dialog.getByLabelText(/tradelink password/i), { target: { value: 'Passw0rd!' } });
    fireEvent.click(dialog.getByRole('button', { name: /pay out \$360\.00/i }));

    await waitFor(() => expect(dialog.getByText(/on its way/i)).toBeInTheDocument());
    expect(createToken).toHaveBeenCalledWith('bank_account', expect.objectContaining({
      routing_number: '110000000', account_number: '000123456789', country: 'US', currency: 'usd',
    }));
    // raw bank numbers never sent to TradeLink; the password confirms the bank change
    expect(sentBody).toEqual({ bankToken: 'btok_test_123', password: 'Passw0rd!', requestId: expect.any(String) });
    expect(dialog.getByText(/••6789/)).toBeInTheDocument();
  });

  it('will not add a bank account without the account password', async () => {
    walletWith(WALLET);
    let called = false;
    server.use(http.post(`${API}/trade/wallet/payout`, () => { called = true; return HttpResponse.json({}); }));

    const { findByRole, getByRole } = renderWithProviders(<TradeWalletPage />);
    fireEvent.click(await findByRole('button', { name: /payout/i }));
    const dialog = within(getByRole('dialog'));
    const [routing, account] = dialog.getAllByRole('textbox');
    fireEvent.change(routing, { target: { value: '110000000' } });
    fireEvent.change(account, { target: { value: '000123456789' } });
    fireEvent.click(dialog.getByRole('button', { name: /pay out/i }));

    expect(await dialog.findByText(/enter your tradelink password/i)).toBeInTheDocument();
    expect(createToken).not.toHaveBeenCalled();
    expect(called).toBe(false);
  });

  it('asks for the password when changing a saved bank, and shows a wrong-password refusal', async () => {
    walletWith({ ...WALLET, bank: { last4: '6789', bankName: 'STRIPE TEST BANK' } });
    let sentBody;
    server.use(http.post(`${API}/trade/wallet/payout`, async ({ request }) => {
      sentBody = await request.json();
      return HttpResponse.json({ code: 'password_incorrect', message: 'That password is not correct. Your bank account was not changed.' }, { status: 403 });
    }));

    const { findByRole, getByRole } = renderWithProviders(<TradeWalletPage />);
    fireEvent.click(await findByRole('button', { name: /payout/i }));
    const dialog = within(getByRole('dialog'));
    expect(dialog.queryByLabelText(/tradelink password/i)).toBeNull();   // saved bank → no password asked

    fireEvent.click(dialog.getByRole('button', { name: /use a different bank account/i }));
    const [routing, account] = dialog.getAllByRole('textbox');
    fireEvent.change(routing, { target: { value: '110000000' } });
    fireEvent.change(account, { target: { value: '000123456789' } });
    fireEvent.change(dialog.getByLabelText(/tradelink password/i), { target: { value: 'wrong-one' } });
    fireEvent.click(dialog.getByRole('button', { name: /pay out/i }));

    expect(await dialog.findByText(/password is not correct/i)).toBeInTheDocument();
    expect(sentBody).toEqual({ bankToken: 'btok_test_123', password: 'wrong-one', requestId: expect.any(String) });
    expect(dialog.queryByText(/on its way/i)).toBeNull();
  });

  it('while money is only clearing, Payout opens and saves the bank, then explains the wait', async () => {
    walletWith({ ...WALLET, available: 0, onHold: 0, pending: 19, jobs: [{ ...WALLET.jobs[0], project: null }] });
    server.use(http.post(`${API}/trade/wallet/payout`, () => HttpResponse.json({
      payout: null, bankSaved: true, clearing: 19, bank: { last4: '6789' },
      message: 'Your $19.00 is still clearing at Stripe.',
    })));

    const { findByRole, getByRole, getAllByText } = renderWithProviders(<TradeWalletPage />);
    const payoutBtn = await findByRole('button', { name: /payout/i });
    expect(payoutBtn).toBeEnabled();
    expect(getAllByText('Direct booking').length).toBeGreaterThan(0);   // job without a project
    fireEvent.click(payoutBtn);

    const dialog = within(getByRole('dialog'));
    expect(dialog.getByText(/still clearing at stripe/i)).toBeInTheDocument();
    const [routing, account] = dialog.getAllByRole('textbox');
    fireEvent.change(routing, { target: { value: '110000000' } });
    fireEvent.change(account, { target: { value: '000123456789' } });
    fireEvent.change(dialog.getByLabelText(/tradelink password/i), { target: { value: 'Passw0rd!' } });
    fireEvent.click(dialog.getByRole('button', { name: /save bank account/i }));

    expect(await dialog.findByText(/bank account saved/i)).toBeInTheDocument();
    expect(dialog.getByText(/••6789 is saved/)).toBeInTheDocument();
  });

  it('validates the routing number before contacting Stripe', async () => {
    walletWith(WALLET);
    const { findByRole, getByRole } = renderWithProviders(<TradeWalletPage />);
    fireEvent.click(await findByRole('button', { name: /payout/i }));
    const dialog = within(getByRole('dialog'));
    const [routing, account] = dialog.getAllByRole('textbox');
    fireEvent.change(routing, { target: { value: '1234' } });
    fireEvent.change(account, { target: { value: '000123456789' } });
    fireEvent.click(dialog.getByRole('button', { name: /pay out/i }));

    expect(await dialog.findByText(/routing number must be 9 digits/i)).toBeInTheDocument();
    expect(createToken).not.toHaveBeenCalled();
  });

  it('uses the saved bank without asking again', async () => {
    walletWith({ ...WALLET, bank: { last4: '6789', bankName: 'STRIPE TEST BANK' } });
    let sentBody;
    server.use(http.post(`${API}/trade/wallet/payout`, async ({ request }) => {
      sentBody = await request.json();
      return HttpResponse.json({ payout: { id: 'po_2', amount: 360, status: 'pending' }, bank: { last4: '6789' } });
    }));
    const { findByRole, getByRole } = renderWithProviders(<TradeWalletPage />);
    fireEvent.click(await findByRole('button', { name: /payout/i }));
    const dialog = within(getByRole('dialog'));
    expect(dialog.queryAllByRole('textbox')).toHaveLength(0);
    fireEvent.click(dialog.getByRole('button', { name: /pay out/i }));

    // Nothing but the request id (which makes a repeated request harmless)
    await waitFor(() => expect(sentBody).toEqual({ requestId: expect.any(String) }));
    expect(sentBody.requestId).toMatch(/^[A-Za-z0-9_-]{8,64}$/);
    expect(createToken).not.toHaveBeenCalled();
  });

  // W9 — a double-click must not send two payout requests
  it('a double-click on Pay out sends one request', async () => {
    walletWith({ ...WALLET, bank: { last4: '6789', bankName: 'STRIPE TEST BANK' } });
    const bodies = [];
    server.use(http.post(`${API}/trade/wallet/payout`, async ({ request }) => {
      bodies.push(await request.json());
      await new Promise((r) => setTimeout(r, 50));
      return HttpResponse.json({ payout: { id: 'po_2', amount: 360, status: 'pending' }, bank: { last4: '6789' } });
    }));
    const { findByRole, getByRole } = renderWithProviders(<TradeWalletPage />);
    fireEvent.click(await findByRole('button', { name: /payout/i }));
    const dialog = within(getByRole('dialog'));
    const form = getByRole('dialog').querySelector('form');

    // Two submits in the same tick — before React has re-rendered the disabled button
    fireEvent.submit(form);
    fireEvent.submit(form);

    await waitFor(() => expect(dialog.getByText(/on its way/i)).toBeInTheDocument());
    expect(bodies).toHaveLength(1);
  });

  it('each new attempt gets its own request id', async () => {
    walletWith({ ...WALLET, bank: { last4: '6789' } });
    const ids = [];
    server.use(http.post(`${API}/trade/wallet/payout`, async ({ request }) => {
      ids.push((await request.json()).requestId);
      return HttpResponse.json({ code: 'payout_failed', message: 'The payout could not be sent.' }, { status: 409 });
    }));
    const { findByRole, getByRole } = renderWithProviders(<TradeWalletPage />);
    fireEvent.click(await findByRole('button', { name: /payout/i }));
    const dialog = within(getByRole('dialog'));

    fireEvent.click(dialog.getByRole('button', { name: /pay out/i }));
    await dialog.findByText(/could not be sent/i);
    fireEvent.click(dialog.getByRole('button', { name: /pay out/i }));
    await waitFor(() => expect(ids).toHaveLength(2));

    expect(ids[0]).not.toBe(ids[1]);
  });

  // W10 — an outage at the payment provider must not look like an empty wallet
  it('says so when the payment provider cannot be reached — no $0.00, no payout', async () => {
    walletWith({ ...WALLET, stripeUnavailable: true, available: null, pending: null, bank: null });
    const { findByRole, getByTestId, getByRole, queryByText, getAllByText } = renderWithProviders(<TradeWalletPage />);

    const alert = within(await findByRole('alert'));
    expect(alert.getByText(/can't reach our payment provider/i)).toBeInTheDocument();
    expect(alert.getByText(/your money is safe/i)).toBeInTheDocument();
    expect(getByTestId('wallet-available').textContent).toBe('—');
    expect(queryByText(/add your bank account when you pay out/i)).toBeNull();   // bank is unknown, not missing
    expect(getByRole('button', { name: /payout/i })).toBeDisabled();
    // What TradeLink knows by itself is still there
    expect(getAllByText('Downtown Tower').length).toBeGreaterThan(0);
    expect(getAllByText('$720.00').length).toBeGreaterThan(0);
  });

  it('"Try again" reloads the wallet once the provider is back', async () => {
    let calls = 0;
    server.use(http.get(`${API}/trade/wallet`, () => {
      calls += 1;
      return HttpResponse.json(calls === 1
        ? { ...WALLET, stripeUnavailable: true, available: null, pending: null, bank: null }
        : { ...WALLET, stripeUnavailable: false });
    }));
    const { findByRole, findByTestId, queryByRole } = renderWithProviders(<TradeWalletPage />);

    fireEvent.click(within(await findByRole('alert')).getByRole('button', { name: /try again/i }));

    await waitFor(async () => expect((await findByTestId('wallet-available')).textContent).toBe('$360.00'));
    expect(queryByRole('alert')).toBeNull();
  });

  it('asks a pro without a wallet account to accept Stripe\'s agreement', async () => {
    walletWith({ ...WALLET, hasAccount: false });
    const { findByRole, getByRole } = renderWithProviders(<TradeWalletPage />);
    fireEvent.click(await findByRole('button', { name: /payout/i }));
    const dialog = within(getByRole('dialog'));
    const [routing, account] = dialog.getAllByRole('textbox');
    fireEvent.change(routing, { target: { value: '110000000' } });
    fireEvent.change(account, { target: { value: '000123456789' } });
    fireEvent.click(dialog.getByRole('button', { name: /pay out/i }));
    expect(await dialog.findByText(/please accept the stripe connected account agreement/i)).toBeInTheDocument();
  });

  it('shows the server\'s reason when a payout is refused', async () => {
    walletWith({ ...WALLET, bank: { last4: '6789' } });
    server.use(http.post(`${API}/trade/wallet/payout`, () =>
      HttpResponse.json({ code: 'no_funds', message: 'Your $50.00 is still clearing.' }, { status: 400 })));
    const { findByRole, getByRole } = renderWithProviders(<TradeWalletPage />);
    fireEvent.click(await findByRole('button', { name: /payout/i }));
    const dialog = within(getByRole('dialog'));
    fireEvent.click(dialog.getByRole('button', { name: /pay out/i }));
    expect(await dialog.findByText(/still clearing/i)).toBeInTheDocument();
  });
});

describe('TradeWalletPage — payout sent back by the bank', () => {
  it('explains why, and offers to change the bank account', async () => {
    walletWith({
      ...WALLET,
      bank: { last4: '1116', bankName: 'STRIPE TEST BANK', status: 'errored' },
      payouts: [{ id: 'po_bad', amount: 9249, status: 'failed', created: '2026-12-04T10:16:00Z', arrivalDate: '2026-12-04', failureCode: 'no_account', failureMessage: 'x' }],
    });
    const { findByRole, getAllByText, queryByText } = renderWithProviders(<TradeWalletPage />);

    const alert = await findByRole('alert');
    expect(alert.textContent).toMatch(/sent back by the bank/i);
    expect(alert.textContent).toMatch(/could not find this account/i);
    expect(getAllByText(/money went back to your wallet/i).length).toBeGreaterThan(0);
    expect(queryByText(/Arrives/)).toBeNull();                         // a failed payout never arrives

    fireEvent.click(await findByRole('button', { name: /change bank account/i }));
    expect(await findByRole('dialog')).toBeInTheDocument();            // the payout window opens
  });
});
