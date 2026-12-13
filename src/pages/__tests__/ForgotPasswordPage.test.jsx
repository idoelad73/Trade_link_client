import { describe, it, expect } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { server } from '../../test/server.js';
import { API } from '../../test/mocks/handlers.js';
import { renderWithProviders } from '../../test/utils.jsx';
import ForgotPasswordPage from '../ForgotPasswordPage.jsx';

/**
 * N24 — "Check your email" was shown whatever the server answered: also when
 * the request was refused (too many tries) or the email could not be sent, so
 * the user waited for a link that was never on its way.
 */

const answer = (status, body) => server.use(http.post(`${API}/auth/forgot-password`, () => HttpResponse.json(body, { status })));
async function submit(email = 'pat@test.local') {
  const user = userEvent.setup();
  renderWithProviders(<ForgotPasswordPage />);
  await user.type(screen.getByPlaceholderText('you@example.com'), email);
  await user.click(screen.getByRole('button', { name: /send reset link/i }));
}

describe('N24 — Forgot Password says what really happened', () => {
  it('request accepted → "Check your email"', async () => {
    answer(200, { message: "If an account with that email exists, we've sent a password reset link." });
    await submit();
    expect(await screen.findByText(/check your email/i)).toBeInTheDocument();
  });

  it('too many requests (429) → the reason is shown, NOT "Check your email"', async () => {
    answer(429, { success: false, message: 'Too many password-reset requests — please try again later.' });
    await submit();
    expect(await screen.findByText(/too many password-reset requests/i)).toBeInTheDocument();
    expect(screen.queryByText(/check your email/i)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /send reset link/i })).toBeEnabled();   // can try again later
  });

  it('the email could not be sent (500) → "nothing was sent", NOT "Check your email"', async () => {
    answer(500, { message: 'Internal Server Error: smtp credentials rejected' });
    await submit();
    expect(await screen.findByText(/could not send the reset link right now/i)).toBeInTheDocument();
    expect(screen.queryByText(/check your email/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/smtp/i)).not.toBeInTheDocument();      // server detail is not shown
  });

  it('no connection → the same honest message', async () => {
    server.use(http.post(`${API}/auth/forgot-password`, () => HttpResponse.error()));
    await submit();
    expect(await screen.findByText(/could not send the reset link right now/i)).toBeInTheDocument();
    expect(screen.queryByText(/check your email/i)).not.toBeInTheDocument();
  });

  it('a second, successful try clears the error', async () => {
    answer(429, { message: 'Too many password-reset requests — please try again later.' });
    const user = userEvent.setup();
    renderWithProviders(<ForgotPasswordPage />);
    await user.type(screen.getByPlaceholderText('you@example.com'), 'pat@test.local');
    await user.click(screen.getByRole('button', { name: /send reset link/i }));
    await screen.findByText(/too many password-reset requests/i);

    answer(200, { message: 'ok' });
    await user.click(screen.getByRole('button', { name: /send reset link/i }));
    expect(await screen.findByText(/check your email/i)).toBeInTheDocument();
    expect(screen.queryByText(/too many/i)).not.toBeInTheDocument();
  });
});
