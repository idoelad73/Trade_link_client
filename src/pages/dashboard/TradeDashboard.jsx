import { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import useAuthStore from '../../stores/authStore.js';
import useUIStore from '../../stores/uiStore.js';
import { logout } from '../../api/auth.js';
import Swal from 'sweetalert2';
import { getMe, updateLocation, getPaymentApprovedCount, getApprovedOrderDates, getDepositedRequests, getGradableContractors, getPayoutBlocked } from '../../api/trade.js';
import { toast } from '../../utils/toast.js';
import TradeInfoModal from '../../components/trade/TradeInfoModal.jsx';
import TradeSchedule from '../../components/trade/TradeSchedule.jsx';
import ContractorGradesListModal from '../../components/trade/ContractorGradesListModal.jsx';
import useLiveStore from '../../stores/liveStore.js';
import useDirectChatUnread from '../../hooks/useDirectChatUnread.js';
import NewMatchesBanner from '../../components/shared/NewMatchesBanner.jsx';
import Tip from '../../components/shared/Tip.jsx';

const content = {
  en: {
    tabs: { info: 'Trade Info', schedule: 'Schedule', wallet: 'Wallet', receipts: 'Receipts' },
    role:    'Trade Professional',
    logOut:  'Log Out',
    noRate: {
      title: 'You have no hourly rate',
      body:  'Without an hourly rate a job cannot be booked: the deposit and your pay cannot be calculated. Open Trade Info, enter your hourly rate and press Save.',
    },
    noPosition: {
      title: 'We could not find your address on the map',
      body:  'Contractors cannot see you in their search and Find Jobs will not work until it is found. Open Trade Info, check your address and press Save — or turn on Location Sharing there.',
    },
    schedule: {
      title: 'Trade Schedule',
      desc:  "Mark the days you're busy — all other days show as available to contractors.",
    },
    tips: {
      nav: {
        info:     'Opens your profile: trade, hourly rate, documents and photo.',
        schedule: 'Shows your calendar, where you mark busy days and see bookings.',
        wallet:   'See the earnings collected in your wallet and cash out to your bank.',
        receipts: 'See a receipt for every job you have been paid for.',
      },
      menu:     'Opens the menu with all dashboard sections.',
      messages: 'Read contractors asking if you are free on a date, and answer them; the number shows unread requests.',
      directChats: 'Chat with contractors who asked for you or booked you through the Quick Search (no project); the number shows new messages.',
      payments: 'See jobs whose hours a contractor approved; the number shows new approvals.',
      rate:     'Rate the contractors you worked for; the number shows how many are waiting.',
      logOut:   'Signs you out of TradeLink on this device.',
    },
  },
  es: {
    tabs: { info: 'Info del Profesional', schedule: 'Calendario', wallet: 'Billetera', receipts: 'Recibos' },
    role:    'Profesional de Oficios',
    logOut:  'Cerrar Sesión',
    noRate: {
      title: 'No tienes tarifa por hora',
      body:  'Sin tarifa por hora no se puede reservar un trabajo: no se pueden calcular el depósito ni tu pago. Abre Info del Profesional, escribe tu tarifa por hora y pulsa Guardar.',
    },
    noPosition: {
      title: 'No pudimos encontrar tu dirección en el mapa',
      body:  'Los contratistas no te verán en su búsqueda y Buscar Trabajos no funcionará hasta que se encuentre. Abre Info del Profesional, revisa tu dirección y pulsa Guardar — o activa Compartir Ubicación allí.',
    },
    schedule: {
      title: 'Calendario de Disponibilidad',
      desc:  'Marca los días que estás ocupado — el resto aparecerán como disponibles para los contratistas.',
    },
    tips: {
      nav: {
        info:     'Abre tu perfil: oficio, tarifa por hora, documentos y foto.',
        schedule: 'Muestra tu calendario, donde marcas días ocupados y ves reservas.',
        wallet:   'Mira las ganancias acumuladas en tu billetera y retíralas a tu banco.',
        receipts: 'Mira el recibo de cada trabajo que te han pagado.',
      },
      menu:     'Abre el menú con todas las secciones del panel.',
      messages: 'Lee a los contratistas que preguntan si estás libre en una fecha y respóndeles; el número indica solicitudes sin leer.',
      directChats: 'Chatea con los contratistas que te pidieron o reservaron por la Búsqueda Rápida (sin proyecto); el número indica mensajes nuevos.',
      payments: 'Mira los trabajos cuyas horas aprobó un contratista; el número indica aprobaciones nuevas.',
      rate:     'Califica a los contratistas con los que trabajaste; el número indica cuántos esperan.',
      logOut:   'Cierra tu sesión de TradeLink en este dispositivo.',
    },
  },
};

// ── "Rate contractors" auto-open snooze ──────────────────────────────────────
// Dismissing the prompt quiets it for a day. Storage access is wrapped because
// Safari private mode throws on localStorage rather than returning null, and a
// dead prompt is far better than a dashboard that fails to mount.
const GRADE_SNOOZE_KEY   = 'tl-grade-snooze';
const GRADE_SNOOZE_HOURS = 24;

function isGradePromptSnoozed() {
  try {
    const until = Number(localStorage.getItem(GRADE_SNOOZE_KEY));
    return Number.isFinite(until) && until > Date.now();
  } catch {
    return false;
  }
}

function snoozeGradePrompt() {
  try {
    localStorage.setItem(GRADE_SNOOZE_KEY, String(Date.now() + GRADE_SNOOZE_HOURS * 3_600_000));
  } catch {
    // Storage unavailable — the prompt simply reappears next load.
  }
}

// [0,0] is the placeholder stored when the address could not be found
function hasNoMapPosition(trade) {
  const c = trade?.location?.coordinates;
  return Array.isArray(c) && c.length === 2 && Number(c[0]) === 0 && Number(c[1]) === 0;
}

export default function TradeDashboard() {
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const lang = useUIStore((s) => s.lang);
  const t = content[lang];

  const NAV_ITEMS = [
    { id: 'info',     label: t.tabs.info,     icon: '👤', modal: true  },
    { id: 'schedule', label: t.tabs.schedule, icon: '📅', modal: false },
    { id: 'wallet',   label: t.tabs.wallet,   icon: '💰', modal: false, route: '/dashboard/trade/wallet' },
    { id: 'receipts', label: t.tabs.receipts, icon: '🧾', modal: false, route: '/dashboard/trade/receipts' },
  ];

  const [sidebarOpen,     setSidebarOpen]     = useState(false);
  const [activeView,      setActiveView]      = useState('schedule');
  const [modalOpen,       setModalOpen]       = useState(false);
  const [tradeData,       setTradeData]       = useState(null);
  const [dataLoading,     setDataLoading]     = useState(true);
  const [approvedDates,       setApprovedDates]       = useState([]);
  const [paymentCount,        setPaymentCount]        = useState(0);
  const unreadChats = useDirectChatUnread();   // direct-chat messages not read yet (the 💬 badge)
  // approvedOrders: [{ date, siteId }] — used to colour calendar light-blue + disable clock
  const [approvedOrders, setApprovedOrders] = useState([]);
  // depositedRequests: [{ contractorId, date }] — direct-search bookings with a held deposit
  const [depositedRequests, setDepositedRequests] = useState([]);
  const [gradeOpen,       setGradeOpen]       = useState(false);
  const [gradableContractors, setGradableContractors] = useState([]);
  const [searchParams, setSearchParams] = useSearchParams();
  const liveVersion = useLiveStore((s) => s.messagesVersion);   // bumps on every message change

  // A booking / deposit / payment message changed → refresh the badges and
  // calendar data without waiting for the next login or page load
  useEffect(() => {
    if (!liveVersion) return;
    getMe().then(setTradeData).catch(() => {});
    getPaymentApprovedCount().then(setPaymentCount).catch(() => {});
    getApprovedOrderDates().then(setApprovedOrders).catch(() => {});
    getDepositedRequests().then(setDepositedRequests).catch(() => {});
  }, [liveVersion]);

  useEffect(() => {
    getMe().then(setTradeData).catch(console.error).finally(() => setDataLoading(false));
    getPaymentApprovedCount().then(setPaymentCount).catch(() => {});
    getApprovedOrderDates().then(setApprovedOrders).catch(() => {});
    getDepositedRequests().then(setDepositedRequests).catch(() => {});
    getGradableContractors().then(list => {
      setGradableContractors(list);
      // Auto-open only if the pro hasn't dismissed it recently. Without the
      // snooze this reopens on every single dashboard load, which is why it read
      // as nagging rather than a prompt. The sidebar badge stays visible either
      // way, so nothing is hidden — it just stops interrupting.
      if (list.length > 0 && !isGradePromptSnoozed()) setGradeOpen(true);
    }).catch(() => {});

    // Re-fetch bookings when the trade pro returns to this tab
    // (contractor may have approved while the tab was in the background)
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        getMe().then(setTradeData).catch(console.error);
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, []);

  // ── Approved job money that couldn't reach the wallet → prompt to collect ──
  // Their work was approved and the money is owed, but it isn't in their wallet yet.
  // Without this the failure is invisible on their side.
  useEffect(() => {
    getPayoutBlocked()
      .then(async (info) => {
        if (!info?.blocked) return;

        const jobList = (info.jobs ?? [])
          .slice(0, 4)
          .map(j => `<li style="margin:2px 0">${j.site} · ${j.date} — <b>$${Number(j.amount).toFixed(2)}</b></li>`)
          .join('');

        const { isConfirmed } = await Swal.fire({
          icon:  'warning',
          title: 'Payment waiting for you',
          html: `
            <p style="font-size:14px;color:#475569;line-height:1.6;margin-bottom:10px">
              ${info.reason ?? 'We could not send your payout.'}
            </p>
            <div style="background:#fef2f2;border:1px solid #fecaca;border-radius:12px;padding:10px 14px;text-align:left">
              <p style="font-size:12px;font-weight:700;color:#b91c1c;margin-bottom:4px">
                ${info.count} approved job${info.count !== 1 ? 's' : ''} awaiting payout — $${Number(info.totalOwed).toFixed(2)} total
              </p>
              <ul style="font-size:12px;color:#7f1d1d;padding-left:18px;margin:0">${jobList}</ul>
            </div>
            <p style="font-size:12px;color:#94a3b8;margin-top:10px">
              Your money is safe and still owed to you. Open your Wallet to collect it.
            </p>`,
          showCancelButton:   true,
          confirmButtonText:  '💰 Open wallet',
          cancelButtonText:   'Later',
          confirmButtonColor: '#0ea5e9',
          cancelButtonColor:  '#94a3b8',
          customClass: { popup: 'rounded-3xl' },
        });

        // The wallet delivers owed money and pays out to the bank they enter there
        if (isConfirmed) navigate('/dashboard/trade/wallet');
      })
      .catch(() => {});
  }, []);

  // Live location updates — every 60 s, only when the trade pro has consented
  useEffect(() => {
    if (!tradeData?.locationConsent) return;
    if (!navigator.geolocation) return;

    const send = () => {
      navigator.geolocation.getCurrentPosition(
        ({ coords }) => updateLocation(coords.latitude, coords.longitude).catch(() => {}),
        () => {}, // silently ignore denied / unavailable
        { enableHighAccuracy: false, timeout: 10000 }
      );
    };

    send(); // fire immediately on mount
    const id = setInterval(send, 60_000);
    return () => clearInterval(id);
  }, [tradeData?.locationConsent]);

  const handleNavClick = (item) => {
    if (item.route) { navigate(item.route); }
    else if (item.modal) { setModalOpen(true); }
    else { setActiveView(item.id); setModalOpen(false); }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-sky-50 via-slate-50 to-amber-50 font-sans text-slate-800">

      {/* ── Mobile top bar ───────────────────────────────────────────────── */}
      <div className="sm:hidden sticky top-0 z-40 bg-white/80 backdrop-blur-md border-b border-sky-100 shadow-sm flex items-center justify-between px-4 py-3">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-sky-400 to-amber-400 flex items-center justify-center shadow">
            <span className="text-white font-bold text-xs">T</span>
          </div>
          <span className="text-base font-bold text-sky-600 tracking-tight">TradeLink</span>
        </div>
        <div className="flex items-center gap-2">
          {(paymentCount > 0 || (tradeData?.availabilityMessages > 0) || gradableContractors.length > 0 || unreadChats > 0) && (
            <span className="w-2 h-2 rounded-full bg-amber-400" />
          )}
          <Tip text={t.tips.menu} side="bottom">
            <button
              onClick={() => setSidebarOpen(true)}
              className="flex items-center justify-center w-9 h-9 rounded-xl bg-sky-50 text-sky-700 active:bg-sky-100 transition"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </button>
          </Tip>
        </div>
      </div>

      {/* ── Mobile sidebar ────────────────────────────────────────────────── */}
      <div className={`fixed inset-0 z-50 sm:hidden transition-opacity duration-200 ${sidebarOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'}`}>
        <div className="absolute inset-0 bg-black/50" onClick={() => setSidebarOpen(false)} />
        <div className={`absolute left-0 top-0 h-full w-72 max-w-[82vw] bg-white flex flex-col shadow-2xl transform transition-transform duration-200 ease-out ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'}`}>

          {/* Sidebar header */}
          <div className="flex items-center justify-between px-4 py-4 border-b border-slate-100 bg-gradient-to-r from-sky-50 to-white">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-sky-400 to-amber-400 flex items-center justify-center shadow">
                <span className="text-white font-bold text-sm">T</span>
              </div>
              <span className="text-lg font-bold text-sky-600 tracking-tight">TradeLink</span>
            </div>
            <button onClick={() => setSidebarOpen(false)} className="w-8 h-8 flex items-center justify-center rounded-xl bg-slate-100 text-slate-400 hover:bg-slate-200 transition font-bold text-sm">✕</button>
          </div>

          {/* User info */}
          <div className="flex items-center gap-3 px-4 py-3 bg-slate-50 border-b border-slate-100">
            {tradeData?.photo
              ? <img src={tradeData.photo} alt={user?.fullName} className="w-10 h-10 rounded-xl object-cover object-top border-2 border-sky-100 flex-shrink-0" />
              : <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-sky-100 to-amber-100 flex items-center justify-center text-xl flex-shrink-0">🔧</div>
            }
            <div className="min-w-0">
              <p className="font-bold text-slate-800 text-sm truncate">{user?.fullName}</p>
              <p className="text-xs text-slate-400">{t.role}</p>
            </div>
          </div>

          {/* Nav + actions */}
          <nav className="flex flex-col px-3 py-3 gap-1 flex-1 overflow-y-auto">
            {NAV_ITEMS.map((item) => {
              const isActive = !item.modal && activeView === item.id;
              return (
                <Tip key={item.id} text={t.tips.nav[item.id]} side="bottom" block>
                  <button onClick={() => { handleNavClick(item); setSidebarOpen(false); }}
                    className={`flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-semibold transition-all text-left w-full ${
                      isActive ? 'bg-sky-50 text-sky-700 border border-sky-200' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-800'
                    }`}>
                    <span className="text-base">{item.icon}</span>
                    <span>{item.label}</span>
                  </button>
                </Tip>
              );
            })}

            <div className="my-2 border-t border-slate-100" />

            <Tip text={t.tips.messages} side="bottom" block>
            <button onClick={() => { setSidebarOpen(false); navigate('/dashboard/trade/messages'); }}
              className="flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-100 transition-all text-left w-full">
              <span className="text-base">📩</span>
              <span>Availability Messages</span>
              {tradeData?.availabilityMessages > 0 && (
                <span className="ml-auto text-xs font-extrabold text-amber-500">{tradeData.availabilityMessages}</span>
              )}
            </button>
            </Tip>

            {/* 💬 Direct chats with contractors (Quick Search bookings, no project) */}
            <Tip text={t.tips.directChats} side="bottom" block>
            <button onClick={() => { setSidebarOpen(false); navigate('/dashboard/trade/direct-chats'); }}
              className="flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-100 transition-all text-left w-full">
              <span className="text-base">💬</span>
              <span>{lang === 'es' ? 'Chats Directos' : 'Direct Chats'}</span>
              {unreadChats > 0 && (
                <span className="ml-auto text-xs font-extrabold text-violet-500">{unreadChats}</span>
              )}
            </button>
            </Tip>

            <Tip text={t.tips.payments} side="bottom" block>
            <button onClick={() => { navigate('/dashboard/trade/payment-approved'); setSidebarOpen(false); }}
              className="flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-100 transition-all text-left w-full">
              <span className="text-base">💵</span>
              <span>Approved Payments</span>
              {paymentCount > 0 && (
                <span className="ml-auto text-xs font-extrabold text-emerald-500">{paymentCount}</span>
              )}
            </button>
            </Tip>

            <Tip text={t.tips.rate} block>
            <button onClick={async () => {
                const fresh = await getGradableContractors().catch(() => []);
                setGradableContractors(fresh);
                if (fresh.length > 0) { setGradeOpen(true); setSidebarOpen(false); }
              }}
              className="flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-100 transition-all text-left w-full">
              <span className="text-base">⭐</span>
              <span>Rate Contractors</span>
              {gradableContractors.length > 0 && (
                <span className="ml-auto text-xs font-extrabold text-amber-500">{gradableContractors.length}</span>
              )}
            </button>
            </Tip>
          </nav>

          {/* Logout */}
          <div className="px-3 pb-5 pt-2 border-t border-slate-100">
            <Tip text={t.tips.logOut} block>
              <button onClick={() => { logout(); navigate('/'); }}
                className="w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-semibold text-red-500 hover:bg-red-50 transition-all">
                🚪 <span>{t.logOut}</span>
              </button>
            </Tip>
          </div>
        </div>
      </div>

      {/* ── Desktop nav (hidden on mobile) ───────────────────────────────── */}
      <nav className="hidden sm:block sticky top-0 z-40 bg-white/80 backdrop-blur-md border-b border-sky-100 shadow-sm">
        <div className="max-w-5xl mx-auto px-3 sm:px-6 flex items-center gap-0">

          <div className="flex items-center gap-2 py-3 sm:py-4 pr-4 sm:pr-8 border-r border-slate-100 mr-2 sm:mr-4 flex-shrink-0">
            <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-gradient-to-br from-sky-400 to-amber-400 flex items-center justify-center shadow">
              <span className="text-white font-bold text-xs sm:text-sm">T</span>
            </div>
            <span className="text-base sm:text-lg font-bold text-sky-600 tracking-tight hidden xs:block sm:block">TradeLink</span>
          </div>

          <div className="flex items-center flex-1 overflow-x-auto scrollbar-none">
            {NAV_ITEMS.map((item) => {
              const isActive = !item.modal && activeView === item.id;
              return (
                <Tip key={item.id} text={t.tips.nav[item.id]} side="bottom" className="flex-shrink-0">
                  <button
                    onClick={() => handleNavClick(item)}
                    className={`flex items-center gap-1.5 px-2.5 sm:px-4 py-3 sm:py-4 text-xs sm:text-sm font-semibold border-b-2 transition-all duration-150 flex-shrink-0 ${
                      isActive ? 'border-sky-400 text-sky-600' : 'border-transparent text-slate-500 hover:text-slate-800 hover:border-slate-200'
                    }`}
                  >
                    <span>{item.icon}</span>
                    <span className="hidden sm:inline">{item.label}</span>
                  </button>
                </Tip>
              );
            })}
          </div>

          <div className="flex items-center gap-2 pl-2 sm:pl-4 border-l border-slate-100 flex-shrink-0">
            <div className="text-right hidden md:block">
              <p className="text-xs font-bold text-slate-700 leading-none">{user?.fullName}</p>
              <p className="text-xs text-slate-400 mt-0.5">{t.role}</p>
            </div>

            {/* Photo + availability messages badge */}
            <Tip text={t.tips.messages} side="bottom">
            <button
              onClick={() => navigate('/dashboard/trade/messages')}
              className="flex items-center gap-1.5 rounded-xl hover:bg-amber-50 px-1.5 sm:px-2 py-1 transition group"
              aria-label="Availability Messages"
            >
              <div className="relative">
                {tradeData?.photo
                  ? <img src={tradeData.photo} alt={user?.fullName} className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl object-cover object-top border-2 border-sky-100" />
                  : <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-gradient-to-br from-sky-100 to-amber-100 flex items-center justify-center text-sm sm:text-base">🔧</div>
                }
                {tradeData?.availabilityMessages > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-amber-500 text-white text-[10px] font-extrabold flex items-center justify-center shadow border-2 border-white leading-none">
                    {tradeData.availabilityMessages > 99 ? '99+' : tradeData.availabilityMessages}
                  </span>
                )}
              </div>
              {tradeData?.availabilityMessages > 0 && (
                <div className="hidden sm:flex flex-col leading-tight text-left">
                  <span className="text-[10px] text-slate-400 font-medium uppercase tracking-wide">Availability</span>
                  <span className="text-xs font-extrabold text-amber-500 group-hover:text-amber-600">{tradeData.availabilityMessages} msg{tradeData.availabilityMessages !== 1 ? 's' : ''}</span>
                </div>
              )}
            </button>
            </Tip>

            {/* 💬 Direct chats (Quick Search bookings, no project) — the number is new messages */}
            <Tip text={t.tips.directChats} side="bottom">
            <button
              onClick={() => navigate('/dashboard/trade/direct-chats')}
              className="relative flex items-center justify-center w-9 h-9 rounded-xl bg-violet-50 hover:bg-violet-100 transition active:scale-95 flex-shrink-0"
              aria-label="Direct Chats"
            >
              <span className="text-xl leading-none select-none">💬</span>
              {unreadChats > 0 && (
                <span data-testid="direct-chats-badge" className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-violet-500 text-white text-[10px] font-extrabold flex items-center justify-center shadow border-2 border-white leading-none">
                  {unreadChats > 99 ? '99+' : unreadChats}
                </span>
              )}
            </button>
            </Tip>

            {/* 💵 Payment approved icon */}
            <Tip text={t.tips.payments} side="bottom">
            <button
              onClick={() => navigate('/dashboard/trade/payment-approved')}
              className="relative flex items-center justify-center w-9 h-9 rounded-xl bg-emerald-50 hover:bg-emerald-100 transition active:scale-95 flex-shrink-0"
              aria-label="Approved Payments"
            >
              <span className="text-xl leading-none select-none">💵</span>
              {paymentCount > 0 && (
                <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-emerald-500 text-white text-[10px] font-extrabold flex items-center justify-center shadow border-2 border-white leading-none">
                  {paymentCount > 99 ? '99+' : paymentCount}
                </span>
              )}
            </button>
            </Tip>

            {/* ⭐ Rate contractors button */}
            <Tip text={t.tips.rate} side="bottom">
            <button
              onClick={async () => {
                try {
                  const fresh = await getGradableContractors();
                  setGradableContractors(fresh);
                  if (fresh.length > 0) setGradeOpen(true);
                } catch {}
              }}
              className="relative flex items-center justify-center w-9 h-9 rounded-xl bg-amber-50 hover:bg-amber-100 transition active:scale-95 flex-shrink-0"
              aria-label="Rate Contractors"
            >
              <span className="text-xl leading-none select-none">⭐</span>
              {gradableContractors.length > 0 && (
                <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-amber-500 text-white text-[10px] font-extrabold flex items-center justify-center shadow border-2 border-white leading-none">
                  {gradableContractors.length > 99 ? '99+' : gradableContractors.length}
                </span>
              )}
            </button>
            </Tip>

            <Tip text={t.tips.logOut} side="bottom">
              <button
                onClick={() => { logout(); navigate('/'); }}
                className="flex items-center gap-1 text-xs font-semibold text-red-500 hover:text-red-600 hover:bg-red-50 px-2 sm:px-3 py-2 rounded-xl transition"
              >
                🚪<span className="hidden sm:inline"> {t.logOut}</span>
              </button>
            </Tip>
          </div>
        </div>
      </nav>

      <main className="max-w-5xl mx-auto px-3 sm:px-6 py-6 sm:py-10">
        {/* No map position (the address lookup failed at sign-up): the pro is
            invisible to contractors and Find Jobs can't work — say so. */}
        {hasNoMapPosition(tradeData) && (
          <div role="alert" className="mb-6 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-800">
            <p className="font-bold">⚠️ {t.noPosition.title}</p>
            <p className="mt-0.5">{t.noPosition.body}</p>
          </div>
        )}
        {/* A new job matches the last search (checked once an hour) */}
        <NewMatchesBanner className="mb-6" />
        {/* No hourly rate (an account from before the rate was mandatory, or a
            rate of 0): no job can be booked — the trade pro is the only one who
            can fix it, and nothing told them. */}
        {tradeData && !(Number(tradeData.hourlyRate) > 0) && (
          <div role="alert" className="mb-6 rounded-2xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800">
            <p className="font-bold">⚠️ {t.noRate.title}</p>
            <p className="mt-0.5">{t.noRate.body}</p>
          </div>
        )}
        {activeView === 'schedule' && (
          <div>
            <div className="mb-8">
              <h1 className="text-2xl font-extrabold text-slate-800">{t.schedule.title}</h1>
              <p className="text-slate-500 text-sm mt-0.5">{t.schedule.desc}</p>
            </div>
            {dataLoading ? (
              <div className="flex items-center justify-center py-24">
                <div className="w-10 h-10 border-4 border-sky-200 border-t-sky-500 rounded-full animate-spin" />
              </div>
            ) : (
              <TradeSchedule
                initialBusyDays={tradeData?.busyDays || []}
                initialBookings={tradeData?.bookings || []}
                approvedDates={approvedDates}
                approvedOrders={approvedOrders}
                depositedRequests={depositedRequests}
                professionality={tradeData?.professionality ?? ''}
                hourlyRate={tradeData?.hourlyRate ?? null}
              />
            )}
          </div>
        )}
      </main>

      {modalOpen      && <TradeInfoModal onClose={() => setModalOpen(false)} />}
      {gradeOpen && (
        <ContractorGradesListModal
          contractors={gradableContractors}
          onClose={() => {
            setGradeOpen(false);
            snoozeGradePrompt();
            // Re-fetch so badge reflects any grades just submitted
            getGradableContractors()
              .then(setGradableContractors)
              .catch(() => {});
          }}
        />
      )}
    </div>
  );
}
