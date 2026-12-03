import { useState } from 'react';
import useUIStore from '../../stores/uiStore.js';
import { createVerifyLink } from '../../api/tradeWallet.js';
import { goToStripe } from '../../utils/redirect.js';
import Intro from '../shared/Intro.jsx';
import Tip from '../shared/Tip.jsx';

// Shown in the wallet when Stripe needs identity details (SSN, date of birth,
// ID photo…) before it will pay out. The pro enters them on STRIPE's own page —
// TradeLink never receives them. The account password is asked first because
// Stripe's page can also edit the payout bank account.
const content = {
  en: {
    title:     'Stripe needs to verify your identity',
    titleLate: 'Payouts are paused — Stripe needs to verify your identity',
    intro:     'Before your money can be paid out, Stripe (our payment provider) needs:',
    items: {
      ssn: 'Social Security number', dob: 'Date of birth', address: 'Home address',
      id_document: 'A photo of your government ID', phone: 'Phone number',
      name: 'Legal name', email: 'Email address', other: 'A few more details',
    },
    deadline:  (d) => `Please do this by ${d}.`,
    safe:      '🔒 You enter these on Stripe\'s secure page. TradeLink never sees or stores your SSN or ID.',
    start:     'Verify with Stripe',
    password:  'TradeLink password',
    passwordHint: 'Confirm your password to continue to Stripe.',
    passwordErr:  'Enter your TradeLink password.',
    go:        'Continue to Stripe',
    opening:   'Opening Stripe…',
    cancel:    'Cancel',
    generic:   'We could not open Stripe verification. Please try again.',
    introCard: "Finish this quick check on Stripe's page to unlock transfers of your earnings to your bank.",
    tipStart:  "Asks for your TradeLink password, then takes you to Stripe's secure page to enter the details below.",
    tipGo:     "Leaves TradeLink and opens Stripe's secure page; you come back here when you finish.",
    pendingTitle: 'Stripe is checking your details',
    pendingText:  'This usually takes a few minutes. You don\'t need to do anything.',
  },
  es: {
    title:     'Stripe necesita verificar tu identidad',
    titleLate: 'Retiros en pausa — Stripe necesita verificar tu identidad',
    intro:     'Antes de poder retirar tu dinero, Stripe (nuestro proveedor de pagos) necesita:',
    items: {
      ssn: 'Número de Seguro Social', dob: 'Fecha de nacimiento', address: 'Dirección de casa',
      id_document: 'Una foto de tu identificación oficial', phone: 'Número de teléfono',
      name: 'Nombre legal', email: 'Correo electrónico', other: 'Algunos datos más',
    },
    deadline:  (d) => `Hazlo antes del ${d}.`,
    safe:      '🔒 Ingresas estos datos en la página segura de Stripe. TradeLink nunca ve ni guarda tu SSN o identificación.',
    start:     'Verificar con Stripe',
    password:  'Contraseña de TradeLink',
    passwordHint: 'Confirma tu contraseña para continuar a Stripe.',
    passwordErr:  'Ingresa tu contraseña de TradeLink.',
    go:        'Continuar a Stripe',
    opening:   'Abriendo Stripe…',
    cancel:    'Cancelar',
    generic:   'No se pudo abrir la verificación de Stripe. Inténtalo de nuevo.',
    introCard: 'Completa esta breve revisión en la página de Stripe para desbloquear las transferencias de tus ganancias a tu banco.',
    tipStart:  'Te pide tu contraseña de TradeLink y luego te lleva a la página segura de Stripe para ingresar los datos de abajo.',
    tipGo:     'Sales de TradeLink y se abre la página segura de Stripe; regresas aquí al terminar.',
    pendingTitle: 'Stripe está revisando tus datos',
    pendingText:  'Normalmente tarda unos minutos. No necesitas hacer nada.',
  },
};

const fmtDate = (d) => new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' });

/**
 * @param verification  wallet.verification from GET /trade/wallet
 * @param force         show the "verify" card even if `verification.required` is false
 *                      (a payout was just refused for verification)
 * @param startOpen     open the password step straight away
 */
export default function VerifyIdentityCard({ verification, force = false, startOpen = false }) {
  const lang = useUIStore((s) => s.lang);
  const t    = content[lang] ?? content.en;

  const [open,     setOpen]     = useState(startOpen);
  const [password, setPassword] = useState('');
  const [sending,  setSending]  = useState(false);
  const [error,    setError]    = useState('');

  const required = verification?.required || force;

  if (!required) {
    if (!verification?.pending) return null;
    return (
      <section role="status" className="rounded-3xl border border-sky-200 bg-sky-50 px-5 sm:px-6 py-4">
        <p className="text-sm font-bold text-sky-800">⏳ {t.pendingTitle}</p>
        <p className="text-xs text-sky-700 mt-0.5">{t.pendingText}</p>
      </section>
    );
  }

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (!password) return setError(t.passwordErr);
    setSending(true);
    try {
      const { url } = await createVerifyLink(password);
      // Only ever leaves for Stripe's own site; on success the page unloads
      if (!goToStripe(url)) { setError(t.generic); setSending(false); }
    } catch (err) {
      setError(err.response?.data?.message || t.generic);
      setSending(false);
    }
  };

  const items = verification?.items ?? [];

  return (
    <section aria-label={t.title} className="rounded-3xl border border-amber-300 bg-amber-50 px-5 sm:px-6 py-5">
      <h2 className="text-base font-extrabold text-amber-900">🪪 {verification?.pastDue ? t.titleLate : t.title}</h2>
      <Intro tone="amber">{t.introCard}</Intro>
      <p className="text-sm text-amber-900/80 mt-1">{t.intro}</p>
      {items.length > 0 && (
        <ul className="list-disc pl-5 mt-2 text-sm text-amber-900 space-y-0.5">
          {items.map((k) => <li key={k}>{t.items[k] ?? t.items.other}</li>)}
        </ul>
      )}
      {verification?.deadline && <p className="text-sm font-semibold text-amber-900 mt-2">{t.deadline(fmtDate(verification.deadline))}</p>}
      <p className="text-[11px] text-amber-900/70 mt-3 leading-relaxed">{t.safe}</p>

      {!open ? (
        <Tip text={t.tipStart} className="w-full sm:w-auto">
        <button type="button" onClick={() => setOpen(true)}
          className="mt-4 w-full sm:w-auto px-6 py-3 rounded-2xl bg-amber-500 hover:bg-amber-400 text-white font-extrabold shadow transition">
          {t.start}
        </button>
        </Tip>
      ) : (
        <form onSubmit={submit} className="mt-4 space-y-3 sm:max-w-sm">
          <div>
            <label htmlFor="verify-password" className="block text-xs font-semibold text-amber-900/70 mb-1 uppercase tracking-wide">{t.password}</label>
            <input id="verify-password" type="password" autoComplete="current-password" autoFocus
              value={password} onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-xl border border-amber-200 bg-white px-4 py-3 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-300 transition" />
            <p className="text-[11px] text-amber-900/70 mt-1">{t.passwordHint}</p>
          </div>
          {error && <div role="alert" className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-600">{error}</div>}
          <div className="flex gap-2">
            <Tip text={t.tipGo} className="flex-1">
            <button type="submit" disabled={sending}
              className="flex-1 px-5 py-3 rounded-2xl bg-amber-500 hover:bg-amber-400 text-white font-extrabold shadow transition disabled:opacity-60">
              {sending ? t.opening : t.go}
            </button>
            </Tip>
            <button type="button" disabled={sending} onClick={() => { setOpen(false); setError(''); setPassword(''); }}
              className="px-4 py-3 rounded-2xl bg-white border border-amber-200 text-amber-900 text-sm font-semibold transition disabled:opacity-60">
              {t.cancel}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
