import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import Swal from 'sweetalert2';
import useUIStore from '../../stores/uiStore.js';
import { getPaymentApprovals, updatePaymentApproval } from '../../api/contractor.js';
import { toast } from '../../utils/toast.js';
import StripePaymentModal from '../../components/contractor/StripePaymentModal.jsx';
import useLiveStore from '../../stores/liveStore.js';
import Intro from '../../components/shared/Intro.jsx';
import Tip, { InfoTip } from '../../components/shared/Tip.jsx';

// ── i18n ──────────────────────────────────────────────────────────────────────
const content = {
  en: {
    back:       '← Back to Projects',
    title:      'Payment Approvals',
    subtitle:   (n) => `${n} work log${n !== 1 ? 's' : ''} submitted`,
    tabs:       { all: 'All', pending: 'Pending', approved: 'Approved', rejected: 'Rejected' },
    col:        { trade: 'Trade Professional', profession: 'Trade', date: 'Date', hours: 'Actual Hours', sum: 'Order Total', status: 'Status', actions: 'Action' },
    status:     { pending: 'Pending', approved: 'Approved', rejected: 'Rejected' },
    btn:        { approve: 'Approve', reject: 'Reject' },
    empty:      'No payment orders found.',
    loading:    'Loading…',
    error:      'Failed to load. Please try again.',
    hourSuffix: 'hr',
    noRate:     'No rate set',
    pending0:   'No pending approvals',
    // SweetAlert2 confirm modal
    confirmTitle:  (name, profession) => `Approve order for ${name}?`,
    confirmText:   (profession, sum) => `${profession} · Total: $${sum}`,
    confirmYes:    '✅ Yes, Approve & Release',
    confirmNo:     'Cancel',
    piError:       'Could not start payment. Please try again.',
    paySuccess:    'Payment completed successfully! 🎉',
    intro:         'Hours your trade pros logged for finished work — check each one, then approve to pay them or reject it.',
    backTip:       'Returns to your projects dashboard.',
    tabsTip:       'Use the tabs below to show all work logs or only the ones waiting for your decision.',
    approveTip:    'Asks you to confirm, then pays the pro: from your deposit hold when there is one, and from your card for the rest.',
    rejectTip:     'Declines these hours right away; nothing is paid for this log.',
    confirmIntro:  'Confirming releases this amount to the trade pro’s wallet.',
    fromDeposit:   '💳 Charged from deposit hold',
    fromCard:      '💳 Charged to your card',
    amountChanged: (sum) => `The amount for these hours has changed${sum != null ? ` — it is now $${Number(sum).toFixed(2)}` : ''}. Nothing was approved. Please check the new total and approve again.`,
    paidKept:      'Your payment went through, but the approval could not be completed. Press Approve again — your card will NOT be charged a second time.',
    alreadyDone:   'This request was already handled. The list has been refreshed.',
    depositBack:   (sum) => `$${Number(sum).toFixed(2)} of your deposit was not needed and goes back to your card.`,
    rejectError:   'Could not reject these hours. Please try again.',
  },
  es: {
    back:       '← Volver a Proyectos',
    title:      'Aprobaciones de Pago',
    subtitle:   (n) => `${n} registro${n !== 1 ? 's' : ''} enviado${n !== 1 ? 's' : ''}`,
    tabs:       { all: 'Todos', pending: 'Pendientes', approved: 'Aprobados', rejected: 'Rechazados' },
    col:        { trade: 'Profesional', profession: 'Oficio', date: 'Fecha', hours: 'Horas Reales', sum: 'Total', status: 'Estado', actions: 'Acción' },
    status:     { pending: 'Pendiente', approved: 'Aprobado', rejected: 'Rechazado' },
    btn:        { approve: 'Aprobar', reject: 'Rechazar' },
    empty:      'No hay órdenes de pago.',
    loading:    'Cargando…',
    error:      'Error al cargar. Inténtalo de nuevo.',
    hourSuffix: 'hr',
    noRate:     'Sin tarifa',
    pending0:   'Sin aprobaciones pendientes',
    confirmTitle:  (name) => `¿Aprobar orden para ${name}?`,
    confirmText:   (profession, sum) => `${profession} · Total: $${sum}`,
    confirmYes:    '✅ Sí, Aprobar y Liberar',
    confirmNo:     'Cancelar',
    piError:       'No se pudo iniciar el pago. Inténtalo de nuevo.',
    paySuccess:    '¡Pago completado con éxito! 🎉',
    intro:         'Horas que tus profesionales registraron por trabajo terminado: revisa cada una y apruébala para pagarles o recházala.',
    backTip:       'Vuelve al panel de tus proyectos.',
    tabsTip:       'Usa las pestañas de abajo para ver todos los registros o solo los que esperan tu decisión.',
    approveTip:    'Te pide confirmar y luego paga al profesional: desde tu depósito retenido si existe, y desde tu tarjeta por el resto.',
    rejectTip:     'Rechaza estas horas de inmediato; no se paga nada por este registro.',
    confirmIntro:  'Al confirmar, este monto se libera a la billetera del profesional.',
    fromDeposit:   '💳 Se cobra del depósito retenido',
    fromCard:      '💳 Se cobra a tu tarjeta',
    amountChanged: (sum) => `El monto de estas horas ha cambiado${sum != null ? `: ahora es $${Number(sum).toFixed(2)}` : ''}. No se aprobó nada. Revisa el nuevo total y aprueba de nuevo.`,
    paidKept:      'Tu pago se realizó, pero la aprobación no pudo completarse. Pulsa Aprobar otra vez: NO se cobrará tu tarjeta por segunda vez.',
    alreadyDone:   'Esta solicitud ya fue procesada. La lista se ha actualizado.',
    depositBack:   (sum) => `$${Number(sum).toFixed(2)} de tu depósito no fueron necesarios y vuelven a tu tarjeta.`,
    rejectError:   'No se pudieron rechazar estas horas. Inténtalo de nuevo.',
  },
};

// ── Status badge ──────────────────────────────────────────────────────────────
function StatusBadge({ status, t }) {
  const cfg = {
    pending:  'bg-amber-100  text-amber-700  border-amber-300',
    approved: 'bg-emerald-100 text-emerald-700 border-emerald-300',
    rejected: 'bg-red-100   text-red-700    border-red-300',
  };
  const icon = { pending: '🕐', approved: '✅', rejected: '❌' };
  return (
    <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${cfg[status] ?? cfg.pending}`}>
      {icon[status]} {t.status[status] ?? status}
    </span>
  );
}

// ── Single order row ──────────────────────────────────────────────────────────
// `busy` — what is running on THIS row right now: 'approve', 'reject' or null.
// While anything runs, both buttons of the row are off; other rows are not
// affected (and cannot switch this row's buttons back on).
function OrderRow({ order, t, onApprove, onReject, busy }) {
  const approving = busy === 'approve';
  const loading   = busy === 'reject';

  const handleReject = () => { if (!busy) onReject(order._id); };

  const pro    = order.trade_id;
  const site   = order.site_id;
  const canAct = order.status === 'pending';

  return (
    <div className="bg-white rounded-2xl border border-slate-100 shadow-sm px-4 sm:px-6 py-4 transition hover:shadow-md
      flex flex-col gap-3
      sm:grid sm:items-center sm:gap-4"
      style={{ gridTemplateColumns: '1fr 100px 130px 170px auto' }}
    >

      {/* Trade professional info */}
      <div className="flex items-center gap-3 min-w-0">
        {pro?.photo
          ? <img src={pro.photo} alt={pro?.fullName} className="w-10 h-10 rounded-xl object-cover object-top border border-slate-100 flex-shrink-0" />
          : <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-violet-100 to-sky-100 flex items-center justify-center text-lg flex-shrink-0">🔧</div>
        }
        <div className="min-w-0">
          <p className="text-sm font-extrabold text-slate-800 truncate">{pro?.fullName ?? '—'}</p>
          <p className="text-xs text-slate-500 truncate">{pro?.professionality ?? '—'}</p>
          {site?.name && <p className="text-[11px] text-slate-400 truncate">🏗️ {site.name}</p>}
        </div>
      </div>

      {/* Date */}
      <div className="flex flex-col items-center text-center">
        <span className="text-[10px] font-bold uppercase tracking-wide text-slate-400 mb-0.5">{t.col.date}</span>
        <span className="text-xs font-semibold text-slate-700">{order.date}</span>
      </div>

      {/* Actual hours */}
      <div className="flex flex-col items-center text-center">
        <span className="text-[10px] font-bold uppercase tracking-wide text-slate-400 mb-0.5">{t.col.hours}</span>
        <span className="text-sm font-extrabold text-violet-600">
          {order.actual_hours}
          <span className="text-xs font-normal text-slate-400 ml-0.5">{t.hourSuffix}</span>
        </span>
        {/* Show original submitted hours when min was enforced */}
        {order.min_hours > 0 && order.submitted_hours != null && order.submitted_hours < order.min_hours && (
          <span className="text-[10px] text-amber-500 font-semibold mt-0.5 leading-tight text-center">
            ⚠️ min {order.min_hours}h enforced
          </span>
        )}
      </div>

      {/* Order sum */}
      <div className="flex flex-col items-center text-center">
        <span className="text-[10px] font-bold uppercase tracking-wide text-slate-400 mb-0.5">{t.col.sum}</span>
        {order.order_sum > 0 ? (
          <>
            <span className="text-sm font-extrabold text-emerald-600">${order.order_sum.toFixed(2)}</span>
            {order.hourly_rate > 0 && (
              <span className="text-[12px] text-slate-400 mt-0.5 text-center leading-tight">
                {(order.workers_no ?? 1) > 1
                  ? `${order.workers_no}w × ${order.actual_hours}h × $${order.hourly_rate}/hr`
                  : `${order.actual_hours}h × $${order.hourly_rate}/hr`}
              </span>
            )}
          </>
        ) : (
          <span className="text-xs text-slate-400">{t.noRate}</span>
        )}
      </div>

      {/* Status + action buttons */}
      <div className="flex items-center gap-2 flex-shrink-0">
        <StatusBadge status={order.status} t={t} />

        {canAct ? (
          <>
            <Tip text={t.approveTip}>
            <button
              onClick={() => { if (!busy) onApprove(order); }}
              disabled={!!busy}
              className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-white text-xs font-bold shadow shadow-emerald-200 transition-all active:scale-95"
            >
              {approving
                ? <span className="w-3 h-3 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                : '✅'}
              {t.btn.approve}
            </button>
            </Tip>
            <Tip text={t.rejectTip}>
            <button
              onClick={handleReject}
              disabled={!!busy}
              className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-red-500 hover:bg-red-400 disabled:opacity-50 text-white text-xs font-bold shadow shadow-red-200 transition-all active:scale-95"
            >
              {loading
                ? <span className="w-3 h-3 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                : '❌'}
              {t.btn.reject}
            </button>
            </Tip>
          </>
        ) : null}
      </div>
    </div>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────
export default function PaymentApprovalsPage() {
  const navigate = useNavigate();
  const lang     = useUIStore((s) => s.lang);
  const t        = content[lang];

  const [orders,    setOrders]    = useState([]);
  const [loading,   setLoading]   = useState(true);
  const [error,     setError]     = useState('');
  const [tab,       setTab]       = useState('all');

  // What is running, per order: { [orderId]: 'approve' | 'reject' }. It used to
  // be ONE id for the whole page — starting on a second order switched the
  // first order's Approve button back on while its payment was still running.
  const [busy, setBusy] = useState({});
  const busyRef = useRef({});          // same thing, readable at once (double clicks)
  const begin = (id, what) => {
    if (busyRef.current[id]) return false;
    busyRef.current = { ...busyRef.current, [id]: what };
    setBusy(busyRef.current);
    return true;
  };
  const end = (id) => {
    const { [id]: _done, ...rest } = busyRef.current;
    busyRef.current = rest;
    setBusy(rest);
  };

  // Extra payments the contractor has PAID in the popup, per order. Kept until
  // the approval really goes through, and sent again with every new attempt —
  // a failed follow-up call must never lead to a second charge. (The server
  // remembers the payment too, so this also holds after a page reload.)
  const paidRef = useRef(new Map());

  const [overageModal, setOverageModal] = useState(null);  // { clientSecret, overageAmount, piId, order }

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const data = await getPaymentApprovals();
      setOrders(data ?? []);
    } catch {
      setError(t.error);
    } finally {
      setLoading(false);
    }
  };

  const liveVersion = useLiveStore((s) => s.messagesVersion);   // bumps on every message change
  useEffect(() => { load(); }, [liveVersion]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Reject (no SweetAlert2 — quick action) ────────────────────────────────
  const handleReject = async (orderId) => {
    if (!begin(orderId, 'reject')) return;
    try {
      await updatePaymentApproval(orderId, 'rejected');
      paidRef.current.delete(orderId);
      setOrders((prev) => prev.filter((o) => o._id !== orderId));
    } catch (err) {
      const data = err.response?.data ?? {};
      if (err.response?.status === 404) { toast.info(t.alreadyDone); await load(); }
      else toast.error(data.code && data.message ? data.message : t.rejectError);
    } finally {
      end(orderId);
    }
  };

  // ── One approval attempt (after the confirm popup, or after paying) ─────────
  const sendApproval = async (order, paidPiId = null) => {
    try {
      // expectedSum: the total shown on this page. If it changed meanwhile the
      // server approves nothing and sends the new total back.
      const res = await updatePaymentApproval(order._id, 'approved', paidPiId, { expectedSum: order.order_sum });
      paidRef.current.delete(order._id);
      setOrders((prev) => prev.filter((o) => o._id !== order._id));
      toast.success(t.paySuccess, { duration: 5000 });
      if (res?.depositReturned > 0) toast.info(t.depositBack(res.depositReturned), { duration: 7000 });
      // Approval succeeded but the payout or receipt email may not have — the
      // server reports those instead of failing the whole request silently.
      (res?.warnings ?? []).forEach((w) => toast.warning(w.message, { duration: 9000 }));
    } catch (err) {
      const status = err.response?.status;
      const data   = err.response?.data ?? {};

      // 402 = hours exceeded deposit → need extra payment from contractor
      if (status === 402 && data.needsOverage) {
        const { clientSecret, overageAmount, piId, reason } = data;
        setOverageModal({ clientSecret, overageAmount, piId, order, reason });
        return;
      }
      // The server could not confirm the payment we sent — it is not usable
      if (status === 402 && data.code === 'payment_not_verified') {
        paidRef.current.delete(order._id);
        toast.error(data.message || t.piError, { duration: 7000 });
        return;
      }
      // The total changed since this page was loaded: show the new one
      if (status === 409 && data.code === 'amount_changed') {
        toast.warning(t.amountChanged(data.order_sum), { duration: 9000 });
        await load();
        return;
      }
      // Approved or rejected somewhere else (another tab) in the meantime
      if (status === 404) {
        toast.info(t.alreadyDone);
        await load();
        return;
      }
      // "Nothing was approved — try again" answers that explain themselves
      // (already being processed, payment still processing, deposit not charged)
      if (data.code && data.message) {
        toast.error(data.message, { duration: 7000 });
        return;
      }
      // Anything else (network, server error). When the contractor has already
      // paid, say clearly that the payment is safe.
      toast.error(paidPiId ? t.paidKept : t.piError, paidPiId ? { duration: 9000 } : {});
    }
  };

  // ── Approve → SweetAlert2 confirm → server captures deposit + transfers ─────
  const handleApprove = async (order) => {
    const pro = order.trade_id;

    const workers       = order.workers_no ?? 1;
    const breakdownLine = order.hourly_rate > 0
      ? (workers > 1
          ? `${workers} workers × ${order.actual_hours}h × $${order.hourly_rate}/hr`
          : `${order.actual_hours}h × $${order.hourly_rate}/hr`)
      : `${order.actual_hours} hrs`;

    // What the deposit can still pay towards THIS job (older servers: the deposit)
    const depositHeld = order.deposit_remaining ?? order.min_deposit ?? 0;
    const overageAmt  = parseFloat((order.order_sum - depositHeld).toFixed(2));
    // An extra amount under $0.50 is not charged (card minimum)
    const depositLine = (depositHeld > 0 && overageAmt >= 0.5)
      ? `<div style="margin-top:10px;background:#faf5ff;border:1px solid #e9d5ff;border-radius:10px;padding:8px 12px;text-align:left;">
           <p style="font-size:11px;color:#7c3aed;margin:0 0 4px;font-weight:700;">💳 Deposit summary</p>
           <p style="font-size:11px;color:#64748b;margin:0 0 2px;">Deposit held: <b style="color:#7c3aed;">$${depositHeld.toFixed(2)}</b></p>
           <p style="font-size:11px;color:#64748b;margin:0 0 2px;">Actual total: <b style="color:#10b981;">$${order.order_sum.toFixed(2)}</b></p>
           <p style="font-size:11px;color:#ef4444;margin:0;font-weight:700;">+$${overageAmt.toFixed(2)} above deposit — extra charge required</p>
         </div>`
      : `<p style="font-size:11px;color:#7c3aed;margin-top:6px;font-weight:600;">${depositHeld > 0 ? t.fromDeposit : t.fromCard}</p>`;

    const { isConfirmed } = await Swal.fire({
      title:              t.confirmTitle(pro?.fullName ?? ''),
      html: `
        <p style="font-size:12px;color:#64748b;margin:0 0 6px;">${t.confirmIntro}</p>
        <p style="font-size:14px;color:#475569;margin-top:4px;">
          ${pro?.professionality ?? ''}
        </p>
        <p style="font-size:22px;font-weight:800;color:#10b981;margin-top:12px;">
          $${order.order_sum?.toFixed(2) ?? '0.00'}
        </p>
        <p style="font-size:11px;color:#64748b;margin-top:4px;font-weight:600;">
          ${breakdownLine}
        </p>
        <p style="font-size:11px;color:#94a3b8;margin-top:2px;">${order.date}</p>
        ${depositLine}
      `,
      icon:               'question',
      showCancelButton:   true,
      confirmButtonText:  t.confirmYes,
      cancelButtonText:   t.confirmNo,
      confirmButtonColor: '#10b981',
      cancelButtonColor:  '#94a3b8',
      reverseButtons:     true,
      customClass: {
        popup:   'rounded-3xl',
        title:   'text-base font-extrabold text-slate-800',
        actions: 'gap-2',
      },
    });

    if (!isConfirmed) return;

    if (!begin(order._id, 'approve')) return;
    try {
      // A payment already made for this order in an earlier attempt goes along
      await sendApproval(order, paidRef.current.get(order._id) ?? null);
    } finally {
      end(order._id);
    }
  };

  // Called after contractor pays the overage via Stripe modal
  const handleOverageSuccess = async (paymentIntent) => {
    const { order } = overageModal;
    // Remembered BEFORE anything else: whatever happens to the call below, the
    // next attempt presents this payment instead of asking for a new one.
    if (paymentIntent?.id) paidRef.current.set(order._id, paymentIntent.id);
    setOverageModal(null);
    if (!begin(order._id, 'approve')) return;
    try {
      await sendApproval(order, paymentIntent?.id ?? paidRef.current.get(order._id) ?? null);
    } finally {
      end(order._id);
    }
  };

  // ── Filter tabs ───────────────────────────────────────────────────────────
  const filtered = tab === 'all' ? orders : orders.filter((o) => o.status === tab);

  const counts = {
    all:     orders.length,
    pending: orders.length,
  };

  const TAB_KEYS = ['all', 'pending'];
  const TAB_COLORS = {
    all:     'text-slate-600 border-slate-400',
    pending: 'text-amber-600 border-amber-400',
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-sky-50 via-slate-50 to-emerald-50 font-sans text-slate-800">

      {/* Sticky header */}
      <div className="sticky top-0 z-40 bg-white/90 backdrop-blur-md border-b border-slate-100 shadow-sm">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-3 flex items-center gap-4">
          <Tip text={t.backTip} side="bottom" className="flex-shrink-0">
          <button
            onClick={() => navigate('/dashboard/contractor')}
            className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-emerald-600 bg-slate-100 hover:bg-emerald-50 px-3 py-1.5 rounded-xl transition flex-shrink-0"
          >
            {t.back}
          </button>
          </Tip>
          <div className="flex-1 min-w-0">
            <h1 className="text-base sm:text-lg font-extrabold text-slate-800 leading-none flex items-center gap-2">
              <span className="text-emerald-500 text-xl">💲</span>
              {t.title}
              {counts.pending > 0 && (
                <span className="ml-1 min-w-[22px] h-[22px] px-1.5 rounded-full bg-emerald-500 text-white text-[11px] font-extrabold flex items-center justify-center shadow-sm">
                  {counts.pending > 99 ? '99+' : counts.pending}
                </span>
              )}
            </h1>
            {!loading && <p className="text-[11px] text-slate-400 mt-0.5">{t.subtitle(orders.length)}<InfoTip text={t.tabsTip} side="bottom" /></p>}
            <Intro tone="emerald">{t.intro}</Intro>
          </div>
        </div>

        {/* Filter tabs */}
        <div className="max-w-5xl mx-auto px-4 sm:px-6 pb-0 flex items-center gap-1 overflow-x-auto scrollbar-none">
          {TAB_KEYS.map((key) => (
            <button
              key={key}
              onClick={() => setTab(key)}
              className={`flex items-center gap-1 px-3 sm:px-4 py-2.5 text-xs sm:text-sm font-semibold border-b-2 transition-all flex-shrink-0 capitalize ${
                tab === key
                  ? `${TAB_COLORS[key]} bg-transparent`
                  : 'border-transparent text-slate-400 hover:text-slate-600'
              }`}
            >
              {t.tabs[key]}
              {counts[key] > 0 && (
                <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${
                  key === 'pending'  ? 'bg-amber-100   text-amber-600'   :
                  key === 'approved' ? 'bg-emerald-100 text-emerald-600' :
                  key === 'rejected' ? 'bg-red-100     text-red-600'     :
                  'bg-slate-100 text-slate-500'
                }`}>
                  {counts[key]}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>

      {/* Content */}
      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-3">

        {loading && (
          <div className="flex items-center justify-center py-24">
            <div className="w-10 h-10 border-4 border-emerald-200 border-t-emerald-500 rounded-full animate-spin" />
          </div>
        )}

        {!loading && error && (
          <div className="bg-red-50 border border-red-200 rounded-2xl px-5 py-4 text-sm text-red-600 font-medium text-center">
            {error}
            <button onClick={load} className="ml-3 text-red-500 underline hover:text-red-700 text-xs font-bold">Retry</button>
          </div>
        )}

        {!loading && !error && filtered.length === 0 && (
          <div className="text-center py-20">
            <div className="text-5xl mb-4">💲</div>
            <p className="text-slate-500 text-sm font-medium">{tab === 'pending' ? t.pending0 : t.empty}</p>
          </div>
        )}

        {!loading && !error && filtered.map((order) => (
          <OrderRow
            key={order._id}
            order={order}
            t={t}
            onApprove={handleApprove}
            onReject={handleReject}
            // the row also stays locked while its payment popup is open
            busy={busy[order._id] ?? (overageModal?.order?._id === order._id ? 'approve' : null)}
          />
        ))}

      </main>

      {/* Payment modal — work exceeds the held deposit, or the deposit hold expired */}
      {overageModal && (
        <StripePaymentModal
          clientSecret={overageModal.clientSecret}
          amount={overageModal.overageAmount}
          // 'deposit_expired': the card hold lapsed (~7 days), so the full amount is charged now
          tradeName={overageModal.reason === 'deposit_expired'
            ? `Deposit expired — ${overageModal.order.trade_id?.professionality ?? 'Trade'}`
            : `Extra charge — ${overageModal.order.trade_id?.professionality ?? 'Trade'}`}
          orderId={overageModal.order._id}
          isDeposit={false}
          onSuccess={handleOverageSuccess}
          onClose={() => setOverageModal(null)}
        />
      )}
    </div>
  );
}
