import { useState, useEffect } from 'react';
import { getApplications, getSiteDepositSummary, approveApplication, approveWorkerOffer, approveReschedule, declineReschedule } from '../../api/contractor.js';
import useUIStore from '../../stores/uiStore.js';
import { toast } from '../../utils/toast.js';
import DepositSummaryModal from './DepositSummaryModal.jsx';
import useLiveStore from '../../stores/liveStore.js';
import Intro from '../shared/Intro.jsx';
import Tip from '../shared/Tip.jsx';

const content = {
  en: {
    badge:       '📬 Job Applications',
    title:       'Trade Applications',
    empty:       'No applications yet.',
    loading:     'Loading applications…',
    from:        'Applicant',
    site:        'Project',
    rate:        'Rate',
    status:        { pending: 'Pending', accepted: 'Accepted ✓' },
    approve:       '✓ Approve',
    approving:     '…',
    close:         'Close',
    applied:        'Applied',
    proposedDate:   'Proposed date',
    approvedToast:   (name) => `✅ Approval sent to ${name}`,
    alreadyAssigned: 'That trade already booked for that date',
    intro:           'Trade pros who applied to your projects, offered workers or asked to move a date — review each one and approve or decline.',
    approveTip:      'Books this pro for the proposed date on your project.',
    approveOfferTip: 'Confirms these workers for the date; a direct request then asks for the refundable deposit.',
    depositDue:      (amount) => `Deposit of $${Number(amount).toFixed(2)} not paid yet — the booking is not final until it is.`,
    payDeposit:      'Pay deposit',
    payDepositTip:   'Opens the payment window for this booking\'s refundable deposit.',
    depositPaid:     '✓ Deposit paid — booked',
    rateChanged:     (name, from, to) => `The hourly rate changed since you sent the request: ${name} charged $${from}/hr then and charges $${to}/hr now. Approving accepts the new rate.`,
    rateSet:         (name, to) => `${name} had no hourly rate when you sent the request. Their rate is now $${to}/hr. Approving accepts this rate.`,
    approveResTip:   'Moves this job to the new date the pro asked for.',
    declineResTip:   'Keeps the original date and tells the pro the change was declined.',
  },
  es: {
    badge:       '📬 Solicitudes de Trabajo',
    title:       'Solicitudes de Profesionales',
    empty:       'No hay solicitudes aún.',
    loading:     'Cargando solicitudes…',
    from:        'Solicitante',
    site:        'Proyecto',
    rate:        'Tarifa',
    status:        { pending: 'Pendiente', accepted: 'Aceptado ✓' },
    approve:       '✓ Aprobar',
    approving:     '…',
    close:         'Cerrar',
    applied:        'Aplicó',
    proposedDate:   'Fecha propuesta',
    approvedToast:   (name) => `✅ Aprobación enviada a ${name}`,
    alreadyAssigned: 'Ese profesional ya está reservado para esa fecha',
    intro:           'Profesionales que se postularon a tus proyectos, ofrecieron trabajadores o pidieron cambiar una fecha: revisa cada uno y apruébalo o recházalo.',
    approveTip:      'Reserva a este profesional para la fecha propuesta en tu proyecto.',
    approveOfferTip: 'Confirma estos trabajadores para la fecha; en una solicitud directa luego se pide el depósito reembolsable.',
    depositDue:      (amount) => `Depósito de $${Number(amount).toFixed(2)} sin pagar — la reserva no es definitiva hasta pagarlo.`,
    payDeposit:      'Pagar depósito',
    payDepositTip:   'Abre la ventana de pago del depósito reembolsable de esta reserva.',
    depositPaid:     '✓ Depósito pagado — reservado',
    rateChanged:     (name, from, to) => `La tarifa por hora cambió desde que enviaste la solicitud: ${name} cobraba $${from}/h y ahora cobra $${to}/h. Al aprobar aceptas la nueva tarifa.`,
    rateSet:         (name, to) => `${name} no tenía tarifa por hora cuando enviaste la solicitud. Su tarifa ahora es $${to}/h. Al aprobar aceptas esta tarifa.`,
    approveResTip:   'Mueve este trabajo a la nueva fecha que pidió el profesional.',
    declineResTip:   'Mantiene la fecha original y avisa al profesional que se rechazó el cambio.',
  },
};

// asPage: render as a full page (see pages/dashboard/*Page.jsx) instead of an overlay
// Items still waiting for the contractor's answer go to the top of each list;
// otherwise the server's order (newest first) is kept (Array#sort is stable).
const isPending   = (item) => item?.status === 'pending';
const pendingFirst = (list = []) => [...list].sort((a, b) => Number(isPending(b)) - Number(isPending(a)));
// Whole sections: one with something pending is shown before the others
const sectionOrder = (list = []) => (list.some(isPending) ? 0 : 1);

export default function ContractorApplicationsModal({ onClose, onApproved, asPage = false }) {
  const lang = useUIStore((s) => s.lang);
  const t    = content[lang];

  const [applications,  setApplications]  = useState([]);
  const [reschedules,   setReschedules]   = useState([]);
  const [workerOffers,  setWorkerOffers]  = useState([]);
  const [loading,       setLoading]       = useState(true);
  const [approving,        setApproving]        = useState(null);
  const [approvingOffer,   setApprovingOffer]   = useState(null);
  const [actingReschedule, setActingReschedule] = useState(null);
  const [depositData,      setDepositData]      = useState(null); // direct-search deposit after worker offer approval

  const liveVersion = useLiveStore((s) => s.messagesVersion);   // bumps on every message change
  useEffect(() => {
    getApplications()
      .then(({ applications: apps = [], reschedules: resc = [], workerOffers: offers = [] }) => {
        setApplications(apps);
        setReschedules(resc);
        setWorkerOffers(offers);
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [liveVersion]);

  useEffect(() => {
    if (asPage) return;
    const h = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', h);
    return () => document.removeEventListener('keydown', h);
  }, [onClose, asPage]);

  // A project trade just got fully booked → ask for its deposit right away
  // (it used to appear only after going back to the dashboard)
  const offerProjectDeposit = async (siteId, slotsRemaining) => {
    if (!siteId || (slotsRemaining ?? 0) > 0) return;
    try {
      const summary = await getSiteDepositSummary(siteId);
      if (summary?.total > 0) setDepositData((open) => open ?? { siteId, ...summary });
    } catch (err) {
      console.error('[deposit-after-approve]', err);
    }
  };

  const handleApprove = async (app) => {
    if (approving) return;
    setApproving(app._id);
    try {
      const { blockedApplicationIds = [], slotsRemaining, siteId } = await approveApplication(app._id, undefined);

      const blockedSet = new Set(blockedApplicationIds);
      setApplications((prev) =>
        prev.map((a) => {
          if (a._id === app._id)             return { ...a, status: 'accepted' };
          if (blockedSet.has(String(a._id))) return { ...a, _alreadyBooked: true };
          return a;
        })
      );
      toast.success(t.approvedToast(app.tradePro?.fullName ?? ''));
      onApproved?.();
      await offerProjectDeposit(siteId, slotsRemaining);
    } catch (err) {
      if (err?.response?.status === 409 && err.response.data?.alreadyAssigned) {
        toast.error(t.alreadyAssigned, { duration: 4000 });
      } else if (['no_hourly_rate', 'no_job_hours'].includes(err?.response?.data?.code)) {
        // The deposit can't be calculated (no rate / no job hours) — the server says what to do
        toast.error(err.response.data.message, { duration: 9000 });
      } else {
        console.error(err);
      }
    } finally {
      setApproving(null);
    }
  };


  const tradeEntry = (app) => app.site?.tradesNeeded?.find(
    (t) => t.name?.toLowerCase() === app.tradePro?.professionality?.toLowerCase()
  );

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
            <Intro>{t.intro}</Intro>
          </div>
          {!asPage && (
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-500 hover:text-slate-700 transition text-lg"
          >×</button>
          )}
        </div>

        {/* Body */}
        {/* Sections with something waiting for the contractor come first (CSS order) */}
        <div className={`${asPage ? '' : 'overflow-y-auto '}px-4 sm:px-8 py-4 sm:py-6 flex-1 flex flex-col gap-5`}>
          {loading ? (
            <div className="flex items-center justify-center py-16">
              <div className="w-8 h-8 border-4 border-amber-200 border-t-amber-500 rounded-full animate-spin" />
            </div>
          ) : applications.length === 0 && reschedules.length === 0 && workerOffers.length === 0 ? (
            <div className="text-center py-16 text-slate-400">{t.empty}</div>
          ) : (
            <div className="space-y-4" style={{ order: sectionOrder(applications) }}>
              {pendingFirst(applications).map((app) => {
                const te = tradeEntry(app);
                return (
                  <div key={app._id} className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden hover:shadow-md transition-shadow">

                    {/* Trade pro header */}
                    <div className="flex items-center gap-3 px-4 pt-4 pb-3 border-b border-slate-50">
                      {app.tradePro?.photo ? (
                        <img src={app.tradePro.photo} alt={app.tradePro.fullName} className="w-12 h-12 rounded-xl object-cover flex-shrink-0 border border-slate-100" />
                      ) : (
                        <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-sky-50 to-amber-50 flex items-center justify-center text-2xl flex-shrink-0">🔧</div>
                      )}
                      <div className="flex-1 min-w-0">
                        <p className="font-extrabold text-slate-800 text-sm truncate">{app.tradePro?.fullName}</p>
                        <p className="text-xs text-slate-400 truncate">🏗️ {app.tradePro?.professionality}</p>
                      </div>
                      <span className={`flex-shrink-0 text-xs font-semibold px-2.5 py-1 rounded-full capitalize ${
                        app.status === 'accepted'
                          ? 'bg-green-100 text-green-600 border border-green-200'
                          : 'bg-amber-100 text-amber-600 border border-amber-200'
                      }`}>
                        {t.status[app.status] ?? app.status}
                      </span>
                    </div>

                    {/* Details grid */}
                    <div className="px-4 py-3 grid grid-cols-1 sm:grid-cols-2 gap-3">

                      {/* Site */}
                      <div className="bg-sky-50 border border-sky-100 rounded-xl px-3 py-2.5">
                        <p className="text-[10px] font-semibold text-sky-400 uppercase tracking-wide mb-0.5">{t.site}</p>
                        <p className="text-xs font-bold text-sky-700 truncate">🏠 {app.site?.name}</p>
                        <p className="text-[10px] text-sky-500 truncate mt-0.5">📍 {app.site?.address}</p>
                      </div>

                      {/* Requested date for work */}
                      <div className="bg-orange-50 border border-orange-100 rounded-xl px-3 py-2.5">
                        <p className="text-[10px] font-semibold text-orange-400 uppercase tracking-wide mb-0.5">{t.proposedDate}</p>
                        <p className="text-xs font-bold text-orange-700">
                          📅 {app.requestedDate || te?.requiredDate || '—'}
                        </p>
                      </div>

                      {/* Workers offered */}
                      <div className="bg-amber-50 border border-amber-100 rounded-xl px-3 py-2.5">
                        <p className="text-[10px] font-semibold text-amber-400 uppercase tracking-wide mb-0.5">Workers</p>
                        <p className="text-xs font-bold text-amber-700">
                          👷 {app.workersOffered ?? 1} worker{(app.workersOffered ?? 1) !== 1 ? 's' : ''}
                        </p>
                        {te?.workers_no > 0 && (
                          <p className="text-[10px] text-amber-500 mt-0.5">
                            of {te.workers_no} slot{te.workers_no !== 1 ? 's' : ''} needed
                          </p>
                        )}
                      </div>

                      {/* Rate + cost estimate */}
                      {(app.tradePro?.hourlyRate || (te?.budgetType === 'amount' && te?.maxAmount)) && (
                        <div className="bg-slate-50 border border-slate-100 rounded-xl px-3 py-2.5 sm:col-span-2">
                          <p className="text-[10px] font-semibold text-slate-400 uppercase tracking-wide mb-0.5">{t.rate}</p>
                          <p className="text-xs font-bold text-slate-700">
                            {app.tradePro?.hourlyRate ? `💰 $${app.tradePro.hourlyRate}/hr` : '—'}
                          </p>
                          {te?.budgetType === 'hours' && te?.totalHours && app.tradePro?.hourlyRate && (() => {
                            const w     = app.workersOffered ?? 1;
                            const total = parseFloat((w * te.totalHours * app.tradePro.hourlyRate).toFixed(2));
                            return (
                              <p className="text-[10px] text-emerald-600 font-semibold mt-0.5">
                                {w > 1
                                  ? `${w}w × ${te.totalHours}h × $${app.tradePro.hourlyRate} = $${total}`
                                  : `${te.totalHours}h × $${app.tradePro.hourlyRate} = $${total}`}
                              </p>
                            );
                          })()}
                          {te?.budgetType === 'amount' && te?.maxAmount && (
                            <p className="text-[10px] text-emerald-600 font-semibold mt-0.5">Budget: ${te.maxAmount}</p>
                          )}
                        </div>
                      )}
                    </div>

                    <p className="px-4 pb-2 text-[10px] text-slate-300">
                      {t.applied} {new Date(app.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                    </p>

                    {/* Accept flow */}
                    {(app.status === 'pending' || app._alreadyBooked) && (() => {
                      // _alreadyBooked: flagged by server on load OR set client-side after in-session approval
                      const taskTaken = !!app._alreadyBooked;
                      return (
                        <div className="px-4 pb-4 space-y-2">
                          {taskTaken ? (
                            <div className="w-full py-2 px-3 rounded-xl text-xs font-bold text-center text-slate-400 bg-slate-100 border border-slate-200">
                              🔒 {t.alreadyAssigned}
                            </div>
                          ) : (
                            <Tip text={t.approveTip} block>
                            <button
                              onClick={() => handleApprove(app)}
                              disabled={!!approving}
                              className="w-full py-2 rounded-xl text-xs font-bold text-white bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-600 hover:to-teal-600 disabled:opacity-60 disabled:cursor-not-allowed transition shadow-sm"
                            >
                              {approving === app._id ? t.approving : t.approve}
                            </button>
                            </Tip>
                          )}
                        </div>
                      );
                    })()}
                  </div>
                );
              })}
            </div>
          )}

          {/* ── Worker offers awaiting approval ──────────────────────────── */}
          {workerOffers.length > 0 && (
            <div className="space-y-3" style={{ order: sectionOrder(workerOffers) }}>
              <p className="text-xs font-bold text-orange-500 uppercase tracking-wide px-1">
                👷 Worker Offers
                {workerOffers.some((o) => o.status === 'pending')
                  ? ` — ${workerOffers.filter((o) => o.status === 'pending').length} Pending Approval`
                  : ' — All Approved'}
              </p>
              {pendingFirst(workerOffers).map((offer) => {
                const tradeSlot   = offer.site?.tradesNeeded?.find(
                  (tr) => tr.name?.toLowerCase() === (offer.tradeName || offer.tradePro?.professionality || '').toLowerCase()
                );
                const totalNeeded = tradeSlot?.workers_no ?? null;
                const isDirect    = !offer.site;
                // Total hours: site-based uses tradeSlot, direct-search uses offer.totalHours
                const totalHours  = tradeSlot?.totalHours ?? offer.totalHours ?? null;
                const rate        = offer.tradePro?.hourlyRate ?? null;
                const workers     = offer.workersOffered ?? 1;
                const deposit     = (rate && totalHours)
                  ? parseFloat((workers * rate * totalHours).toFixed(2))
                  : null;
                // Approved offers are kept in the list as a record of what the
                // contractor confirmed — shown, but with no action attached.
                const isApproved  = offer.status === 'approved';

                return (
                  <div key={offer._id} className={`bg-white rounded-2xl border shadow-sm overflow-hidden ${isApproved ? 'border-emerald-200' : 'border-orange-200'}`}>
                    <div className={`h-1 w-full bg-gradient-to-r ${isApproved ? 'from-emerald-400 to-teal-400' : 'from-orange-400 to-amber-400'}`} />
                    {/* Trade pro header */}
                    <div className="flex items-center gap-3 px-4 pt-4 pb-3 border-b border-slate-50">
                      {offer.tradePro?.photo
                        ? <img src={offer.tradePro.photo} alt={offer.tradePro.fullName} className="w-11 h-11 rounded-xl object-cover flex-shrink-0 border border-slate-100" />
                        : <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-orange-50 to-amber-50 flex items-center justify-center text-xl flex-shrink-0">👷</div>
                      }
                      <div className="flex-1 min-w-0">
                        <p className="font-extrabold text-slate-800 text-sm truncate">{offer.tradePro?.fullName}</p>
                        <p className="text-xs text-slate-400 truncate">🔧 {offer.tradePro?.professionality}</p>
                      </div>
                      <span className={`flex-shrink-0 text-xs font-semibold px-2.5 py-1 rounded-full border whitespace-nowrap ${
                        isApproved
                          ? 'bg-emerald-100 text-emerald-700 border-emerald-200'
                          : 'bg-orange-100 text-orange-600 border-orange-200'
                      }`}>
                        {isApproved ? '✓ Approved' : '⏳ Pending'}
                      </span>
                    </div>

                    {/* Details grid */}
                    <div className="px-4 py-3 grid grid-cols-2 gap-2">
                      <div className="bg-slate-50 border border-slate-100 rounded-xl px-3 py-2">
                        <p className="text-[10px] font-semibold text-slate-400 uppercase tracking-wide mb-0.5">
                          {isDirect ? 'Quick Search' : 'Project'}
                        </p>
                        <p className="text-xs font-bold text-slate-700 truncate">
                          {isDirect ? '🔍 Direct Request' : `🏗️ ${offer.site?.name}`}
                        </p>
                      </div>
                      <div className="bg-orange-50 border border-orange-100 rounded-xl px-3 py-2">
                        <p className="text-[10px] font-semibold text-orange-400 uppercase tracking-wide mb-0.5">Scheduled Date</p>
                        <p className="text-xs font-bold text-orange-700">📅 {offer.requestedDate}</p>
                      </div>
                      <div className="bg-amber-50 border border-amber-100 rounded-xl px-3 py-2">
                        <p className="text-[10px] font-semibold text-amber-500 uppercase tracking-wide mb-0.5">Workers Offered</p>
                        <p className="text-sm font-extrabold text-amber-700">👷 {workers}</p>
                      </div>
                      {totalNeeded != null && (
                        <div className="bg-sky-50 border border-sky-100 rounded-xl px-3 py-2">
                          <p className="text-[10px] font-semibold text-sky-400 uppercase tracking-wide mb-0.5">Total Needed</p>
                          <p className="text-sm font-extrabold text-sky-700">👥 {totalNeeded}</p>
                        </div>
                      )}
                      {totalHours != null && (
                        <div className="bg-violet-50 border border-violet-100 rounded-xl px-3 py-2">
                          <p className="text-[10px] font-semibold text-violet-400 uppercase tracking-wide mb-0.5">Total Hours</p>
                          <p className="text-sm font-extrabold text-violet-700">⏱ {totalHours}h</p>
                        </div>
                      )}
                      {rate > 0 && (
                        <div className="bg-slate-50 border border-slate-100 rounded-xl px-3 py-2">
                          <p className="text-[10px] font-semibold text-slate-400 uppercase tracking-wide mb-0.5">Hourly Rate</p>
                          <p className="text-sm font-extrabold text-slate-700">💵 ${rate}/hr</p>
                        </div>
                      )}
                    </div>

                    {/* Total job cost breakdown */}
                    {deposit != null && (
                      <div className="mx-4 mb-3 bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-2.5">
                        <p className="text-[10px] font-semibold text-emerald-500 uppercase tracking-wide mb-1">Total Job Cost</p>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-semibold text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-2 py-0.5">👷 {workers}w</span>
                          <span className="text-[10px] text-slate-400">×</span>
                          <span className="text-xs font-semibold text-sky-700 bg-sky-50 border border-sky-200 rounded-lg px-2 py-0.5">⏱ {totalHours}h</span>
                          <span className="text-[10px] text-slate-400">×</span>
                          <span className="text-xs font-semibold text-violet-700 bg-violet-50 border border-violet-200 rounded-lg px-2 py-0.5">💵 ${rate}/hr</span>
                          <span className="text-[10px] text-slate-400">=</span>
                          <span className="text-sm font-extrabold text-emerald-700">${deposit.toFixed(2)}</span>
                        </div>
                        {isDirect && (
                          <p className="text-[10px] text-emerald-600 mt-1 font-medium">
                            🔒 A refundable deposit will be required after approval.
                          </p>
                        )}
                      </div>
                    )}

                    {/* The trade pro's rate is not the one the contractor saw when
                        they asked: that is why this offer waits for them. */}
                    {!isApproved && offer.rateChange && (
                      <div role="alert" className="mx-4 mb-3 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2">
                        <p className="text-xs font-semibold text-amber-800">
                          ⚠️ {offer.rateChange.from > 0
                            ? t.rateChanged(offer.tradePro?.fullName ?? '—', offer.rateChange.from, offer.rateChange.to)
                            : t.rateSet(offer.tradePro?.fullName ?? '—', offer.rateChange.to)}
                        </p>
                      </div>
                    )}

                    {/* Approve button — only while the offer is still pending */}
                    <div className="px-4 pb-4">
                      {isApproved ? (
                        <>
                        <p className="text-center text-xs font-semibold text-emerald-600 bg-emerald-50 border border-emerald-200 rounded-xl py-2">
                          ✓ {workers} worker{workers !== 1 ? 's' : ''} confirmed
                        </p>
                        {/* Confirmed, but the deposit is not paid: say so and let
                            the contractor pay right here. A booking the trade pro
                            agreed to as asked arrives already confirmed, so this is
                            the first thing the contractor sees of it. */}
                        {offer.nextStep === 'deposit' && offer.min_deposit > 0 && (
                          <div role="alert" className="mt-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 flex items-center gap-2">
                            <p className="flex-1 text-xs font-semibold text-amber-700">💳 {t.depositDue(offer.min_deposit)}</p>
                            <Tip text={t.payDepositTip}>
                            <button
                              type="button"
                              onClick={() => (isDirect
                                ? setDepositData({
                                    messageId: String(offer._id),
                                    siteName:  offer.tradePro?.fullName ?? 'Direct Request',
                                    total:     offer.min_deposit,
                                    rows: [{
                                      messageId:       String(offer._id),
                                      tradeProName:    offer.tradePro?.fullName ?? '—',
                                      professionality: offer.tradePro?.professionality ?? '—',
                                      min_deposit:     offer.min_deposit,
                                      workers,
                                      hourlyRate:      rate,
                                      totalHours,
                                    }],
                                  })
                                : offerProjectDeposit(String(offer.site?._id ?? ''), 0))}
                              className="flex-shrink-0 text-xs font-bold px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-white shadow-sm transition active:scale-95"
                            >
                              {t.payDeposit}
                            </button>
                            </Tip>
                          </div>
                        )}
                        {offer.nextStep === 'booked' && (
                          <p className="mt-2 text-center text-xs font-semibold text-emerald-700">{t.depositPaid}</p>
                        )}
                        </>
                      ) : (
                      <Tip text={t.approveOfferTip} block>
                      <button
                        onClick={async () => {
                          setApprovingOffer(offer._id);
                          try {
                            const result = await approveWorkerOffer(offer._id);
                            console.log('[approveWorkerOffer] response:', result);
                            setWorkerOffers((prev) => prev.filter((o) => o._id !== offer._id));
                            toast.success(`✅ ${offer.tradePro?.fullName} — ${workers} worker${workers !== 1 ? 's' : ''} confirmed`);
                            onApproved?.();
                            // Direct search with deposit required → show deposit flow immediately
                            if (isDirect && result.minDeposit > 0) {
                              setDepositData({
                                messageId: result.messageId,
                                siteName:  offer.tradePro?.fullName ?? 'Direct Request',
                                total:     result.minDeposit,
                                rows: [{
                                  messageId:       result.messageId,
                                  tradeProName:    offer.tradePro?.fullName ?? '—',
                                  professionality: offer.tradePro?.professionality ?? '—',
                                  min_deposit:     result.minDeposit,
                                  workers,
                                  hourlyRate:      rate,
                                  totalHours,
                                }],
                              });
                            } else if (!isDirect) {
                              await offerProjectDeposit(result.siteId, result.slotsRemaining);
                            }
                          } catch (err) {
                            // e.g. the trade pro has no hourly rate yet, or the trade has no job hours —
                            // say so instead of a generic error
                            toast.error(['no_hourly_rate', 'no_job_hours'].includes(err?.response?.data?.code)
                              ? err.response.data.message
                              : 'Failed to approve. Please try again.', { duration: 9000 });
                          } finally {
                            setApprovingOffer(null);
                          }
                        }}
                        disabled={!!approvingOffer}
                        className="w-full py-2 rounded-xl text-xs font-bold text-white bg-gradient-to-r from-orange-500 to-amber-400 hover:from-orange-400 disabled:opacity-60 disabled:cursor-not-allowed transition shadow-sm active:scale-[0.98]"
                      >
                        {approvingOffer === offer._id ? '…' : `✓ Approve ${workers} Worker${workers !== 1 ? 's' : ''}`}
                      </button>
                      </Tip>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* ── Reschedule requests from trade pros ──────────────────────── */}
          {reschedules.length > 0 && (
            <div className="space-y-3" style={{ order: sectionOrder(reschedules) }}>
              <p className="text-xs font-bold text-violet-500 uppercase tracking-wide px-1">
                📅 Reschedule Requests
              </p>
              {pendingFirst(reschedules).map((msg) => {
                // Approved reschedules stay listed as a record, without actions.
                const isApproved = msg.status === 'approved';
                return (
                <div key={msg._id} className={`bg-white rounded-2xl border shadow-sm overflow-hidden ${isApproved ? 'border-emerald-200' : 'border-violet-200'}`}>
                  <div className={`h-1 w-full bg-gradient-to-r ${isApproved ? 'from-emerald-400 to-teal-400' : 'from-violet-400 to-sky-400'}`} />
                  {/* Trade pro info */}
                  <div className="flex items-center gap-3 px-4 pt-4 pb-3 border-b border-slate-50">
                    {msg.tradePro?.photo
                      ? <img src={msg.tradePro.photo} alt={msg.tradePro.fullName} className="w-11 h-11 rounded-xl object-cover flex-shrink-0 border border-slate-100" />
                      : <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-violet-50 to-sky-50 flex items-center justify-center text-xl flex-shrink-0">🔧</div>
                    }
                    <div className="flex-1 min-w-0">
                      <p className="font-extrabold text-slate-800 text-sm truncate">{msg.tradePro?.fullName}</p>
                      <p className="text-xs text-slate-400 truncate">🔧 {msg.tradePro?.professionality}</p>
                    </div>
                    <span className={`flex-shrink-0 text-xs font-semibold px-2.5 py-1 rounded-full border ${
                      isApproved
                        ? 'bg-emerald-100 text-emerald-700 border-emerald-200'
                        : 'bg-violet-100 text-violet-600 border-violet-200'
                    }`}>
                      {isApproved ? '✓ Approved' : 'Reschedule'}
                    </span>
                  </div>
                  {/* Details */}
                  <div className="px-4 py-3 grid grid-cols-2 gap-2">
                    <div className="bg-slate-50 border border-slate-100 rounded-xl px-3 py-2">
                      <p className="text-[10px] font-semibold text-slate-400 uppercase tracking-wide mb-0.5">Project</p>
                      <p className="text-xs font-bold text-slate-700 truncate">🏗️ {msg.site?.name}</p>
                    </div>
                    <div className="bg-violet-50 border border-violet-100 rounded-xl px-3 py-2">
                      <p className="text-[10px] font-semibold text-violet-400 uppercase tracking-wide mb-0.5">Requested Date</p>
                      <p className="text-xs font-bold text-violet-700">📅 {msg.requestedDate}</p>
                    </div>
                  </div>
                  {/* Actions — only while the request is still pending */}
                  <div className="px-4 pb-4 flex gap-2">
                    {isApproved ? (
                      <p className="flex-1 text-center text-xs font-semibold text-emerald-600 bg-emerald-50 border border-emerald-200 rounded-xl py-2">
                        ✓ New date approved
                      </p>
                    ) : (<>
                    <Tip text={t.approveResTip} className="flex-1">
                    <button
                      onClick={async () => {
                        setActingReschedule(msg._id + '_approve');
                        try {
                          await approveReschedule(msg._id);
                          setReschedules(prev => prev.filter(m => m._id !== msg._id));
                          toast.success(`✅ Schedule updated for ${msg.tradePro?.fullName}`);
                          onApproved?.();
                        } catch { toast.error('Error'); }
                        finally { setActingReschedule(null); }
                      }}
                      disabled={!!actingReschedule}
                      className="flex-1 py-2 rounded-xl text-xs font-bold text-white bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-600 hover:to-teal-600 disabled:opacity-60 transition shadow-sm"
                    >
                      {actingReschedule === msg._id + '_approve' ? '…' : '✓ Approve'}
                    </button>
                    </Tip>
                    <Tip text={t.declineResTip} className="flex-1">
                    <button
                      onClick={async () => {
                        setActingReschedule(msg._id + '_decline');
                        try {
                          await declineReschedule(msg._id);
                          setReschedules(prev => prev.filter(m => m._id !== msg._id));
                          toast.success('Request declined');
                        } catch { toast.error('Error'); }
                        finally { setActingReschedule(null); }
                      }}
                      disabled={!!actingReschedule}
                      className="flex-1 py-2 rounded-xl text-xs font-bold text-slate-500 bg-slate-100 hover:bg-slate-200 disabled:opacity-60 transition"
                    >
                      {actingReschedule === msg._id + '_decline' ? '…' : '✕ Decline'}
                    </button>
                    </Tip>
                    </>)}
                  </div>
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

    {/* ── Deposit modal, shown right after an approval that needs one ── */}
    {depositData && (
      <DepositSummaryModal
        key={String(depositData.messageId || depositData.siteId)}
        siteId={depositData.siteId}
        messageId={depositData.messageId}
        siteName={depositData.siteName}
        rows={depositData.rows}
        total={depositData.total}
        onClose={() => setDepositData(null)}
        onSuccess={() => { setDepositData(null); onApproved?.(); }}
      />
    )}
    </>
  );
}
