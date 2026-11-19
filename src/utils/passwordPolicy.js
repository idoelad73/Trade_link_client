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
  // Upper limit: the server hashes with bcrypt, which ignores everything after
  // 72 bytes — so longer passwords are refused rather than silently cut short.
  // Counted in UTF-8 bytes, like the server. `onlyWhenBroken`: nobody needs to
  // see this in the checklist until they actually exceed it.
  { key: 'max', onlyWhenBroken: true, test: (p) => new TextEncoder().encode(p).length <= 72,
    en: 'No more than 72 characters', es: 'No más de 72 caracteres' },
];

export const isPasswordValid = (p = '') => PASSWORD_RULES.every((r) => r.test(p));

export const passwordPolicyError = (lang = 'en') =>
  lang === 'es'
    ? 'La contraseña debe tener entre 8 y 72 caracteres e incluir una mayúscula, una minúscula y un símbolo.'
    : 'Password must be 8 to 72 characters and include an uppercase letter, a lowercase letter, and a symbol.';
