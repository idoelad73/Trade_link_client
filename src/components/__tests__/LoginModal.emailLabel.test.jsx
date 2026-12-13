import { describe, it, expect } from 'vitest';
import { screen } from '@testing-library/react';
import { renderWithProviders, setLang } from '../../test/utils.jsx';
import useUIStore from '../../stores/uiStore.js';
import LoginModal from '../LoginModal.jsx';

/**
 * Review item 10 — the sign-in form said "GMAIL ADDRESS" and every email
 * placeholder used gmail.com, although any email works. It is "Email" now,
 * everywhere.
 */

const open = (modal, lang = 'en') => {
  setLang(lang);
  useUIStore.setState({ activeModal: modal });
  renderWithProviders(<LoginModal />);
};

describe('Sign-in form', () => {
  it.each(['loginContractor', 'loginTrade'])('%s: the field is "Email", with a neutral example', (modal) => {
    open(modal);
    expect(screen.getByText('Email')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('you@example.com')).toHaveAttribute('type', 'email');
    expect(screen.queryByText(/gmail/i)).not.toBeInTheDocument();
    expect(screen.queryByPlaceholderText(/gmail/i)).not.toBeInTheDocument();
  });

  it('Spanish', () => {
    open('loginContractor', 'es');
    expect(screen.getByText('Correo electrónico')).toBeInTheDocument();
    expect(screen.queryByText(/gmail/i)).not.toBeInTheDocument();
  });
});

describe('Everywhere', () => {
  // Every source file of the app (tests and test helpers left out)
  const sources = import.meta.glob(['../../**/*.{js,jsx}', '!../../**/__tests__/**', '!../../test/**'], { query: '?raw', import: 'default', eager: true });

  it('no screen mentions Gmail', () => {
    const files = Object.keys(sources);
    expect(files.length).toBeGreaterThan(50);
    expect(files.some((f) => f.endsWith('/LoginModal.jsx'))).toBe(true);
    const mentions = files.filter((f) => /gmail/i.test(sources[f]));
    expect(mentions).toEqual([]);
  });
});
