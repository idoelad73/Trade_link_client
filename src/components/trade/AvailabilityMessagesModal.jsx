import { useState, useEffect } from 'react';
import { getMessages, approveMessage } from '../../api/trade.js';
import useUIStore from '../../stores/uiStore.js';
import { toast } from '../../utils/toast.js';
import useLiveStore from '../../stores/liveStore.js';
import Intro from '../shared/Intro.jsx';
import Tip, { InfoTip } from '../shared/Tip.jsx';

const content = {
  en: {
    badge:       '📬 Availability Messages',
    title:       'Messages',
    empty:       'No messages yet.',
    loading:     'Loading messages…',
    from:        'From',
    tradeNeeded: 'Trade needed',
    workers:     (n) => (n === 1 ? 'worker' : 'workers'),
    each:        'each',
    estPay:      'You earn',
    directRequest:     'Direct request',
    directRequestHint: 'Project details appear once the contractor confirms',
    date:        'Requested Date',
    approvedDate:'Start Date',
    status:      { pending: 'Pending', approved: 'Approved ✓' },
    approve:     'Approve',
    approving:   '…',
    close:       'Close',
    approvalBadge:   '🎉 Job Approved',
    approvalTitle:   'Your application was approved!',
    approvalBy:      'Approved by',
    appliedBadge:    '📋 Your Application',
    appliedTo:       'Applied to',
    appliedDate:     'Requested Start',
    approveToast:    (company) => `✅ Availability confirmed — message sent back to ${company}`,
    approveToastDeposit: (company) => `✅ Booked — ${company} is now asked to pay the deposit`,
    approveToastRate: (company) => `✅ Sent — your hourly rate is not the one ${company} saw when they asked, so they confirm your rate before the booking is final`,
    approveFailed:   'Could not approve this request. Please try again.',
    // What an answered request is waiting for now
    nextStep: {
      confirm:   '⏳ Next step: the contractor confirms your workers.',
      deposit:   '⏳ Next step: the contractor pays the deposit. You can log your hours once it is paid.',
      no_amount: '⏳ Next step: the contractor pays the deposit. You can log your hours once it is paid.',
      booked:    '✅ Deposit paid — this job is booked.',
    },
    alreadyScheduled: 'Already scheduled for that day',
    intro:           "Job requests from contractors and updates on your applications — approve a request to confirm you're available that day.",
    tipApprove:      "Confirms you're free on this date; next you choose how many workers you're sending.",
    workersIntro:    'Choose how many of your workers will go to this job, then approve to book it.',
    tipWorkers:      "Use − and + to set the number; it can't be more than the job still needs.",
    tipConfirm:      'Books this job for the date with the chosen workers and notifies the contractor.',
  },
  es: {
    badge:       '📬 Mensajes de Disponibilidad',
    title:       'Mensajes',
    empty:       'No hay mensajes aún.',
    loading:     'Cargando mensajes…',
    from:        'De',
    tradeNeeded: 'Oficio necesario',
    workers:     (n) => (n === 1 ? 'trabajador' : 'trabajadores'),
    each:        'c/u',
    estPay:      'Ganas',
    directRequest:     'Solicitud directa',
    directRequestHint: 'Los detalles del proyecto aparecen cuando el contratista confirma',
    date:        'Fecha Solicitada',
    approvedDate:'Fecha de Inicio',
    status:      { pending: 'Pendiente', approved: 'Aprobado ✓' },
    approve:     'Aprobar',
    approving:   '…',
    close:       'Cerrar',
    approvalBadge:   '🎉 Trabajo Aprobado',
    approvalTitle:   '¡Tu solicitud fue aprobada!',
    approvalBy:      'Aprobado por',
    appliedBadge:    '📋 Tu Solicitud',
    appliedTo:       'Solicitado a',
    appliedDate:     'Inicio Solicitado',
    approveToast:    (company) => `✅ Disponibilidad confirmada — mensaje enviado a ${company}`,
    approveToastDeposit: (company) => `✅ Reservado — ahora se le pide el depósito a ${company}`,
    approveToastRate: (company) => `✅ Enviado — tu tarifa por hora no es la que ${company} vio al preguntar, así que confirma tu tarifa antes de que la reserva sea definitiva`,
    approveFailed:   'No se pudo aprobar esta solicitud. Inténtalo de nuevo.',
    nextStep: {
      confirm:   '⏳ Siguiente paso: el contratista confirma tus trabajadores.',
      deposit:   '⏳ Siguiente paso: el contratista paga el depósito. Podrás registrar tus horas cuando esté pagado.',
      no_amount: '⏳ Siguiente paso: el contratista paga el depósito. Podrás registrar tus horas cuando esté pagado.',
      booked:    '✅ Depósito pagado — este trabajo está reservado.',
    },
    alreadyScheduled: 'Ya tienes trabajo ese día',
    intro:           'Solicitudes de trabajo de contratistas y novedades de tus postulaciones — aprueba una solicitud para confirmar que estás disponible ese día.',
    tipApprove:      'Confirma que estás libre en esta fecha; luego eliges cuántos trabajadores envías.',
    workersIntro:    'Elige cuántos de tus trabajadores irán a este trabajo y luego aprueba para reservarlo.',
    tipWorkers:      'Usa − y + para fijar el número; no puede superar lo que el trabajo aún necesita.',
    tipConfirm:      'Reserva este trabajo para la fecha con los trabajadores elegidos y avisa al contratista.',
  },
};

function formatDate(dateKey) {
  return new Date(dateKey + 'T12:00:00').toLocaleDateString('en-US', {
    weekday: 'short', year: 'numeric', month: 'long', day: 'numeric',
  });
}

// asPage: render as a full page (see pages/dashboard/*Page.jsx) instead of an overlay
export default function AvailabilityMessagesModal({ onClose, onApproved, asPage = false }) {
  const lang = useUIStore((s) => s.lang);
  const t    = content[lang];

  const [messages,   setMessages]   = useState([]);
  const [loading,    setLoading]    = useState(true);
  const [approving,  setApproving]  = useState(null); // message _id being approved

  // Workers picker modal state
  const [workersModal, setWorkersModal] = useState(null); // { msg, count, error, slotsLeft }

  // Date+site combos already confirmed — used to disable other pending messages for the
  // same site on the same date. A trade can have multiple workers, so the same date at a
  // DIFFERENT site is not a conflict — only re-booking the identical site+date is blocked.
  const approvedDateSiteKeys = new Set(
    messages
      .filter((m) => m.status === 'approved' && m.type !== 'approval' && m.senderType !== 'trade')
      .filter((m) => m.requestedDate && m.site?._id)
      .map((m) => `${m.site._id}_${m.requestedDate}`)
  );

  const liveVersion = useLiveStore((s) => s.messagesVersion);   // bumps on every message change
  useEffect(() => {
    getMessages()
      .then(setMessages)
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [liveVersion]);

  const openWorkersModal = (msg) => {
    const tradeSlot = msg.site?.tradesNeeded?.find(
      (t) => t.name?.toLowerCase() === (msg.tradeName || msg.tradeNeeded || '').toLowerCase()
    );
    // How many workers the trade pro may offer (0 = no limit):
    //  - project job with a workers number  → up to that number
    //  - project job with no workers number → no limit (the server sets none either)
    //  - Quick Search (no project) request  → up to the number the contractor asked for
    // This used to fall back to 1 whenever the trade had no workers number, and
    // always for Quick Search — so the trade pro could never offer a second worker.
    const requested = parseInt(msg.workersOffered) > 0 ? parseInt(msg.workersOffered) : 0;
    const slotsLeft = msg.site
      ? (tradeSlot?.workers_no > 0 ? tradeSlot.workers_no : 0)
      : requested;
    // Job hours per worker: the project trade's hours, or the hours of a Quick Search request
    const hours = tradeSlot?.totalHours || msg.hoursPerWorker || null;
    // A Quick Search request starts at the number the contractor asked for
    const count = msg.site ? 1 : Math.max(1, requested);
    setWorkersModal({ msg, count: String(count), error: '', slotsLeft, tradeSlot, hours });
  };

  const handleApprove = async () => {
    if (!workersModal || approving) return;
    const { msg, count, slotsLeft } = workersModal;
    const w = parseInt(count);
    if (isNaN(w) || w < 1) {
      setWorkersModal((prev) => ({ ...prev, error: 'Minimum 1 worker required' }));
      return;
    }
    if (slotsLeft > 0 && w > slotsLeft) {
      setWorkersModal((prev) => ({ ...prev, error: `Only ${slotsLeft} slot(s) remaining` }));
      return;
    }
    setWorkersModal(null);
    setApproving(msg._id);
    try {
      const result = await approveMessage(msg._id, w);
      // The server says what the booking waits for now: the contractor's
      // confirmation, or (same number of workers as asked) the deposit at once
      setMessages((prev) =>
        prev.map((m) => m._id === msg._id ? { ...m, status: 'approved', nextStep: result?.nextStep ?? m.nextStep ?? null } : m)
      );
      const company = msg.contractor?.companyName || 'contractor';
      // The trade pro's rate is not the one the contractor asked at → the
      // contractor confirms the new rate first; say so, or the trade pro waits
      // for a deposit that is not being asked for yet.
      toast.success(
        result?.rateChanged ? t.approveToastRate(company)
          : result?.nextStep === 'deposit' ? t.approveToastDeposit(company) : t.approveToast(company),
        { duration: result?.rateChanged ? 9000 : 5000 },
      );
      onApproved?.(msg.requestedDate);
    } catch (err) {
      console.error(err);
      // It used to fail without a word. The server explains a missing hourly
      // rate (and what to do); anything else gets a plain "try again".
      toast.error(err?.response?.data?.code === 'no_hourly_rate' ? err.response.data.message : t.approveFailed, { duration: 9000 });
    } finally {
      setApproving(null);
    }
  };

  useEffect(() => {
    if (asPage) return;
    const h = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', h);
    return () => document.removeEventListener('keydown', h);
  }, [onClose, asPage]);

  return (
    <>
    <div
      className={asPage ? 'w-full' : 'fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm'}
      onClick={asPage ? undefined : (e) => e.target === e.currentTarget && onClose()}
    >
      <div className={asPage
        ? 'relative w-full bg-white/90 backdrop-blur-sm rounded-3xl shadow-md border border-slate-100 overflow-hidden flex flex-col'
        : 'relative w-full max-w-lg bg-white rounded-3xl shadow-2xl overflow-hidden max-h-[95dvh] sm:max-h-[90vh] flex flex-col mx-2 sm:mx-0'}>

        <div className="h-1.5 w-full bg-gradient-to-r from-amber-400 to-sky-400 flex-shrink-0" />

        {/* Header */}
        <div className="flex items-center justify-between px-5 sm:px-8 py-4 sm:py-5 border-b border-slate-100 flex-shrink-0">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1 rounded-full bg-amber-100 text-amber-700 border border-amber-200 mb-2">
              {t.badge}
            </div>
            <h2 className="text-xl font-extrabold text-slate-800">{t.title}</h2>
            <Intro tone="amber">{t.intro}</Intro>
          </div>
          {!asPage && (
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-500 hover:text-slate-700 transition text-lg"
          >×</button>
          )}
        </div>

        {/* Body */}
        <div className={`${asPage ? '' : 'overflow-y-auto '}px-4 sm:px-8 py-4 sm:py-6 flex-1`}>
          {loading ? (
            <div className="flex items-center justify-center py-16">
              <div className="w-8 h-8 border-4 border-amber-200 border-t-amber-500 rounded-full animate-spin" />
            </div>
          ) : messages.length === 0 ? (
            <div className="text-center py-16 text-slate-400">{t.empty}</div>
          ) : (
            <div className="space-y-4">
              {/* Requests still waiting for the pro's answer first; otherwise newest first */}
              {[...messages]
                .sort((a, b) => Number(b.status === 'pending' && b.type !== 'approval') - Number(a.status === 'pending' && a.type !== 'approval'))
                .map((msg) => {
                const isApproval   = msg.type === 'approval';
                const isMyApply    = msg.senderType === 'trade';
                return (
                <div key={msg._id} className={`bg-white rounded-2xl border shadow-sm overflow-hidden hover:shadow-md transition-shadow ${isApproval ? 'border-emerald-200' : isMyApply ? 'border-amber-200' : 'border-slate-100'}`}>

                  {/* Top accent bar */}
                  {isApproval && <div className="h-1 w-full bg-gradient-to-r from-emerald-400 to-teal-400" />}
                  {isMyApply  && <div className="h-1 w-full bg-gradient-to-r from-amber-400 to-orange-400" />}

                  {/* Site photo + name bar */}
                  <div className="flex items-center gap-3 px-4 pt-4 pb-3 border-b border-slate-50">
                    {(msg.site?.photo || msg.sourceSite?.photo) ? (
                      <img src={msg.site?.photo || msg.sourceSite.photo} alt={msg.site?.name || msg.sourceSite?.label || ''}
                        className="w-16 h-16 rounded-xl object-cover flex-shrink-0 border border-slate-100" />
                    ) : (
                      <div className={`w-12 h-12 rounded-xl flex items-center justify-center text-2xl flex-shrink-0 ${
                        isApproval ? 'bg-gradient-to-br from-emerald-50 to-teal-50'
                        : isMyApply ? 'bg-gradient-to-br from-amber-50 to-orange-50'
                        : 'bg-gradient-to-br from-amber-50 to-sky-50'}`}>
                        {(msg.site?.type || msg.sourceSite?.type) === 'residential' ? '🏠' : '🏢'}
                      </div>
                    )}
                    <div className="flex-1 min-w-0">
                      {isApproval && <p className="text-[10px] font-bold text-emerald-600 uppercase tracking-wide mb-0.5">{t.approvalBadge}</p>}
                      {isMyApply  && <p className="text-[10px] font-bold text-amber-600 uppercase tracking-wide mb-0.5">{t.appliedBadge}</p>}
                      <p className="font-extrabold text-slate-800 text-sm truncate">
                        {msg.site?.name || msg.sourceSite?.label || t.directRequest}
                      </p>
                      {!msg.site && msg.status === 'pending' && <p className="text-[11px] text-slate-400">{t.directRequestHint}</p>}
                      {/* The street address is only sent once the contractor has confirmed the booking */}
                      {msg.site?.address && <p className="text-xs text-slate-400 truncate">📍 {msg.site.address}</p>}
                    </div>
                    <span className={`flex-shrink-0 text-xs font-semibold px-2.5 py-1 rounded-full border whitespace-nowrap ${
                      isApproval ? 'bg-green-100 text-green-600 border-green-200'
                      : msg.status === 'approved' ? 'bg-green-100 text-green-600 border-green-200'
                      : 'bg-amber-100 text-amber-600 border-amber-200'
                    }`}>
                      {isApproval ? '✅ Approved' : t.status[msg.status]}
                    </span>
                  </div>

                  {/* My application card body */}
                  {isMyApply ? (
                    <div className="px-4 py-3 space-y-2">
                      <div className="bg-amber-50 border border-amber-100 rounded-xl px-3 py-2.5">
                        <p className="text-[10px] font-semibold text-amber-400 uppercase tracking-wide mb-0.5">{t.appliedTo}</p>
                        <p className="text-xs font-bold text-amber-700 truncate">🏗️ {msg.contractor?.companyName || '—'}</p>
                      </div>
                      {msg.requestedDate && (
                        <div className="bg-sky-50 border border-sky-100 rounded-xl px-3 py-2.5">
                          <p className="text-[10px] font-semibold text-sky-400 uppercase tracking-wide mb-0.5">{t.appliedDate}</p>
                          <p className="text-xs font-bold text-sky-700">📅 {formatDate(msg.requestedDate)}</p>
                        </div>
                      )}
                    </div>
                  ) : isApproval ? (
                    <div className="px-4 py-3 space-y-2">
                      <div className="bg-emerald-50 border border-emerald-100 rounded-xl px-3 py-2.5">
                        <p className="text-[10px] font-semibold text-emerald-500 uppercase tracking-wide mb-0.5">{t.approvalBy}</p>
                        <p className="text-xs font-bold text-emerald-700 truncate">🏗️ {msg.contractor?.companyName || '—'}</p>
                      </div>
                      {msg.requestedDate && (
                        <div className="bg-sky-50 border border-sky-100 rounded-xl px-3 py-2.5">
                          <p className="text-[10px] font-semibold text-sky-400 uppercase tracking-wide mb-0.5">{t.approvedDate}</p>
                          <p className="text-xs font-bold text-sky-700">📅 {formatDate(msg.requestedDate)}</p>
                        </div>
                      )}
                    </div>
                  ) : (
                    /* Availability request card body */
                    <div className="px-4 py-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {/* What's needed — trade, workers, hours and the pay at the pro's rate */}
                      {msg.tradeNeeded && (
                        <div className="sm:col-span-2 bg-violet-50 border border-violet-100 rounded-xl px-3 py-2.5">
                          <p className="text-[10px] font-semibold text-violet-400 uppercase tracking-wide mb-1">{t.tradeNeeded}</p>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-xs font-extrabold text-violet-700 bg-white border border-violet-200 px-2 py-0.5 rounded-lg">🔧 {msg.tradeNeeded}</span>
                            <span className="text-xs font-semibold text-slate-600 bg-white border border-slate-200 px-2 py-0.5 rounded-lg">👷 {msg.workersOffered ?? 1} {t.workers(msg.workersOffered ?? 1)}</span>
                            {msg.hoursPerWorker > 0 && (
                              <span className="text-xs font-semibold text-slate-600 bg-white border border-slate-200 px-2 py-0.5 rounded-lg">⏱ {msg.hoursPerWorker}h {t.each}</span>
                            )}
                            {msg.estimatedPay > 0 && (
                              <span className="text-xs font-extrabold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-lg">💰 {t.estPay} ${msg.estimatedPay.toLocaleString('en-US', { maximumFractionDigits: 2 })}</span>
                            )}
                          </div>
                        </div>
                      )}
                      <div className="bg-sky-50 border border-sky-100 rounded-xl px-3 py-2.5">
                        <p className="text-[10px] font-semibold text-sky-400 uppercase tracking-wide mb-0.5">{t.date}</p>
                        <p className="text-xs font-bold text-sky-700">📅 {msg.requestedDate ? formatDate(msg.requestedDate) : '—'}</p>
                      </div>
                      <div className="bg-slate-50 border border-slate-100 rounded-xl px-3 py-2.5">
                        <p className="text-[10px] font-semibold text-slate-400 uppercase tracking-wide mb-0.5">{t.from}</p>
                        <p className="text-xs font-bold text-slate-700 truncate">🏗️ {msg.contractor?.companyName || '—'}</p>
                      </div>
                      {msg.site?.tradesNeeded?.length > 0 && (
                        <div className="col-span-2">
                          <div className="flex flex-wrap gap-1.5">
                            {msg.site.tradesNeeded.map((tr) => (
                              <span key={tr.name} className={`text-xs font-semibold px-2 py-0.5 rounded-lg border ${tr.assigned ? 'bg-orange-50 text-orange-600 border-orange-200' : 'bg-sky-50 text-sky-600 border-sky-200'}`}>
                                {tr.assigned && '✓ '}{tr.name}
                                {tr.budgetType === 'amount' && tr.maxAmount && <span className="ml-1 text-emerald-600">${tr.maxAmount}</span>}
                                {tr.budgetType === 'hours' && tr.totalHours && <span className="ml-1 text-violet-600">{tr.totalHours}h</span>}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* What this booking is waiting for — the trade pro used to see
                      only "Approved" and never knew why nothing happened next */}
                  {msg.nextStep && t.nextStep[msg.nextStep] && (
                    <p data-testid="next-step" className={`mx-4 mb-3 rounded-xl border px-3 py-2 text-xs font-semibold ${
                      msg.nextStep === 'booked' ? 'bg-emerald-50 border-emerald-200 text-emerald-700' : 'bg-amber-50 border-amber-200 text-amber-700'
                    }`}>
                      {t.nextStep[msg.nextStep]}
                    </p>
                  )}

                  {!isApproval && !isMyApply && msg.status === 'pending' && (() => {
                    const dateConflict = msg.requestedDate && msg.site?._id &&
                      approvedDateSiteKeys.has(`${msg.site._id}_${msg.requestedDate}`);
                    return (
                      <div className="px-4 pb-4">
                        {dateConflict ? (
                          <div className="w-full py-2 rounded-xl text-xs font-bold text-center text-slate-400 bg-slate-100 border border-slate-200">
                            📅 {t.alreadyScheduled}
                          </div>
                        ) : (
                          <Tip text={t.tipApprove} block>
                          <button
                            onClick={() => openWorkersModal(msg)}
                            disabled={!!approving}
                            className="w-full py-2 rounded-xl text-xs font-bold text-white bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-600 hover:to-teal-600 disabled:opacity-60 disabled:cursor-not-allowed transition shadow-sm"
                          >
                            {approving === msg._id ? t.approving : t.approve}
                          </button>
                          </Tip>
                        )}
                      </div>
                    );
                  })()}

                  <p className="px-4 pb-3 text-[10px] text-slate-300">
                    {new Date(msg.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                  </p>
                </div>
                );
              })}
            </div>
          )}
        </div>

        {!asPage && (
        <div className="px-4 sm:px-8 py-4 sm:py-5 border-t border-slate-100 flex-shrink-0">
          <button
            onClick={onClose}
            className="w-full py-3 rounded-2xl border border-slate-200 text-slate-500 hover:bg-slate-50 font-medium text-sm transition"
          >
            {t.close}
          </button>
        </div>
        )}
      </div>
    </div>

    {/* ── Workers picker mini-modal ───────────────────────────────────── */}
    {workersModal && (
      <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/40 backdrop-blur-[2px]">
        <div className="w-full max-w-xs bg-white rounded-2xl shadow-2xl overflow-hidden border border-slate-100">
          <div className="h-1 w-full bg-gradient-to-r from-emerald-400 to-teal-400" />

          <div className="px-6 pt-6 pb-2 text-center">
            <div className="w-12 h-12 rounded-2xl bg-emerald-50 border border-emerald-100 flex items-center justify-center text-2xl mx-auto mb-3">👷</div>
            <h3 className="text-base font-extrabold text-slate-800 mb-1">How many workers?<InfoTip text={t.tipWorkers} side="bottom" /></h3>
            <Intro className="!mt-0 mb-2">{t.workersIntro}</Intro>
            <p className="text-xs text-slate-400 mb-3">
              {(workersModal.msg.tradeName || workersModal.msg.tradeNeeded) && <span className="font-semibold text-slate-600">{workersModal.msg.tradeName || workersModal.msg.tradeNeeded}</span>}
              {workersModal.hours ? ` · ${workersModal.hours}h per worker` : ''}
            </p>

            {/* Site name — a Quick Search request has no project yet */}
            <div className="bg-slate-50 border border-slate-100 rounded-xl px-3 py-2 mb-4">
              <p className="text-xs font-semibold text-slate-600 truncate">🏗️ {workersModal.msg.site?.name || workersModal.msg.sourceSite?.label || t.directRequest}</p>
              <p className="text-xs text-slate-400">📅 {workersModal.msg.requestedDate ? formatDate(workersModal.msg.requestedDate) : '—'}</p>
            </div>

            {/* Full job scope: workers × hours */}
            {workersModal.slotsLeft > 0 && (
              <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 mb-4 text-left space-y-1">
                <p className="text-[10px] font-bold text-amber-500 uppercase tracking-wide">Job Scope</p>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-sm font-extrabold text-amber-700">
                    👷 {workersModal.slotsLeft} worker{workersModal.slotsLeft !== 1 ? 's' : ''} needed
                  </span>
                  {workersModal.hours && (
                    <>
                      <span className="text-slate-300 text-xs">×</span>
                      <span className="text-sm font-extrabold text-violet-700">
                        {workersModal.hours}h each
                      </span>
                      <span className="text-slate-300 text-xs">=</span>
                      <span className="text-sm font-extrabold text-emerald-700">
                        {workersModal.slotsLeft * workersModal.hours}h total
                      </span>
                    </>
                  )}
                </div>
              </div>
            )}

            {/* Number input */}
            <div className="flex items-center gap-3 mb-2">
              <button
                type="button"
                onClick={() => setWorkersModal((prev) => ({ ...prev, count: String(Math.max(1, parseInt(prev.count) - 1 || 1)), error: '' }))}
                className="w-11 h-11 flex-shrink-0 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-lg transition active:scale-95"
              >−</button>
              <input
                type="number"
                min="1"
                max={workersModal.slotsLeft > 0 ? workersModal.slotsLeft : undefined}
                value={workersModal.count}
                onChange={(e) => setWorkersModal((prev) => ({ ...prev, count: e.target.value, error: '' }))}
                className="flex-1 text-center text-xl font-extrabold text-slate-800 border-2 border-slate-200 focus:border-emerald-400 rounded-xl py-2 outline-none transition"
              />
              <button
                type="button"
                onClick={() => setWorkersModal((prev) => {
                  const next = (parseInt(prev.count) || 1) + 1;
                  if (prev.slotsLeft > 0 && next > prev.slotsLeft) return prev;
                  return { ...prev, count: String(next), error: '' };
                })}
                className="w-11 h-11 flex-shrink-0 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-lg transition active:scale-95"
              >+</button>
            </div>

            {workersModal.error && (
              <p className="text-xs text-red-500 font-semibold mb-2">{workersModal.error}</p>
            )}

            {/* Total hours preview */}
            {workersModal.hours && parseInt(workersModal.count) > 0 && (
              <p className="text-xs text-violet-600 font-semibold mb-2">
                Total: {workersModal.hours} h × {parseInt(workersModal.count) || 1} workers = {workersModal.hours * (parseInt(workersModal.count) || 1)} h
              </p>
            )}
          </div>

          <div className="px-6 pb-6 flex gap-2 mt-2">
            <Tip text={t.tipConfirm} className="flex-1">
            <button
              onClick={handleApprove}
              className="flex-1 font-bold py-2.5 rounded-xl text-sm shadow transition-all active:scale-[0.98] bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 text-white shadow-emerald-200"
            >
              ✓ Approve
            </button>
            </Tip>
            <button
              onClick={() => setWorkersModal(null)}
              className="px-5 py-2.5 rounded-xl border border-slate-200 text-slate-500 hover:bg-slate-50 font-medium text-sm transition"
            >
              Cancel
            </button>
          </div>
        </div>
      </div>
    )}
    </>
  );
}
