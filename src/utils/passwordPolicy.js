// Mirrors server/utils/passwordPolicy.js — the server is the real check; this
// drives the live checklist so users see the rules before submitting.
// Keep the two in step.
export const PASSWORD_RULES = [
  { key: 'length', test: (p) => p.length >= 8,
    en: 'At least 8 characters', es: 'Al menos 8 caracteres' },
  { key: 'upper',  test: (p) => /[A-Z]/.test(p),
    en: 'One uppercase letter (A–Z)', es: 'Una letra mayúscula (A–Z)' },
  { key: 'lower',  test: (p) => /[a-z]/.test(p),
    en: 'One lowercase letter (a–z)', es: 'Una letra minúscula (a–z)' },
  { key: 'symbol', test: (p) => /[^A-Za-z0-9]/.test(p),
    en: 'One symbol (e.g. ! # $ %)', es: 'Un símbolo (ej. ! # $ %)' },
];

export const isPasswordValid = (p = '') => PASSWORD_RULES.every((r) => r.test(p));

export const passwordPolicyError = (lang = 'en') =>
  lang === 'es'
    ? 'La contraseña debe tener al menos 8 caracteres e incluir una mayúscula, una minúscula y un símbolo.'
    : 'Password must be at least 8 characters and include an uppercase letter, a lowercase letter, and a symbol.';
