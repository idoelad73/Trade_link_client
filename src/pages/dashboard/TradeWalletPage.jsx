import { useEffect, useState, useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import useUIStore from '../../stores/uiStore.js';
import useLiveStore from '../../stores/liveStore.js';
import { startsMatch } from '../../utils/searchMatch.js';
import { getWallet } from '../../api/tradeWallet.js';
import PayoutModal from '../../components/trade/PayoutModal.jsx';
import VerifyIdentityCard from '../../components/trade/VerifyIdentityCard.jsx';
import Intro from '../../components/shared/Intro.jsx';
import Tip, { InfoTip } from '../../components/shared/Tip.jsx';

// Trade pro wallet: job earnings (after TradeLink's commission) collect in the
// pro's own Stripe account; "Payout" sends the available balance to their bank.
const content = {
  en: {
    back:      '← Dashboard',
    title:     'My Wallet',
    subtitle:  'Your earnings from approved jobs.',
    available: 'Available to pay out',
    pending:   'Clearing',
    onHold:    'Being collected',
    earned:    'Total earned',
    payout:    'Payout',
    clearsIn:  (a) => `${a} clears in about 2 business days`,
    bankOnFile:(b) => `Pays to ${b.bankName ? b.bankName + ' ' : ''}••${b.last4}`,
    noBank:    'You\'ll add your bank account when you pay out',
    jobs:      'Jobs',
    direct:    'Direct booking',
    jobsEmpty: 'No paid jobs yet. Earnings appear here once a contractor approves your hours.',
    search:    'Search project or contractor…',
    allStatus: 'All statuses',
    dateLabel: 'Date',
    clear:     'Clear',
    noMatch:   'No jobs match your search.',
    cols:      { date: 'Date', project: 'Project', contractor: 'Contractor', hours: 'Hours', amount: 'You earn', status: 'Status' },
    status:    { in_wallet: 'In wallet', on_hold: 'Being collected', processing: 'Processing' },
    partOwed:  (a) => `${a} still to come`,
    unavailableTitle: 'We can\'t reach our payment provider right now',
    unavailableText:  'Your balance can\'t be shown at the moment. Your money is safe — nothing has changed. Please try again in a few minutes.',
    verifyDone:    'Thanks — your details were sent to Stripe. It can take a few minutes for Stripe to finish checking them.',
    verifyExpired: 'That Stripe link expired before you finished. Press "Verify with Stripe" to get a new one.',
    history:   'Payout history',
    po:        { paid: 'Arrived', pending: 'On the way', in_transit: 'On the way', failed: 'Failed', canceled: 'Canceled' },
    // Why a payout failed — Stripe's failure codes in plain words
    poFail: {
      no_account:              'The bank could not find this account — check the account and routing numbers.',
      account_closed:          'This bank account is closed.',
      invalid_account_number:  'The account number is not valid.',
      bank_account_restricted: 'This bank account cannot receive payouts.',
      account_frozen:          'This bank account is frozen.',
      could_not_process:       'The bank could not process the payout.',
      debit_not_authorized:    'The bank refused the transfer.',
      invalid_currency:        'This bank account cannot receive US dollars.',
      declined:                'The bank declined the payout.',
      other:                   'The bank returned the payout.',
    },
    poReturned:  'The money went back to your wallet.',
    badBankTitle: 'Your last payout was sent back by the bank',
    badBankText:  (reason) => `${reason} Your money is safe in your wallet — enter a different bank account and press Payout again.`,
    changeBank:   'Change bank account',
    changeBankTip: 'Opens the payout window where you can enter a new routing and account number.',
    arrives:   'Arrives',
    loadError: 'Could not load your wallet. Please try again.',
    retry:     'Try again',
    hrs:       'h',
    intro:     'Press Payout to send the money that is ready to your bank; the list below shows what each job earned you.',
    tips: {
      back:      'Returns to your trade pro dashboard.',
      payout:    'Sends all money available in your wallet to your bank — usually arrives in 1–2 business days.',
      waiting:   'Nothing is ready to pay out yet; the button turns on once the money clears.',
      available: 'Money you can send to your bank right now.',
      pending:   'Card payments take about 2 business days to clear at Stripe before you can pay them out.',
      onHold:    "Approved work the contractor's payment has not fully covered yet; it moves to your wallet once collected.",
      earned:    'Everything you have earned on TradeLink.',
      status:    'Shows whether the money for each job is ready to pay out or still being collected from the contractor.',
    },
  },
  es: {
    back:      '← Panel',
    title:     'Mi Billetera',
    subtitle:  'Tus ganancias de trabajos aprobados.',
    available: 'Disponible para retirar',
    pending:   'En proceso',
    onHold:    'Por cobrar',
    earned:    'Total ganado',
    payout:    'Retirar',
    clearsIn:  (a) => `${a} se libera en unos 2 días hábiles`,
    bankOnFile:(b) => `Se paga a ${b.bankName ? b.bankName + ' ' : ''}••${b.last4}`,
    noBank:    'Agregarás tu cuenta bancaria al retirar',
    jobs:      'Trabajos',
    direct:    'Reserva directa',
    jobsEmpty: 'Aún no hay trabajos pagados. Las ganancias aparecen aquí cuando un contratista aprueba tus horas.',
    search:    'Buscar proyecto o contratista…',
    allStatus: 'Todos los estados',
    dateLabel: 'Fecha',
    clear:     'Limpiar',
    noMatch:   'Ningún trabajo coincide con tu búsqueda.',
    cols:      { date: 'Fecha', project: 'Proyecto', contractor: 'Contratista', hours: 'Horas', amount: 'Tú ganas', status: 'Estado' },
    status:    { in_wallet: 'En billetera', on_hold: 'Por cobrar', processing: 'Procesando' },
    partOwed:  (a) => `Faltan ${a}`,
    unavailableTitle: 'No podemos conectar con nuestro proveedor de pagos en este momento',
    unavailableText:  'Tu saldo no se puede mostrar ahora. Tu dinero está seguro — nada ha cambiado. Inténtalo de nuevo en unos minutos.',
    verifyDone:    'Gracias — tus datos se enviaron a Stripe. Stripe puede tardar unos minutos en terminar de revisarlos.',
    verifyExpired: 'Ese enlace de Stripe venció antes de terminar. Presiona "Verificar con Stripe" para obtener uno nuevo.',
    history:   'Historial de retiros',
    po:        { paid: 'Recibido', pending: 'En camino', in_transit: 'En camino', failed: 'Falló', canceled: 'Cancelado' },
    poFail: {
      no_account:              'El banco no encontró esta cuenta — revisa el número de cuenta y de ruta.',
      account_closed:          'Esta cuenta bancaria está cerrada.',
      invalid_account_number:  'El número de cuenta no es válido.',
      bank_account_restricted: 'Esta cuenta bancaria no puede recibir pagos.',
      account_frozen:          'Esta cuenta bancaria está congelada.',
      could_not_process:       'El banco no pudo procesar el pago.',
      debit_not_authorized:    'El banco rechazó la transferencia.',
      invalid_currency:        'Esta cuenta bancaria no puede recibir dólares.',
      declined:                'El banco rechazó el pago.',
      other:                   'El banco devolvió el pago.',
    },
    poReturned:  'El dinero volvió a tu billetera.',
    badBankTitle: 'El banco devolvió tu último retiro',
    badBankText:  (reason) => `${reason} Tu dinero está seguro en tu billetera — ingresa otra cuenta bancaria y presiona Retirar de nuevo.`,
    changeBank:   'Cambiar cuenta bancaria',
    changeBankTip: 'Abre la ventana de retiro para ingresar un nuevo número de ruta y de cuenta.',
    arrives:   'Llega',
    loadError: 'No se pudo cargar tu billetera. Inténtalo de nuevo.',
    retry:     'Reintentar',
    hrs:       'h',
    intro:     'Presiona Retirar para enviar a tu banco el dinero disponible; la lista de abajo muestra lo que ganaste en cada trabajo.',
    tips: {
      back:      'Vuelve a tu panel de profesional.',
      payout:    'Envía todo el dinero disponible en tu billetera a tu banco; normalmente llega en 1–2 días hábiles.',
      waiting:   'Aún no hay dinero para retirar; el botón se activa cuando el dinero se libere.',
      available: 'Dinero que puedes enviar a tu banco ahora mismo.',
      pending:   'Los pagos con tarjeta tardan unos 2 días hábiles en liberarse en Stripe antes de poder retirarlos.',
      onHold:    'Trabajo aprobado que el pago del contratista aún no cubre por completo; pasa a tu billetera al cobrarse.',
      earned:    'Todo lo que has ganado en TradeLink.',
      status:    'Indica si el dinero de cada trabajo ya se puede retirar o aún se está cobrando al contratista.',
    },
  },
};

const money = (n) => `$${Number(n ?? 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
// null = the amount is UNKNOWN (payment provider unreachable) — never shown as $0.00
const amountOrDash = (n) => (n == null ? '—' : money(n));
const fmtDate = (d) => (d ? new Date(`${d.slice(0, 10)}T12:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : '—');

// A job paid only in part: some of "You earn" is in the wallet, the rest is still owed
const partlyOwed = (j) => j.owed > 0 && j.owed < j.amount;

const STATUS_STYLE = {
  in_wallet:  'bg-emerald-50 text-emerald-700 border-emerald-200',
  on_hold:    'bg-amber-50 text-amber-700 border-amber-200',
  processing: 'bg-slate-50 text-slate-600 border-slate-200',
};

export default function TradeWalletPage() {
  const navigate = useNavigate();
  const lang     = useUIStore((s) => s.lang);
  const t        = content[lang] ?? content.en;

  const [wallet,    setWallet]    = useState(null);
  const [loading,   setLoading]   = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [payoutOpen, setPayoutOpen] = useState(false);
  // Jobs list search: project / contractor (as you type), one day, status
  const [jobQ, setJobQ]           = useState('');
  const [jobDay, setJobDay]       = useState('');
  const [jobStatus, setJobStatus] = useState('');
  // A payout was just refused because Stripe needs identity details
  const [verifyNow, setVerifyNow] = useState(false);

  // Back from Stripe's verification page: ?verify=done | expired. Read once,
  // then removed from the address so a reload doesn't repeat the message.
  const [searchParams, setSearchParams] = useSearchParams();
  const [verifyReturn] = useState(() => searchParams.get('verify'));
  useEffect(() => {
    if (searchParams.has('verify')) setSearchParams({}, { replace: true });
  }, [searchParams, setSearchParams]);

  const load = useCallback(() => {
    setLoading(true); setLoadError(false);
    getWallet()
      .then(setWallet)
      .catch(() => setLoadError(true))
      .finally(() => setLoading(false));
  }, []);
  useEffect(load, [load]);

  // Money cleared at Stripe while the page is open → show the new balance
  // (quietly — no loading spinner)
  const walletVersion = useLiveStore((s) => s.walletVersion);
  useEffect(() => {
    if (walletVersion === 0) return;
    getWallet().then(setWallet).catch(() => {});
  }, [walletVersion]);

  // Also allowed while money is only clearing: the dialog then saves the bank
  // …but not while the payment provider can't be reached: the balance is unknown
  // Payout is on only when there is money to send now (the big number).
  // Money still clearing / being collected waits until it becomes available.
  const reachable = wallet && !wallet.stripeUnavailable;
  const canPayout = reachable && wallet.available > 0;

  const jobs = (wallet?.jobs ?? []).filter((j) =>
    startsMatch(jobQ, j.project ?? t.direct, j.contractor)
    && (!jobDay || String(j.date ?? '').slice(0, 10) === jobDay)
    && (!jobStatus || j.status === jobStatus));
  const searching  = !!(jobQ || jobDay || jobStatus);
  const clearJobSearch = () => { setJobQ(''); setJobDay(''); setJobStatus(''); };
  const action    = canPayout ? 'payout' : 'waiting';

  return (
    <div className="min-h-screen bg-gradient-to-br from-sky-50 via-yellow-50 to-amber-50 font-sans text-slate-800">
      {/* Top bar */}
      <div className="sticky top-0 z-30 bg-white/80 backdrop-blur-md border-b border-sky-100 shadow-sm px-4 sm:px-8 py-3 flex items-center gap-4">
        <Tip text={t.tips.back} side="bottom">
        <button onClick={() => navigate('/dashboard/trade')} className="flex items-center gap-2 text-sky-600 hover:text-sky-500 font-semibold text-sm transition">
          {t.back}
        </button>
        </Tip>
        <div className="h-5 w-px bg-slate-200" />
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded-lg bg-gradient-to-br from-sky-400 to-amber-400 flex items-center justify-center shadow">
            <span className="text-white font-bold text-xs">T</span>
          </div>
          <span className="text-base font-bold text-sky-600 tracking-tight hidden sm:block">TradeLink</span>
        </div>
      </div>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-800">💰 {t.title}</h1>
          <p className="text-sm text-slate-500 mt-0.5">{t.subtitle}</p>
          <Intro tone="sky">{t.intro}</Intro>
        </div>

        {loading ? (
          <div className="flex justify-center py-20">
            <div className="w-10 h-10 border-4 border-sky-200 border-t-sky-500 rounded-full animate-spin" />
          </div>
        ) : loadError ? (
          <div className="bg-white rounded-3xl border border-red-100 p-8 text-center">
            <p className="text-sm text-red-600 mb-4">{t.loadError}</p>
            <button onClick={load} className="px-5 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-white text-sm font-semibold transition">{t.retry}</button>
          </div>
        ) : (
          <>
            {wallet.stripeUnavailable && (
              <section role="alert" className="rounded-3xl border border-amber-300 bg-amber-50 px-5 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center gap-3">
                <div className="flex-1">
                  <p className="text-sm font-extrabold text-amber-900">⚠️ {t.unavailableTitle}</p>
                  <p className="text-xs text-amber-900/80 mt-0.5">{t.unavailableText}</p>
                </div>
                <button onClick={load} className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-white text-sm font-semibold transition">{t.retry}</button>
              </section>
            )}
            {verifyReturn === 'done' && !wallet.verification?.required && (
              <p role="status" className="rounded-2xl border border-emerald-200 bg-emerald-50 px-5 py-3 text-sm text-emerald-800">✓ {t.verifyDone}</p>
            )}
            {verifyReturn === 'expired' && (
              <p role="status" className="rounded-2xl border border-amber-200 bg-amber-50 px-5 py-3 text-sm text-amber-800">{t.verifyExpired}</p>
            )}
            {/* Identity details Stripe asks for before it pays out */}
            <VerifyIdentityCard
              key={verifyNow ? 'now' : 'idle'}
              verification={wallet.verification}
              force={verifyNow || verifyReturn === 'expired'}
              startOpen={verifyNow}
            />

            {/* The bank sent the last payout back — say why and offer to change the bank */}
            {(() => {
              const last = wallet.payouts?.[0];
              const badBank = ['errored', 'verification_failed'].includes(wallet.bank?.status);
              if (!(last?.status === 'failed' || badBank)) return null;
              const reason = last?.status === 'failed' ? (t.poFail[last.failureCode] ?? t.poFail.other) : t.poFail.other;
              return (
                <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 flex flex-col sm:flex-row sm:items-center gap-3">
                  <div className="flex-1">
                    <p className="text-sm font-bold text-red-700">⚠️ {t.badBankTitle}</p>
                    <p className="text-xs text-red-600 mt-0.5">{t.badBankText(reason)}</p>
                  </div>
                  <Tip text={t.changeBankTip}>
                    <button type="button" onClick={() => setPayoutOpen(true)}
                      className="flex-shrink-0 px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white text-sm font-semibold transition">
                      {t.changeBank}
                    </button>
                  </Tip>
                </div>
              );
            })()}

            {/* Balance card */}
            <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-sky-500 via-sky-400 to-amber-400 text-white shadow-xl shadow-sky-200/60 p-6 sm:p-8">
              <div className="absolute -top-16 -right-16 w-56 h-56 rounded-full bg-white/10" />
              <div className="absolute -bottom-20 -left-10 w-56 h-56 rounded-full bg-white/10" />
              <div className="relative flex flex-col sm:flex-row sm:items-end gap-6">
                <div className="flex-1">
                  <p className="text-xs font-semibold uppercase tracking-widest text-white/80">{t.available}<InfoTip text={t.tips.available} side="bottom" /></p>
                  <p className="text-4xl sm:text-5xl font-extrabold mt-1 tabular-nums" data-testid="wallet-available">{amountOrDash(wallet.available)}</p>
                  {/* Bank unknown while the provider is unreachable — don't claim "no bank yet" */}
                  {(wallet.bank || !wallet.stripeUnavailable) && (
                    <p className="text-xs text-white/85 mt-2">
                      🏦 {wallet.bank ? t.bankOnFile(wallet.bank) : t.noBank}
                    </p>
                  )}
                </div>
                <div className="w-full sm:w-auto flex flex-col items-stretch sm:items-end gap-1.5">
                <Tip text={t.tips[action]} className="w-full sm:w-auto">
                <button
                  onClick={() => setPayoutOpen(true)}
                  disabled={!canPayout}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-2xl bg-white text-sky-600 font-extrabold shadow-lg hover:shadow-xl hover:-translate-y-0.5 active:scale-95 transition disabled:opacity-50 disabled:hover:translate-y-0 disabled:cursor-not-allowed"
                >
                  💸 {t.payout}
                </button>
                </Tip>
                {reachable && !canPayout && wallet.pending > 0 && (
                  <p className="text-xs text-white/90 text-center sm:text-right" data-testid="wallet-clears-in">⏳ {t.clearsIn(money(wallet.pending))}</p>
                )}
                </div>
              </div>
              <div className="relative grid grid-cols-3 gap-3 mt-6">
                {[
                  { label: t.pending, value: wallet.pending, tip: t.tips.pending },
                  { label: t.onHold,  value: wallet.onHold,  tip: t.tips.onHold },
                  { label: t.earned,  value: wallet.earned,  tip: t.tips.earned },
                ].map((s) => (
                  <div key={s.label} className="rounded-2xl bg-white/15 backdrop-blur px-3 py-2.5">
                    <p className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wide leading-tight text-white/80 min-h-[2.5em] sm:min-h-0">{s.label}<InfoTip text={s.tip} /></p>
                    <p className="text-base sm:text-lg font-extrabold tabular-nums">{amountOrDash(s.value)}</p>
                  </div>
                ))}
              </div>
            </section>

            {/* Jobs */}
            <section className="bg-white rounded-3xl shadow-sm border border-slate-100 overflow-hidden">
              <div className="px-5 sm:px-6 py-4 border-b border-slate-100 flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-700 uppercase tracking-wide">{t.jobs}</h2>
                <span className="text-xs text-slate-400">{searching ? `${jobs.length} / ${wallet.jobs.length}` : wallet.jobs.length}</span>
              </div>

              {wallet.jobs.length > 0 && (
                <div className="px-5 sm:px-6 py-3 border-b border-slate-100 flex flex-col sm:flex-row gap-2" role="search">
                  <div className="relative flex-1">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-sm pointer-events-none">🔍</span>
                    <input
                      type="search" value={jobQ} onChange={(e) => setJobQ(e.target.value)}
                      placeholder={t.search} aria-label={t.search}
                      className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-sky-300 focus:bg-white transition"
                    />
                  </div>
                  <input
                    type="date" value={jobDay} onChange={(e) => setJobDay(e.target.value)} aria-label={t.dateLabel}
                    className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-sky-300 transition"
                  />
                  <select
                    value={jobStatus} onChange={(e) => setJobStatus(e.target.value)} aria-label={t.cols.status}
                    className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-sky-300 transition"
                  >
                    <option value="">{t.allStatus}</option>
                    {Object.entries(t.status).map(([v, label]) => <option key={v} value={v}>{label}</option>)}
                  </select>
                  {searching && (
                    <button type="button" onClick={clearJobSearch} className="px-3 py-2 rounded-xl text-sm font-semibold text-sky-600 hover:bg-sky-50 transition">{t.clear}</button>
                  )}
                </div>
              )}

              {wallet.jobs.length === 0 ? (
                <p className="px-6 py-10 text-sm text-slate-400 text-center">{t.jobsEmpty}</p>
              ) : jobs.length === 0 ? (
                <p className="px-6 py-10 text-sm text-slate-400 text-center" data-testid="jobs-no-match">
                  {t.noMatch}{' '}
                  <button type="button" onClick={clearJobSearch} className="text-sky-600 font-semibold hover:underline">{t.clear}</button>
                </p>
              ) : (
                <>
                  {/* Desktop table */}
                  <div className="hidden md:block overflow-auto max-h-[60vh]" data-testid="jobs-scroll">
                    <table className="w-full text-sm">
                      <thead className="sticky top-0 z-10 bg-slate-50">
                        <tr className="text-left text-[11px] uppercase tracking-wide text-slate-400 bg-slate-50/70">
                          <th className="px-6 py-3 font-semibold">{t.cols.date}</th>
                          <th className="px-3 py-3 font-semibold">{t.cols.project}</th>
                          <th className="px-3 py-3 font-semibold">{t.cols.contractor}</th>
                          <th className="px-3 py-3 font-semibold text-right">{t.cols.hours}</th>
                          <th className="px-3 py-3 font-semibold text-right">{t.cols.amount}</th>
                          <th className="px-6 py-3 font-semibold">{t.cols.status}<InfoTip text={t.tips.status} side="bottom" /></th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {jobs.map((j) => (
                          <tr key={j._id} className="hover:bg-sky-50/40 transition">
                            <td className="px-6 py-3.5 whitespace-nowrap text-slate-600">{fmtDate(j.date)}</td>
                            <td className="px-3 py-3.5 font-semibold text-slate-800">{j.project ?? t.direct}</td>
                            <td className="px-3 py-3.5 text-slate-500">{j.contractor}</td>
                            <td className="px-3 py-3.5 text-right tabular-nums text-slate-500 whitespace-nowrap">{j.hours}{t.hrs}{j.workers > 1 ? ` × ${j.workers}` : ''}</td>
                            <td className="px-3 py-3.5 text-right tabular-nums font-extrabold text-emerald-600">{money(j.amount)}</td>
                            <td className="px-6 py-3.5">
                              <span className={`inline-flex text-[11px] font-semibold px-2.5 py-1 rounded-full border whitespace-nowrap ${STATUS_STYLE[j.status]}`}>
                                {t.status[j.status]}
                              </span>
                              {partlyOwed(j) && <p className="text-[11px] text-amber-700 mt-1 whitespace-nowrap">{t.partOwed(money(j.owed))}</p>}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Mobile cards */}
                  <ul className="md:hidden divide-y divide-slate-100 overflow-y-auto max-h-[65vh]" data-testid="jobs-scroll-mobile">
                    {jobs.map((j) => (
                      <li key={j._id} className="px-5 py-4">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-800 truncate">{j.project ?? t.direct}</p>
                            <p className="text-xs text-slate-400">{fmtDate(j.date)} · {j.contractor}</p>
                          </div>
                          <p className="font-extrabold text-emerald-600 tabular-nums whitespace-nowrap">{money(j.amount)}</p>
                        </div>
                        <div className="flex items-center justify-between mt-2">
                          <p className="text-[11px] text-slate-400 tabular-nums">
                            {j.hours}{t.hrs}{j.workers > 1 ? ` × ${j.workers}` : ''}
                          </p>
                          <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${STATUS_STYLE[j.status]}`}>{t.status[j.status]}</span>
                        </div>
                        {partlyOwed(j) && <p className="text-[11px] text-amber-700 mt-1 text-right">{t.partOwed(money(j.owed))}</p>}
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </section>

            {/* Payout history */}
            {wallet.payouts.length > 0 && (
              <section className="bg-white rounded-3xl shadow-sm border border-slate-100 overflow-hidden">
                <div className="px-5 sm:px-6 py-4 border-b border-slate-100">
                  <h2 className="text-sm font-bold text-slate-700 uppercase tracking-wide">{t.history}</h2>
                </div>
                <ul className="divide-y divide-slate-100">
                  {wallet.payouts.map((p) => (
                    <li key={p.id} className="px-5 sm:px-6 py-3.5 flex items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold text-slate-700">{fmtDate(p.created)}</p>
                        {p.arrivalDate && p.status !== 'failed' && <p className="text-xs text-slate-400">{t.arrives} {fmtDate(p.arrivalDate)}</p>}
                        {p.status === 'failed' && (
                          <p className="text-xs text-red-500 max-w-[22rem]">
                            {t.poFail[p.failureCode] ?? t.poFail.other} {t.poReturned}
                          </p>
                        )}
                      </div>
                      <div className="text-right">
                        <p className="font-extrabold tabular-nums text-slate-800">{money(p.amount)}</p>
                        <p className={`text-[11px] ${p.status === 'failed' ? 'text-red-500 font-semibold' : 'text-slate-400'}`}>{t.po[p.status] ?? p.status}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </>
        )}
      </main>

      {payoutOpen && wallet && (
        <PayoutModal
          wallet={wallet}
          onClose={() => setPayoutOpen(false)}
          onPaid={() => load()}
          onVerify={() => { setPayoutOpen(false); setVerifyNow(true); window.scrollTo?.({ top: 0, behavior: 'smooth' }); }}
        />
      )}
    </div>
  );
}
