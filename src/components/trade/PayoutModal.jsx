import { useRef, useState } from 'react';
import useUIStore from '../../stores/uiStore.js';
import useAuthStore from '../../stores/authStore.js';
import { requestPayout } from '../../api/tradeWallet.js';
import Intro from '../shared/Intro.jsx';
import Tip, { InfoTip } from '../shared/Tip.jsx';

// "Payout" dialog: asks only for the bank routing + account number (no SSN).
// The numbers are tokenized by Stripe.js in the browser — TradeLink's server
// only receives the btok_… token, never the raw numbers.
const content = {
  en: {
    title:     'Pay out to your bank',
    amount:    'Amount',
    routing:   'Routing number',
    account:   'Account number',
    useBank:   (b) => `Send to ${b.bankName ? b.bankName + ' ' : ''}••${b.last4}`,
    change:    'Use a different bank account',
    keep:      'Keep my saved bank account',
    secure:    '🔒 Your bank numbers go straight to Stripe, our payment provider. TradeLink never sees or stores them.',
    tos:       'I agree to the Stripe Connected Account Agreement.',
    tosLink:   'Stripe Connected Account Agreement',
    submit:    (a) => `Pay out ${a}`,
    sending:   'Sending…',
    cancel:    'Cancel',
    close:     'Done',
    routingErr:'Routing number must be 9 digits.',
    accountErr:'Enter your account number (4–17 digits).',
    tosErr:    'Please accept the Stripe Connected Account Agreement.',
    password:  'TradeLink password',
    passwordHint: 'For your security, confirm your password to add or change your bank account. We\'ll email you when it changes.',
    passwordErr:  'Enter your TradeLink password to add or change your bank account.',
    verify:    'Verify with Stripe',
    doneTitle: 'Payout on its way! 🎉',
    doneText:  (a, b, d) => `${a} is being sent to ••${b}.${d ? ` Expected by ${d}.` : ''}`,
    generic:   'The payout could not be sent. Please try again.',
    clearingAmt: 'Still clearing at Stripe',
    nowAmt:      'To pay out now',
    notYetAmt:   'Not available to pay out yet',
    notIncluded: 'Not included in this payout:',
    partOnHold:  (a) => `${a} still being collected`,
    partClearing:(a) => `${a} clearing at Stripe`,
    onHoldHint:  'This money is still being collected and cannot be sent to your bank yet. Pressing the button checks again and moves whatever has been collected into your wallet; it can be paid out once it clears (about 2 business days).',
    checkAgain:  'Check again',
    saveBank:  'Save bank account',
    clearingHint: 'Card payments take about 2 business days to clear. Save your bank now — then press Payout again once the money is available.',
    savedTitle:'Bank account saved',
    introPay:   'Check the amount, choose or add the bank account to receive it, then confirm the transfer.',
    introSave:  'Add the bank account where you want your earnings sent; the money can go out once Stripe releases it.',
    tipChange:  'Enter a new routing and account number instead of the saved one.',
    tipKeep:    'Go back to sending the money to the bank account already on file.',
    tipRouting: 'The 9-digit number at the bottom left of your checks, or in your banking app.',
    tipAccount: 'Your checking or savings account number, printed next to the routing number on checks.',
    tipTos:     'Stripe moves your earnings; you only need to accept its terms once, before your first transfer.',
    tipVerify:  "Opens Stripe's secure page to confirm your identity so transfers can be released.",
    tipSubmit:  'Sends the money available in your wallet to your bank — usually arrives in 1–2 business days. Money still being collected or clearing is not part of it.',
    tipSave:    'Stores this bank account now so you can send the money as soon as it is released.',
    savedText: (a, b) => `Your bank ••${b} is saved. ${a} is still clearing at Stripe (usually about 2 business days) — press Payout again once it's available.`,
  },
  es: {
    title:     'Retirar a tu banco',
    amount:    'Monto',
    routing:   'Número de ruta',
    account:   'Número de cuenta',
    useBank:   (b) => `Enviar a ${b.bankName ? b.bankName + ' ' : ''}••${b.last4}`,
    change:    'Usar otra cuenta bancaria',
    keep:      'Usar mi cuenta guardada',
    secure:    '🔒 Tus datos bancarios van directo a Stripe, nuestro proveedor de pagos. TradeLink nunca los ve ni los guarda.',
    tos:       'Acepto el Acuerdo de Cuenta Conectada de Stripe.',
    tosLink:   'Acuerdo de Cuenta Conectada de Stripe',
    submit:    (a) => `Retirar ${a}`,
    sending:   'Enviando…',
    cancel:    'Cancelar',
    close:     'Listo',
    routingErr:'El número de ruta debe tener 9 dígitos.',
    accountErr:'Ingresa tu número de cuenta (4–17 dígitos).',
    tosErr:    'Acepta el Acuerdo de Cuenta Conectada de Stripe.',
    password:  'Contraseña de TradeLink',
    passwordHint: 'Por tu seguridad, confirma tu contraseña para agregar o cambiar tu cuenta bancaria. Te avisaremos por correo cuando cambie.',
    passwordErr:  'Ingresa tu contraseña de TradeLink para agregar o cambiar tu cuenta bancaria.',
    verify:    'Verificar con Stripe',
    doneTitle: '¡Retiro en camino! 🎉',
    doneText:  (a, b, d) => `${a} se está enviando a ••${b}.${d ? ` Llega aprox. el ${d}.` : ''}`,
    generic:   'No se pudo enviar el retiro. Inténtalo de nuevo.',
    clearingAmt: 'Aún en proceso en Stripe',
    nowAmt:      'Para retirar ahora',
    notYetAmt:   'Aún no disponible para retirar',
    notIncluded: 'No incluido en este retiro:',
    partOnHold:  (a) => `${a} aún por cobrar`,
    partClearing:(a) => `${a} en proceso en Stripe`,
    onHoldHint:  'Este dinero aún se está cobrando y todavía no puede enviarse a tu banco. El botón vuelve a revisar y pasa a tu billetera lo que ya se haya cobrado; podrá retirarse cuando se libere (unos 2 días hábiles).',
    checkAgain:  'Revisar de nuevo',
    saveBank:  'Guardar cuenta bancaria',
    clearingHint: 'Los pagos con tarjeta tardan unos 2 días hábiles en liberarse. Guarda tu banco ahora y presiona Retirar de nuevo cuando el dinero esté disponible.',
    savedTitle:'Cuenta bancaria guardada',
    introPay:   'Revisa el monto, elige o agrega la cuenta bancaria que lo recibirá y confirma la transferencia.',
    introSave:  'Agrega la cuenta bancaria donde quieres recibir tus ganancias; el dinero podrá enviarse cuando Stripe lo libere.',
    tipChange:  'Ingresa un nuevo número de ruta y de cuenta en lugar de la cuenta guardada.',
    tipKeep:    'Vuelve a enviar el dinero a la cuenta bancaria que ya tienes registrada.',
    tipRouting: 'El número de 9 dígitos en la parte inferior izquierda de tus cheques o en tu app bancaria.',
    tipAccount: 'El número de tu cuenta de cheques o ahorros, impreso junto al número de ruta en los cheques.',
    tipTos:     'Stripe mueve tus ganancias; solo necesitas aceptar sus términos una vez, antes de tu primera transferencia.',
    tipVerify:  'Abre la página segura de Stripe para confirmar tu identidad y liberar las transferencias.',
    tipSubmit:  'Envía el dinero disponible en tu billetera a tu banco; normalmente llega en 1–2 días hábiles. El dinero aún por cobrar o en proceso no se incluye.',
    tipSave:    'Guarda esta cuenta bancaria ahora para enviar el dinero en cuanto se libere.',
    savedText: (a, b) => `Tu banco ••${b} está guardado. ${a} aún está en proceso en Stripe (unos 2 días hábiles) — presiona Retirar de nuevo cuando esté disponible.`,
  },
};

const money = (n) => `$${Number(n ?? 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const digits = (v) => v.replace(/\D/g, '');

// A new id for every payout attempt. The server hands it to Stripe as the
// idempotency key, so one attempt can only ever create one payout.
const newRequestId = () =>
  globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}-${Math.random().toString(36).slice(2, 12)}`;

export default function PayoutModal({ wallet, onClose, onPaid, onVerify }) {
  const lang = useUIStore((s) => s.lang);
  const user = useAuthStore((s) => s.user);
  const t    = content[lang] ?? content.en;

  const [newBank, setNewBank] = useState(!wallet.bank);
  const [routing, setRouting] = useState('');
  const [account, setAccount] = useState('');
  // Required by the server whenever the bank account is added or changed —
  // a logged-in session alone must not be able to redirect payouts.
  const [password, setPassword] = useState('');
  const [agreed,  setAgreed]  = useState(false);
  const [sending, setSending] = useState(false);
  const [error,   setError]   = useState('');
  // Stripe refused the payout until the pro verifies their identity — offer the way to do it
  const [needsVerify, setNeedsVerify] = useState(false);
  const [done,    setDone]    = useState(null);   // { payout, bank }
  // Set the instant a payout starts. `sending` (state) only disables the button
  // on the next render, so a fast double-click got through and sent two requests.
  const inFlight = useRef(false);

  const needsTos = !wallet.hasAccount;
  // What a payout sends: the AVAILABLE balance, nothing else. The button used
  // to add the money still being collected ("Pay out $620.00") — the server
  // then sent $360.00 and nobody said why.
  const payable  = wallet.available ?? 0;
  const pending  = wallet.pending ?? 0;
  const onHold   = wallet.onHold ?? 0;
  const notYet   = pending + onHold;          // earned, not payable yet
  // Nothing payable yet → the dialog saves the bank (and asks the server to
  // bring in what it can); it never promises an amount.
  const clearingOnly = payable <= 0 && notYet > 0;
  const amount   = clearingOnly ? notYet : payable;

  const submit = async (e) => {
    e.preventDefault();
    if (inFlight.current) return;
    setError('');
    setNeedsVerify(false);
    if (newBank) {
      if (routing.length !== 9)                     return setError(t.routingErr);
      if (account.length < 4 || account.length > 17) return setError(t.accountErr);
    }
    if (needsTos && !agreed) return setError(t.tosErr);
    if (newBank && !password) return setError(t.passwordErr);

    inFlight.current = true;
    setSending(true);
    try {
      const body = { requestId: newRequestId(), ...(needsTos && { acceptStripeTerms: true }) };
      if (newBank) {
        const stripe = window.Stripe?.(import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY);
        if (!stripe) throw new Error(t.generic);
        const { token, error: tokErr } = await stripe.createToken('bank_account', {
          country:             'US',
          currency:            'usd',
          routing_number:      routing,
          account_number:      account,
          account_holder_name: user?.fullName || user?.name || 'Account holder',
          account_holder_type: 'individual',
        });
        if (tokErr) throw new Error(tokErr.message);
        body.bankToken = token.id;
        body.password  = password;
      }
      const res = await requestPayout(body);
      setDone(res);
      onPaid?.();
    } catch (err) {
      setError(err.response?.data?.message || err.message || t.generic);
      setNeedsVerify(err.response?.data?.code === 'verification_required');
      // A bank saved before the failure (e.g. "nothing to pay out yet") is now on file
      if (err.response?.data?.bank) onPaid?.();
    } finally {
      inFlight.current = false;
      setSending(false);
    }
  };

  const inputCls = 'w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-800 placeholder-slate-400 tracking-wider focus:outline-none focus:ring-2 focus:ring-sky-300 transition';

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/40 backdrop-blur-sm"
      onClick={(e) => e.target === e.currentTarget && !sending && onClose()}>
      <div role="dialog" aria-modal="true" aria-label={t.title}
        className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden">
        <div className="h-1.5 w-full bg-gradient-to-r from-sky-400 to-amber-400" />

        {done && !done.payout ? (
          // Bank saved, money still clearing at Stripe — nothing sent yet
          <div className="px-6 py-8 text-center">
            <div className="mx-auto w-16 h-16 rounded-full bg-amber-100 flex items-center justify-center text-3xl mb-4">⏳</div>
            <h3 className="text-lg font-extrabold text-slate-800">{t.savedTitle}</h3>
            <p className="text-sm text-slate-500 mt-2">{t.savedText(money(done.clearing), done.bank?.last4 ?? '••••')}</p>
            {/* Earnings that could not be brought into the wallet, and why */}
            {done.note && <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 mt-3 text-left leading-relaxed">{done.note}</p>}
            <button onClick={onClose} className="mt-6 w-full py-3 rounded-2xl bg-sky-500 hover:bg-sky-400 text-white font-bold transition">{t.close}</button>
          </div>
        ) : done ? (
          <div className="px-6 py-8 text-center">
            <div className="mx-auto w-16 h-16 rounded-full bg-emerald-100 flex items-center justify-center text-3xl mb-4">✓</div>
            <h3 className="text-lg font-extrabold text-slate-800">{t.doneTitle}</h3>
            <p className="text-sm text-slate-500 mt-2">
              {t.doneText(money(done.payout.amount), done.bank?.last4 ?? '••••',
                done.payout.arrivalDate ? new Date(`${done.payout.arrivalDate}T12:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : null)}
            </p>
            {/* Why some earnings were not part of this payout */}
            {done.note && <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 mt-3 text-left leading-relaxed">{done.note}</p>}
            <button onClick={onClose} className="mt-6 w-full py-3 rounded-2xl bg-sky-500 hover:bg-sky-400 text-white font-bold transition">{t.close}</button>
          </div>
        ) : (
          <form onSubmit={submit} className="px-6 pt-5 pb-6 space-y-4">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-lg font-extrabold text-slate-800">🏦 {t.title}</h3>
                <Intro tone="sky">{clearingOnly ? t.introSave : t.introPay}</Intro>
                {/* Nothing is payable yet: the big number is what goes out NOW ($0.00);
                    money still clearing / being collected is shown small, so it is
                    not mistaken for the payout */}
                <p className="text-xs text-slate-400 mt-0.5">{clearingOnly ? t.nowAmt : t.amount}</p>
                <p className="text-3xl font-extrabold text-sky-600 tabular-nums" data-testid="payout-amount">{money(clearingOnly ? 0 : amount)}</p>
                {clearingOnly && (
                  <p className="text-xs text-slate-500 mt-1" data-testid="payout-not-yet">
                    {[onHold > 0 && t.partOnHold(money(onHold)), pending > 0 && t.partClearing(money(pending))].filter(Boolean).join(' · ')}
                  </p>
                )}
                {!clearingOnly && notYet > 0 && (
                  <p className="text-xs text-slate-500 mt-1 leading-relaxed" data-testid="payout-not-included">
                    {t.notIncluded}{' '}
                    {[onHold > 0 && t.partOnHold(money(onHold)), pending > 0 && t.partClearing(money(pending))].filter(Boolean).join(' · ')}
                  </p>
                )}
              </div>
              <button type="button" onClick={onClose} disabled={sending} aria-label={t.cancel}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 text-lg flex items-center justify-center transition">×</button>
            </div>

            {wallet.bank && !newBank ? (
              <div className="rounded-2xl border border-sky-100 bg-sky-50/50 px-4 py-3">
                <p className="text-sm font-semibold text-sky-800">{t.useBank(wallet.bank)}</p>
                <Tip text={t.tipChange}><button type="button" onClick={() => setNewBank(true)} className="text-xs text-sky-600 underline mt-1">{t.change}</button></Tip>
              </div>
            ) : (
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1 uppercase tracking-wide">
                    {t.routing} <span className="font-normal normal-case text-slate-400">({routing.length}/9)</span><InfoTip text={t.tipRouting} />
                  </label>
                  <input className={inputCls} inputMode="numeric" autoComplete="off" maxLength={9}
                    placeholder="110000000" value={routing} onChange={(e) => setRouting(digits(e.target.value))} />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1 uppercase tracking-wide">{t.account}<InfoTip text={t.tipAccount} /></label>
                  <input className={inputCls} inputMode="numeric" autoComplete="off" maxLength={17}
                    placeholder="000123456789" value={account} onChange={(e) => setAccount(digits(e.target.value))} />
                </div>
                <div>
                  <label htmlFor="payout-password" className="block text-xs font-semibold text-slate-500 mb-1 uppercase tracking-wide">{t.password}</label>
                  <input id="payout-password" type="password" className={inputCls.replace('tracking-wider', '')} autoComplete="current-password"
                    value={password} onChange={(e) => setPassword(e.target.value)} />
                  <p className="text-[11px] text-slate-400 mt-1 leading-relaxed">{t.passwordHint}</p>
                </div>
                {wallet.bank && (
                  <Tip text={t.tipKeep}><button type="button" onClick={() => setNewBank(false)} className="text-xs text-sky-600 underline">{t.keep}</button></Tip>
                )}
              </div>
            )}

            {needsTos && (
              <label className="flex items-start gap-3 cursor-pointer">
                <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)}
                  className="mt-0.5 w-4 h-4 accent-sky-500 flex-shrink-0" />
                <span className="text-[11px] text-slate-500 leading-relaxed">
                  {t.tos.split(t.tosLink)[0]}
                  <a href="https://stripe.com/legal/connect-account" target="_blank" rel="noopener noreferrer" className="text-sky-500 underline">{t.tosLink}</a>
                  {t.tos.split(t.tosLink)[1]}
                  <InfoTip text={t.tipTos} />
                </span>
              </label>
            )}

            {clearingOnly && !error && (
              <p className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-xs text-amber-800 leading-relaxed">
                ⏳ {onHold > 0 ? t.onHoldHint : t.clearingHint}
              </p>
            )}
            {error && <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-600">{error}</div>}
            {needsVerify && onVerify && (
              <Tip text={t.tipVerify} block>
              <button type="button" onClick={onVerify}
                className="w-full py-3 rounded-2xl bg-amber-500 hover:bg-amber-400 text-white font-extrabold shadow transition">
                🪪 {t.verify}
              </button>
              </Tip>
            )}

            <Tip text={clearingOnly ? t.tipSave : t.tipSubmit} block>
            <button type="submit" disabled={sending}
              className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-sky-500 to-amber-400 text-white font-extrabold shadow-lg shadow-sky-200 hover:shadow-xl active:scale-[0.99] transition disabled:opacity-60">
              {sending ? t.sending : !clearingOnly ? t.submit(money(amount)) : newBank ? t.saveBank : t.checkAgain}
            </button>
            </Tip>
            <p className="text-[11px] text-slate-400 text-center leading-relaxed">{t.secure}</p>
          </form>
        )}
      </div>
    </div>
  );
}
