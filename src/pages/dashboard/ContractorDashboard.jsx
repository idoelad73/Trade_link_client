import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import Swal from 'sweetalert2';
import useAuthStore from '../../stores/authStore.js';
import useUIStore from '../../stores/uiStore.js';
import { logout } from '../../api/auth.js';
import { getSites, getSite, updateSite, getApplications, getPaymentApprovalsCount, getGradableTrades, getSiteDepositSummary, getPendingDeposits, updateRateComment, deleteRateComment } from '../../api/contractor.js';
import { TRADE_PROFESSIONALITIES } from '../../constants/trades.js';
import useTradeRate from '../../hooks/useTradeRate.js';
import ContractorInfoModal from '../../components/contractor/ContractorInfoModal.jsx';
import AddSiteModal from '../../components/contractor/AddSiteModal.jsx';
import ManageTradesModal from '../../components/contractor/ManageTradesModal.jsx';
import UpdateSitePhotoModal from '../../components/contractor/UpdateSitePhotoModal.jsx';
import DepositSummaryModal from '../../components/contractor/DepositSummaryModal.jsx';
import TradeGradesListModal from '../../components/contractor/TradeGradesListModal.jsx';
import RateCommentModal from '../../components/shared/RateCommentModal.jsx';
import SiteMessagesModal from '../../components/contractor/SiteMessagesModal.jsx';
import useLiveStore from '../../stores/liveStore.js';
import useDirectChatUnread from '../../hooks/useDirectChatUnread.js';
import { runTradeSearch, lastSearchOf, sliderDistance, sliderLimit, searchUnit } from '../../utils/savedSearch.js';
import NewMatchesBanner from '../../components/shared/NewMatchesBanner.jsx';
import Tip, { InfoTip } from '../../components/shared/Tip.jsx';

const content = {
  en: {
    tabs: {
      info:     'Contractor Info',
      addSite:  'Add Project',
      allSites: 'All Projects',
      receipts: 'Receipts',
    },
    role:   'Contractor',
    logOut: 'Log Out',
    allSites: {
      title:    'All Projects',
      subtitle: (n) => `${n} project${n !== 1 ? 's' : ''} registered`,
      addBtn:   'Add Project',
      empty:    { title: 'No projects yet', desc: 'Add your first construction project to get started.', btn: 'Add Your First Project' },
    },
    status:   { active: 'active', completed: 'completed', on_hold: 'on hold' },
    findTrade: {
      tradesLabel: 'Trades Needed',
      findBtn:     'Find',
      within:      'within',
      radius:      { title: 'Search Radius', desc: 'Maximum distance from your projects' },
      rateCommentTitle: 'Edit rate comments',
      rateCommentAdd:   'Add rate comments',
      tips: {
        radius:  'Only trade pros within this distance of the project are shown.',
        mi:      'Show distances in miles.',
        km:      'Show distances in kilometres.',
        rate:    'Hides trade pros who charge more per hour than this; drag fully right for any rate.',
        rating:  'Hides trade pros rated below this many stars; 0 shows everyone.',
      },
    },
    results: {
      title:      (trade, site) => `${trade} professionals near project "${site}"`,
      found:      (n) => `${n} professional${n !== 1 ? 's' : ''} found`,
      none:       'No professionals found in this area.',
      noLocation: 'Site location could not be determined from its address.',
      error:      'Search failed. Please try again.',
      distance:    'away',
      busy:        'Busy today',
      available:   'Available',
      scheduled:   'Scheduled',
      openCal:     'Schedule',
      close:       'Close Results',
    },
    tips: {
      nav: {
        info:     'Edit your company details and contact information.',
        addSite:  'Opens a form to create a new project and list the trades it needs.',
        allSites: 'Shows all your projects and the trade search tools.',
        receipts: 'See receipts for the deposits and payments you made.',
      },
      menu:         'Opens the menu with all dashboard sections.',
      payments:     'Review and approve the hours trade pros worked; the number shows how many are waiting.',
      grade:        'Rate trade pros who finished work on your projects; the number shows how many are waiting.',
      applications: 'See trade pros who applied, asked to reschedule or offered workers; the number shows pending ones.',
      directChats:  'Chat with trade pros you booked through the Quick Search (no project); the number shows new messages.',
      logOut:       'Signs you out of TradeLink on this device.',
      search:       'Finds pros of this trade near the project that needs it, using the filters below.',
      approveDeposit: 'Opens the deposit summary so you can place the refundable hold and let work start.',
      addSite:      'Opens a form to create a new project.',
      editProject:  'Change the project details or its trades, or delete the project.',
      messages:     'See every booking, deposit and payment message for this project.',
      workPlan:     'Open the day-by-day plan for the trade pros booked on this project.',
      photo:        'Upload or replace the photo shown on this project card.',
      chipHeld:     'The deposit for this trade is held; nothing more to do here.',
      chipFull:     'All workers are booked; click to review and place the refundable deposit.',
      chipSelected: 'Selected; click Find to search, or click again to unselect.',
      chipPick:     'Select this trade, then click Find to search for pros.',
      rateComment:  'Add or edit a note explaining the pay you offer for this trade.',
      find:         'Searches for pros of the selected trade within the chosen distance of this project.',
      addHours:     'Opens the project so you can add the job hours for this trade.',
    },
    needsHours: {
      title: (n) => `${n} booking${n !== 1 ? 's' : ''} can't get a deposit — job hours are missing`,
      text:  'The deposit is workers × hourly rate × job hours. These trades have no hours, so no deposit could be calculated and the trade professional can\'t start work. Add the hours and the deposit will appear here.',
      row:   (tradeName, proName) => `${tradeName} · ${proName}`,
      btn:   '⏱ Add hours',
      failed: 'Could not open the project. Please try again.',
    },
  },
  es: {
    tabs: {
      info:     'Info del Contratista',
      addSite:  'Agregar Proyecto',
      allSites: 'Todos los Proyectos',
      receipts: 'Recibos',
    },
    role:   'Contratista',
    logOut: 'Cerrar Sesión',
    allSites: {
      title:    'Todos los Proyectos',
      subtitle: (n) => `${n} proyecto${n !== 1 ? 's' : ''} registrado${n !== 1 ? 's' : ''}`,
      addBtn:   'Agregar Proyecto',
      empty:    { title: 'Sin proyectos aún', desc: 'Agrega tu primer proyecto de construcción para comenzar.', btn: 'Agregar Primer Proyecto' },
    },
    status:   { active: 'activo', completed: 'completado', on_hold: 'en pausa' },
    findTrade: {
      tradesLabel: 'Oficios Necesarios',
      findBtn:     'Buscar',
      within:      'en',
      radius:      { title: 'Radio de Búsqueda', desc: 'Distancia máxima desde tus proyectos' },
      rateCommentTitle: 'Editar comentarios de tarifa',
      rateCommentAdd:   'Agregar comentarios de tarifa',
      tips: {
        radius:  'Solo se muestran profesionales a esta distancia o menos del proyecto.',
        mi:      'Mostrar distancias en millas.',
        km:      'Mostrar distancias en kilómetros.',
        rate:    'Oculta a los profesionales que cobran más por hora; desliza al máximo para cualquier tarifa.',
        rating:  'Oculta a los profesionales con menos estrellas que esto; 0 muestra a todos.',
      },
    },
    results: {
      title:      (trade, site) => `Profesionales de ${trade} cerca del proyecto "${site}"`,
      found:      (n) => `${n} profesional${n !== 1 ? 'es' : ''} encontrado${n !== 1 ? 's' : ''}`,
      none:       'No se encontraron profesionales en esta área.',
      noLocation: 'No se pudo determinar la ubicación de la obra.',
      error:      'Error en la búsqueda. Inténtalo de nuevo.',
      distance:    'de distancia',
      busy:        'Ocupado hoy',
      available:   'Disponible',
      scheduled:   'Programado',
      openCal:     'Agendar',
      close:       'Cerrar Resultados',
    },
    tips: {
      nav: {
        info:     'Edita los datos de tu empresa y de contacto.',
        addSite:  'Abre un formulario para crear un proyecto nuevo e indicar los oficios que necesita.',
        allSites: 'Muestra todos tus proyectos y las herramientas de búsqueda de oficios.',
        receipts: 'Mira los recibos de los depósitos y pagos que hiciste.',
      },
      menu:         'Abre el menú con todas las secciones del panel.',
      payments:     'Revisa y aprueba las horas trabajadas por los profesionales; el número indica cuántas esperan.',
      grade:        'Califica a los profesionales que terminaron trabajos en tus proyectos; el número indica cuántos esperan.',
      applications: 'Mira a los profesionales que se postularon, pidieron reprogramar u ofrecieron trabajadores; el número indica los pendientes.',
      directChats:  'Chatea con los profesionales que reservaste por la Búsqueda Rápida (sin proyecto); el número indica mensajes nuevos.',
      logOut:       'Cierra tu sesión de TradeLink en este dispositivo.',
      search:       'Busca profesionales de este oficio cerca del proyecto que lo necesita, con los filtros de abajo.',
      approveDeposit: 'Abre el resumen del depósito para hacer la retención reembolsable y que empiece el trabajo.',
      addSite:      'Abre un formulario para crear un proyecto nuevo.',
      editProject:  'Cambia los datos del proyecto o sus oficios, o elimina el proyecto.',
      messages:     'Mira todos los mensajes de reservas, depósitos y pagos de este proyecto.',
      workPlan:     'Abre el plan diario de los profesionales reservados en este proyecto.',
      photo:        'Sube o cambia la foto que aparece en la tarjeta del proyecto.',
      chipHeld:     'El depósito de este oficio está retenido; no hay nada más que hacer aquí.',
      chipFull:     'Todos los trabajadores están reservados; haz clic para revisar y hacer el depósito reembolsable.',
      chipSelected: 'Seleccionado; haz clic en Buscar, o vuelve a hacer clic para quitarlo.',
      chipPick:     'Selecciona este oficio y luego haz clic en Buscar para encontrar profesionales.',
      rateComment:  'Agrega o edita una nota que explique el pago que ofreces por este oficio.',
      find:         'Busca profesionales del oficio seleccionado dentro de la distancia elegida de este proyecto.',
      addHours:     'Abre el proyecto para que agregues las horas del trabajo de este oficio.',
    },
    needsHours: {
      title: (n) => `${n} reserva${n !== 1 ? 's' : ''} sin depósito — faltan las horas del trabajo`,
      text:  'El depósito es trabajadores × tarifa por hora × horas del trabajo. Estos oficios no tienen horas, así que no se pudo calcular el depósito y el profesional no puede empezar a trabajar. Agrega las horas y el depósito aparecerá aquí.',
      row:   (tradeName, proName) => `${tradeName} · ${proName}`,
      btn:   '⏱ Agregar horas',
      failed: 'No se pudo abrir el proyecto. Inténtalo de nuevo.',
    },
  },
};

// ── Helpers ──────────────────────────────────────────────────────────────────
function formatDistance(meters, unit) {
  if (unit === 'km') return `${(meters / 1000).toFixed(1)} km`;
  return `${(meters / 1609.344).toFixed(1)} mi`;
}

function isBusyToday(busyDays = []) {
  const today = new Date();
  const key = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  return busyDays.includes(key);
}

// ── Professional result card ─────────────────────────────────────────────────
function ProCard({ pro, unit, t, siteName, tradeEntry = {}, onOpenCalendar }) {
  const busy        = isBusyToday(pro.busyDays);
  const siteBooking = pro.bookings?.find((b) => b.siteName === siteName);

  const formatBookingDate = (dateKey) =>
    new Date(dateKey + 'T12:00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

  const borderClass = siteBooking
    ? 'border-sky-200 bg-sky-50/30'
    : busy
      ? 'border-red-100'
      : 'border-emerald-100';

  return (
    <div className={`bg-white rounded-2xl border shadow-sm px-4 py-3 transition-all ${borderClass}`}>

      {/* Row 1: avatar + name + status + distance */}
      <div className="flex items-center gap-3">
        <div className="flex-shrink-0">
          {pro.photo
            ? <img src={pro.photo} alt={pro.fullName} className="w-10 h-10 rounded-xl object-cover object-top border border-slate-100" />
            : <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-sky-100 to-amber-100 flex items-center justify-center text-lg">🔧</div>
          }
        </div>
        <div className="flex-1 min-w-0">
          <p className="font-bold text-slate-800 text-sm truncate">{pro.fullName}</p>
          {siteBooking
            ? <p className="text-xs text-slate-400 truncate">📍 {pro.address}</p>
            : <p className="text-xs text-slate-300 italic truncate">Address visible after booking</p>
          }
        </div>
        <div className="flex flex-col items-end gap-1 flex-shrink-0">
          {siteBooking ? (
            <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-sky-100 text-sky-700 border border-sky-200 whitespace-nowrap">
              ✅ {formatBookingDate(siteBooking.dates?.[0])}
            </span>
          ) : (
            <span className={`text-xs font-semibold px-2 py-0.5 rounded-full whitespace-nowrap ${busy ? 'bg-red-100 text-red-600' : 'bg-green-100 text-green-600'}`}>
              {busy ? t.busy : t.available}
            </span>
          )}
          <span className="text-[10px] text-slate-400 whitespace-nowrap">
            {formatDistance(pro.distance, unit)} {t.distance}
          </span>
        </div>
      </div>

      {/* Row 2: rate + estimated cost + action button */}
      <div className="flex items-center gap-2 mt-2.5 flex-wrap">
        {pro.hourlyRate ? (
          <span className="text-xs text-slate-500">
            💰 <span className="font-extrabold text-amber-500">${pro.hourlyRate}/hr</span>
          </span>
        ) : (
          <span className="text-xs text-slate-300 italic">No rate</span>
        )}
        {tradeEntry.budgetType === 'hours' && tradeEntry.totalHours && pro.hourlyRate && (
          <span className="text-xs bg-emerald-50 border border-emerald-200 text-emerald-700 font-semibold px-2 py-0.5 rounded-lg">
            {tradeEntry.totalHours}h × ${pro.hourlyRate} = <span className="font-extrabold">${tradeEntry.totalHours * pro.hourlyRate}</span>
          </span>
        )}
        <div className="ml-auto flex-shrink-0">
          <button
            onClick={() => onOpenCalendar(pro._id)}
            className="flex items-center gap-1 text-xs font-semibold text-orange-600 bg-orange-50 hover:bg-orange-100 border border-orange-200 px-3 py-1.5 rounded-xl transition active:scale-95"
          >
            📅 {t.openCal}
          </button>
        </div>
      </div>
    </div>
  );
}

function fmtDate(dateKey) {
  if (!dateKey) return null;
  const [y, m, d] = dateKey.split('-');
  return `${m}/${d}/${y}`;
}

// ── Site card with per-site trade picker ─────────────────────────────────────
function SiteCard({ site, t, displayDist, selectedTrade, onSelectTrade, onFind, onManageTrades, onUpdatePhoto, onWorkPlan, onEditRateComment, onSiteMessages, onOpenDeposit, searchState }) {
  const statusLabel   = t.status[site.status] ?? site.status;
  const isSearching   = searchState?.loading;
  const hasNoTrades   = !site.tradesNeeded?.length;
  const hasAssigned   = site.tradesNeeded?.some((tr) => tr.assigned);

  return (
    <div className={`bg-white/80 backdrop-blur-sm rounded-2xl shadow-sm hover:shadow-md transition-shadow overflow-hidden flex flex-col ${
      hasNoTrades
        ? 'border-2 border-red-300 ring-2 ring-red-200'
        : 'border border-amber-100'
    }`}>
      {/* Photo / placeholder */}
      <div className="relative">
        {site.photo
          ? <img src={site.photo} alt={site.name} className="w-full h-36 object-cover" />
          : (
            <div className="w-full h-36 bg-gradient-to-br from-amber-50 to-sky-50 flex items-center justify-center text-4xl">
              {site.type === 'residential' ? '🏠' : '🏢'}
            </div>
          )}
        {/* Manage trades button — top-right corner */}
        <Tip text={t.tips.editProject} side="bottom" className="!absolute top-2 right-2 z-10">
          <button
            type="button"
            onClick={() => onManageTrades(site)}
            aria-label="Edit project"
            className="flex items-center gap-1 bg-white/90 hover:bg-white border border-slate-200 text-slate-600 hover:text-amber-600 text-xs font-semibold px-2.5 py-1 rounded-xl shadow-sm transition-all active:scale-95"
          >
            ✏️ Edit project
          </button>
        </Tip>
        {/* Messages status — sits directly under the Trades button. Read-only
            audit trail of everything that happened on this project. */}
        <Tip text={t.tips.messages} side="bottom" className="!absolute top-11 right-2">
          <button
            type="button"
            onClick={() => onSiteMessages(site)}
            aria-label="Messages status for this project"
            className="flex items-center gap-1 bg-white/90 hover:bg-white border border-slate-200 text-slate-600 hover:text-orange-600 text-xs font-semibold px-2.5 py-1 rounded-xl shadow-sm transition-all active:scale-95"
          >
            📬 Messages
          </button>
        </Tip>
        {/* Work Plan button — top-left corner, shown when at least one trade is assigned */}
        {hasAssigned && (
          <Tip text={t.tips.workPlan} side="bottom" className="!absolute top-2 left-2 z-10">
            <button
              type="button"
              onClick={() => onWorkPlan(site._id)}
              aria-label="Work Plan"
              className="flex items-center gap-1 bg-emerald-500 hover:bg-emerald-400 text-white text-xs font-semibold px-2.5 py-1 rounded-xl shadow-sm transition-all active:scale-95"
            >
              📋 Work Plan
            </button>
          </Tip>
        )}
        {/* Update photo button — bottom-left corner */}
        <Tip text={t.tips.photo} className="!absolute bottom-2 left-2">
          <button
            type="button"
            onClick={() => onUpdatePhoto(site)}
            aria-label="Update Photo"
            className="flex items-center gap-1 bg-white/90 hover:bg-white border border-slate-200 text-slate-600 hover:text-sky-600 text-xs font-semibold px-2.5 py-1 rounded-xl shadow-sm transition-all active:scale-95"
          >
            📷 Photo
          </button>
        </Tip>
        {/* No-trades badge */}
        {hasNoTrades && (
          <div className="absolute top-2 left-2 flex items-center gap-1 bg-red-500 text-white text-xs font-bold px-2.5 py-1 rounded-xl shadow">
            ⚠️ No trades
          </div>
        )}
      </div>

      <div className="p-4 flex flex-col flex-1">
        <div className="flex items-start justify-between gap-2 mb-2">
          <div className="min-w-0">
            <h3 className="font-bold text-slate-800 text-sm leading-tight">{site.name}</h3>
            {/* City · ZIP — older projects without a zip field fall back to the ZIP in their address */}
            {(() => {
              const zip  = site.zip || site.address?.match(/\b\d{5}(?:-\d{4})?\b/)?.[0] || '';
              const city = site.city || '';
              if (!zip && !city) return null;
              return (
                <p className="text-xs text-slate-400 mt-0.5 truncate">
                  📍 {city}{city && zip ? ' · ' : ''}{zip && <span className="font-semibold text-slate-500">{zip}</span>}
                </p>
              );
            })()}
          </div>
          <span className={`flex-shrink-0 text-xs font-semibold px-2.5 py-0.5 rounded-full border capitalize ${
            site.type === 'residential' ? 'bg-sky-50 text-sky-600 border-sky-200' : 'bg-amber-50 text-amber-600 border-amber-200'
          }`}>
            {site.type}
          </span>
        </div>

        {hasAssigned && <p className="text-xs text-slate-500 mb-3 leading-relaxed">📍 {site.address}</p>}

        {/* Per-site trade picker */}
        {!hasNoTrades && (
          <div className="mb-3">
            <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-2">
              {t.findTrade.tradesLabel}
            </p>
            <div className="flex flex-wrap gap-2">
              {site.tradesNeeded.map((tr) => {
                console.log(`[trade-card] site="${site.name}" trade="${tr.name}" requiredDate="${tr.requiredDate}" workers_no=${tr.workers_no}`);
                const isSelected    = selectedTrade === tr.name;
                const isAssigned    = tr.assigned;
                const hasWorkers    = tr.workers_no !== null && tr.workers_no !== undefined;
                // workers_no is the FIXED TOTAL needed (never decremented) — `assigned` is the
                // server-derived "fully staffed" flag (true once approved workers reach that
                // total), so it's the only reliable signal that every slot has been filled.
                const isFull        = isAssigned;
                const isDepositHeld = tr.depositHeld === true;
                const dateLabel     = fmtDate(tr.requiredDate);
                return (
                  // Relative wrapper so the rate-comment badge can sit on the
                  // chip's corner as a SIBLING button. It used to be a
                  // <span role="button"> nested inside the chip <button>, which
                  // is invalid HTML (nested interactive content) and did not
                  // reliably fire its click handler.
                  <div key={tr.name} className="relative">
                  <Tip text={isDepositHeld ? t.tips.chipHeld : isFull ? t.tips.chipFull : isSelected ? t.tips.chipSelected : t.tips.chipPick}>
                  <button
                    type="button"
                    onClick={() => {
                      if (isDepositHeld) return; // deposit done, no action
                      if (isFull) {
                        console.log('[deposit-click] trade card clicked, siteId=', site._id);
                        getSiteDepositSummary(site._id)
                          .then((summary) => {
                            console.log('[deposit-click] summary:', summary);
                            if (summary.total > 0) onOpenDeposit?.({ siteId: site._id, ...summary });
                          })
                          .catch((err) => console.error('[deposit-click] error:', err));
                      } else {
                        onSelectTrade(site._id, isSelected ? null : tr.name);
                      }
                    }}
                    className={`flex flex-col items-start gap-1 px-2.5 py-2 rounded-xl border-2 text-xs font-semibold transition-all duration-150 active:scale-95 ${
                      isDepositHeld
                        ? 'bg-emerald-500 border-emerald-500 text-white shadow shadow-emerald-100 cursor-default'
                        : isFull
                          ? 'bg-orange-400 border-orange-400 text-white shadow shadow-orange-100 hover:bg-orange-500 cursor-pointer'
                          : isSelected
                            ? 'bg-orange-500 border-orange-500 text-white shadow shadow-orange-200'
                            : isAssigned
                              ? 'bg-amber-50 border-amber-300 text-amber-800 hover:border-amber-400 hover:bg-amber-100'
                              : 'bg-white border-amber-200 text-amber-700 hover:border-orange-300 hover:bg-orange-50'
                    }`}
                  >
                    {/* Row 1: name */}
                    <span className="flex items-center gap-1 leading-none">
                      {isDepositHeld && <span className="text-[10px]">✅</span>}
                      {!isDepositHeld && isFull     && <span className="text-[10px]">🔒</span>}
                      {!isDepositHeld && isAssigned && !isFull && <span className="text-[10px]">⚡</span>}
                      {tr.name}
                    </span>
                    {isDepositHeld && (
                      <span className="flex items-center gap-1 flex-wrap">
                        <span className="text-[10px] font-bold text-white/90 bg-white/20 px-1.5 py-0.5 rounded-md leading-none">
                          Deposit held
                        </span>
                        {tr.depositAmount != null && (
                          <span className="text-[10px] font-extrabold text-white bg-white/25 px-1.5 py-0.5 rounded-md leading-none">
                            ${tr.depositAmount}
                          </span>
                        )}
                      </span>
                    )}
                    {/* Row 2: budget + date + workers badges */}
                    <span className="flex items-center gap-1 flex-wrap">
                        {tr.budgetType === 'amount' && tr.maxAmount && (
                          <span className={`font-bold px-1.5 py-0.5 rounded-md text-[10px] leading-none ${isFull || isSelected ? 'bg-white/25 text-white' : 'bg-emerald-50 text-emerald-600 border border-emerald-200'}`}>
                            💰 ${tr.maxAmount}
                          </span>
                        )}
                        {tr.budgetType === 'hours' && tr.totalHours && (
                          <span className={`font-bold px-1.5 py-0.5 rounded-md text-[10px] leading-none ${isFull || isSelected ? 'bg-white/25 text-white' : 'bg-violet-50 text-violet-600 border border-violet-200'}`}>
                            ⏱ {tr.totalHours}h
                          </span>
                        )}
                        {tr.budgetType === 'hours' && tr.totalWorkingHrs != null && tr.workers_no > 0 && (
                          <span className={`font-bold px-1.5 py-0.5 rounded-md text-[10px] leading-none ${isFull || isSelected ? 'bg-white/25 text-white' : 'bg-indigo-50 text-indigo-600 border border-indigo-200'}`}>
                            🕐 {tr.totalWorkingHrs}h total
                          </span>
                        )}
                        {dateLabel ? (
                          <span className={`font-bold px-1.5 py-0.5 rounded-md text-[10px] leading-none ${isFull || isSelected ? 'bg-white/25 text-white' : 'bg-sky-50 text-sky-600 border border-sky-200'}`}>
                            📅 {dateLabel}
                          </span>
                        ) : (
                          <span className={`px-1.5 py-0.5 rounded-md text-[10px] leading-none ${isFull || isSelected ? 'text-white/50' : 'text-slate-300 border border-dashed border-slate-200'}`}>
                            📅 –
                          </span>
                        )}
                        {hasWorkers && (
                          <span className={`font-bold px-1.5 py-0.5 rounded-md text-[10px] leading-none ${
                            isFull || isSelected
                              ? 'bg-white/25 text-white'
                              : tr.workers_no === 0
                                ? 'bg-orange-50 text-orange-600 border border-orange-200'
                                : tr.workers_no <= 1
                                  ? 'bg-amber-50 text-amber-600 border border-amber-300'
                                  : 'bg-blue-50 text-blue-600 border border-blue-200'
                          }`}>
                            👷 {tr.workers_no}
                          </span>
                        )}
                      </span>
                  </button>
                  </Tip>

                  {/* Rate comments — corner badge, so the chip stays compact. Always
                      shown so the contractor can add / edit / delete at any time;
                      faded when there is no comment yet. */}
                  <Tip text={t.tips.rateComment} className="!absolute -top-2 -right-2 z-10">
                  <button
                    type="button"
                    aria-label={tr.rateComment?.trim()
                      ? (t.findTrade?.rateCommentTitle ?? 'Edit rate comments')
                      : (t.findTrade?.rateCommentAdd ?? 'Add rate comments')}
                    aria-label={`Rate comments for ${tr.name}`}
                    onClick={(e) => { e.stopPropagation(); onEditRateComment?.(site, tr); }}
                    className={`w-6 h-6 rounded-full bg-white border-2 text-[11px] leading-none flex items-center justify-center shadow-sm hover:bg-amber-100 hover:scale-110 transition active:scale-95 z-10 ${
                      tr.rateComment?.trim() ? 'border-amber-400' : 'border-slate-200 opacity-50 hover:opacity-100'
                    }`}
                  >
                    💬
                  </button>
                  </Tip>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div className="mt-auto pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${
              hasNoTrades            ? 'bg-red-100 text-red-600'    :
              site.status === 'active'    ? 'bg-green-100 text-green-600' :
              site.status === 'completed' ? 'bg-blue-100 text-blue-600'  :
                                            'bg-yellow-100 text-yellow-600'
            }`}>
              {hasNoTrades ? 'inactive' : statusLabel}
            </span>
            <span className="text-xs text-slate-400">{new Date(site.createdAt).toLocaleDateString()}</span>
          </div>

          {selectedTrade && (
            <Tip text={t.tips.find}>
            <button
              onClick={() => onFind(site, selectedTrade)}
              disabled={isSearching}
              className="flex items-center gap-1.5 bg-gradient-to-r from-orange-500 to-amber-400 hover:from-orange-400 disabled:opacity-60 text-white text-xs font-bold px-3 py-1.5 rounded-xl shadow shadow-orange-200 transition-all active:scale-95"
            >
              {isSearching ? (
                <span className="w-3 h-3 border-2 border-white/40 border-t-white rounded-full animate-spin" />
              ) : '🔍'}
              {t.findTrade.findBtn}
              <span className="font-normal opacity-80 hidden sm:inline">{t.findTrade.within} {displayDist}</span>
            </button>
            </Tip>
          )}
        </div>
      </div>
    </div>
  );
}

const MAX_RATE = 300;

// ── Trade typeahead search bar ────────────────────────────────────────────────
function TradeSearchBar({ tradeTypes, tradeFilter, setTradeFilter, onSearch, lang }) {
  const [input, setInput]   = useState(tradeFilter);
  const [open,  setOpen]    = useState(false);
  const typicalRate         = useTradeRate(tradeFilter);

  const filtered = input.length > 0
    ? tradeTypes.filter((t) => t.toLowerCase().startsWith(input.toLowerCase()))
    : tradeTypes;

  const select = (type) => {
    setInput(type);
    setTradeFilter(type);
    setOpen(false);
  };

  const clear = () => {
    setInput('');
    setTradeFilter('');
    setOpen(false);
  };

  return (
    <div className="mb-5">
      <div className="flex items-center justify-between mb-2">
        <div>
          <h3 className="text-sm font-bold text-slate-700">🔧 Trade Type</h3>
          <p className="text-xs text-slate-400 mt-0.5">Type to filter — select a trade then search</p>
        </div>
        {tradeFilter && (
          <button onClick={clear} className="text-xs font-semibold text-slate-400 hover:text-slate-600 px-2 py-1 rounded-lg hover:bg-slate-100 transition">
            ✕ Clear
          </button>
        )}
      </div>

      <div className="flex flex-col sm:flex-row gap-2">
        {/* Typeahead input */}
        <div className="relative flex-1 sm:max-w-xs">
          <input
            type="text"
            value={input}
            onChange={(e) => { setInput(e.target.value); setTradeFilter(''); setOpen(true); }}
            onFocus={() => setOpen(true)}
            onBlur={() => setTimeout(() => setOpen(false), 150)}
            placeholder="e.g. Painter, Plumber…"
            className="w-full bg-white border-2 border-orange-100 focus:border-orange-300 rounded-xl px-3 py-2 text-sm font-semibold text-slate-700 outline-none transition placeholder:font-normal placeholder:text-slate-300"
          />
          {open && filtered.length > 0 && (
            <div className="absolute top-full mt-1 w-full bg-white border border-slate-200 rounded-xl shadow-lg z-20 max-h-48 overflow-y-auto">
              {filtered.map((type) => (
                <button
                  key={type}
                  type="button"
                  onMouseDown={() => select(type)}
                  className={`w-full text-left px-3 py-2 text-sm font-medium transition hover:bg-orange-50 ${
                    type === tradeFilter ? 'bg-orange-50 text-orange-600 font-semibold' : 'text-slate-700'
                  }`}
                >
                  {type}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Search button */}
        <Tip text={(content[lang] ?? content.en).tips.search}>
        <button
          onClick={() => onSearch(tradeFilter || input.trim())}
          disabled={!input.trim()}
          className="flex items-center justify-center gap-2 bg-gradient-to-r from-orange-500 to-amber-400 hover:from-orange-400 disabled:opacity-40 disabled:cursor-not-allowed text-white text-sm font-bold px-5 py-2 rounded-xl shadow shadow-orange-200 transition-all active:scale-95 whitespace-nowrap"
        >
          🔍 Search for Trade
        </button>
        </Tip>
      </div>

      {typicalRate && (
        <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-sky-700 bg-sky-50 border border-sky-200 px-3 py-1.5 rounded-xl">
          📊 {lang === 'es' ? `Tarifa típica de ${tradeFilter}:` : `Typical ${tradeFilter} rate:`}
          <span className="font-extrabold">${typicalRate.rateLow}–{typicalRate.rateHigh}/hr</span>
        </p>
      )}
    </div>
  );
}

// ── Shared filters panel ─────────────────────────────────────────────────────
function DistancePanel({ unit, setUnit, distance, setDistance, maxRate, setMaxRate, minRating, setMinRating, t }) {
  // The radius that is searched: the slider's number in the chosen unit. (With
  // km it used to show the number converted — "40 km" — while 25 km was searched.)
  const displayDist = `${distance} ${unit}`;
  const rateLabel   = maxRate >= MAX_RATE ? 'Any rate' : `Up to $${maxRate}/hr`;
  const rateActive  = maxRate < MAX_RATE;
  const ratePct     = (maxRate / MAX_RATE) * 100;
  const ratingPct   = (minRating / 5) * 100;

  return (
    <div className="space-y-6">

      {/* Distance */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <div>
            <h3 className="text-sm font-bold text-slate-700">{t.radius.title}<InfoTip text={t.tips?.radius} /></h3>
            <p className="text-xs text-slate-400 mt-0.5">{t.radius.desc}</p>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-2xl font-extrabold text-orange-500">{displayDist}</span>
            <div className="flex items-center bg-slate-100 rounded-xl p-0.5">
              {['mi', 'km'].map((u) => (
                <Tip key={u} text={t.tips?.[u]}>
                  <button onClick={() => setUnit(u)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all duration-150 ${
                      unit === u ? 'bg-white text-orange-500 shadow-sm' : 'text-slate-400 hover:text-slate-600'
                    }`}>
                    {u}
                  </button>
                </Tip>
              ))}
            </div>
          </div>
        </div>
        <input
          type="range" min={5} max={200} step={5} value={distance}
          onChange={(e) => setDistance(Number(e.target.value))}
          className="w-full h-2 rounded-full appearance-none cursor-pointer"
          style={{ background: `linear-gradient(to right, #f97316 0%, #f97316 ${((distance - 5) / 195) * 100}%, #fed7aa ${((distance - 5) / 195) * 100}%, #fed7aa 100%)` }}
        />
        <div className="flex justify-between text-xs text-slate-400 mt-1 px-0.5">
          <span>5 {unit}</span><span>200 {unit}</span>
        </div>
      </div>

      <div className="border-t border-slate-100" />

      {/* Max trade rate */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <div>
            <h3 className="text-sm font-bold text-slate-700">💰 Trade Rate<InfoTip text={t.tips?.rate} /></h3>
            <p className="text-xs text-slate-400 mt-0.5">Maximum hourly rate to show</p>
          </div>
          <span className={`text-lg font-extrabold ${rateActive ? 'text-emerald-500' : 'text-slate-400'}`}>
            {rateLabel}
          </span>
        </div>
        <input
          type="range" min={0} max={MAX_RATE} step={5} value={maxRate}
          onChange={(e) => setMaxRate(Number(e.target.value))}
          className="w-full h-2 rounded-full appearance-none cursor-pointer"
          style={{ background: `linear-gradient(to right, #10b981 0%, #10b981 ${ratePct}%, #d1fae5 ${ratePct}%, #d1fae5 100%)` }}
        />
        <div className="flex justify-between text-xs text-slate-400 mt-1 px-0.5">
          <span>$0/hr</span><span>Any</span>
        </div>
      </div>

      <div className="border-t border-slate-100" />

      {/* Min rating */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <div>
            <h3 className="text-sm font-bold text-slate-700">⭐ Trade Rating<InfoTip text={t.tips?.rating} /></h3>
            <p className="text-xs text-slate-400 mt-0.5">Minimum grade to show</p>
          </div>
          <span className={`text-lg font-extrabold ${minRating > 0 ? 'text-amber-500' : 'text-slate-400'}`}>
            {minRating > 0 ? `${minRating}★ & up` : 'Any'}
          </span>
        </div>
        <input
          type="range" min={0} max={5} step={1} value={minRating}
          onChange={(e) => setMinRating(Number(e.target.value))}
          className="w-full h-2 rounded-full appearance-none cursor-pointer"
          style={{ background: `linear-gradient(to right, #f59e0b 0%, #f59e0b ${ratingPct}%, #fde68a ${ratingPct}%, #fde68a 100%)` }}
        />
        <div className="flex justify-between text-xs text-slate-400 mt-1 px-0.5">
          <span>Any</span>
          <div className="flex gap-3.5 text-slate-300">
            {[1,2,3,4,5].map(n => <span key={n}>{n}</span>)}
          </div>
          <span>⭐ 5</span>
        </div>
      </div>

    </div>
  );
}


// ── Dashboard ────────────────────────────────────────────────────────────────
export default function ContractorDashboard() {
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const lang = useUIStore((s) => s.lang);
  const t = content[lang];

  const NAV_ITEMS = [
    { id: 'info',     label: t.tabs.info,     icon: '👤', modal: true  },
    { id: 'addSite',  label: t.tabs.addSite,  icon: '➕', modal: true  },
    { id: 'allSites', label: t.tabs.allSites, icon: '🏗️', modal: false },
    { id: 'receipts', label: t.tabs.receipts, icon: '🧾', modal: false, route: '/dashboard/contractor/receipts' },
  ];

  const [sidebarOpen,  setSidebarOpen]  = useState(false);
  const [activeView,   setActiveView]   = useState('allSites');
  const [openModal,    setOpenModal]    = useState(null);
  const [sites,        setSites]        = useState([]);
  const [sitesLoading, setSitesLoading] = useState(false);
  // The search filters start as they were in this contractor's last search —
  // "Refine search" on an empty results page comes back here, and used to find
  // every filter back at its default.
  const [lastSearch] = useState(() => lastSearchOf('trades'));
  const [unit,         setUnit]         = useState(searchUnit(lastSearch?.unit));
  const [distance,     setDistance]     = useState(sliderDistance(lastSearch?.distance));
  const [maxRate,      setMaxRate]      = useState(sliderLimit(lastSearch?.maxRate, MAX_RATE, MAX_RATE));
  const [minRating,    setMinRating]    = useState(sliderLimit(lastSearch?.minRating, 0, 5));
  const [findingFor,   setFindingFor]   = useState(null); // { siteId, trade } while search is in-flight
  const [manageSite,   setManageSite]   = useState(null);
  const [photoSite,    setPhotoSite]    = useState(null);
  const [selection,            setSelection]            = useState(null);
  const [applicationsCount,    setApplicationsCount]    = useState(0);
  const [depositData,          setDepositData]          = useState(null); // { siteId, siteName, rows, total }
  // Deposit popups the contractor closed without paying: project id → the amount shown
  const dismissedDepositsRef = useRef(new Map());
  const paidDepositRef       = useRef(null);   // "project id:amount" of the deposit just paid
  const [pendingDeposits,      setPendingDeposits]      = useState([]);   // approved-but-unpaid deposits (stuck flow)
  const [needsHours,           setNeedsHours]           = useState([]);   // approved bookings with no deposit amount: the trade has no job hours
  const [pendingPayments,      setPendingPayments]      = useState(0);
  const unreadChats = useDirectChatUnread();   // direct-chat messages not read yet (the 💬 badge)
  const [gradableTrades,       setGradableTrades]       = useState(null); // null = modal closed
  const [gradableTradesCount,  setGradableTradesCount]  = useState(0);    // for badge
  const [gradeLoading,         setGradeLoading]         = useState(false);
  // … and so does the trade typed into Quick Search
  const [tradeFilter,          setTradeFilter]          = useState(
    lastSearch?.directSearch && TRADE_PROFESSIONALITIES.includes(lastSearch.trade) ? lastSearch.trade : '');
  const [rateCommentEdit,      setRateCommentEdit]      = useState(null); // { siteId, tradeName, text }
  const [messagesSite,         setMessagesSite]         = useState(null); // site whose messages modal is open

  const refreshApplicationCount = () =>
    getApplications()
      .then(({ applications = [], reschedules = [], workerOffers = [] }) =>
        // Badge = outstanding work only. getApplications now also returns
        // already-approved offers/reschedules so the contractor can review what
        // they actioned, so every array has to be filtered here — counting
        // .length would make the badge never clear.
        setApplicationsCount(
          applications.filter(a => a.status === 'pending').length +
          reschedules.filter(r => r.status === 'pending').length +
          workerOffers.filter(o => o.status === 'pending').length
        )
      ).catch(() => {});

  const refreshPaymentCount = () =>
    getPaymentApprovalsCount()
      .then((n) => setPendingPayments(n))
      .catch(() => {});

  const refreshPendingDeposits = () =>
    getPendingDeposits()
      .then(({ pending, needsHours }) => { setPendingDeposits(pending); setNeedsHours(needsHours); })
      .catch(() => {});

  // "Add hours" on a booking stuck without a deposit → open that project's editor
  const openProjectForHours = (siteId) => {
    const loaded = sites.find((s) => String(s._id) === String(siteId));
    if (loaded) return setManageSite(loaded);
    getSite(siteId)
      .then((site) => setManageSite(site))
      .catch(() => Swal.fire({ icon: 'error', text: t.needsHours.failed, customClass: { popup: 'rounded-3xl' } }));
  };

  // Opens the deposit popup for a project that is booked but has no deposit yet.
  //
  // Two rules protect a contractor who is in the middle of paying:
  //  1. A popup that is already open is NEVER replaced. This check also runs on
  //     every live update, and it used to re-point the open popup at another
  //     project while the card form still belonged to the first one — the hold
  //     was placed for one booking and reported for the other.
  //  2. `auto` (a live update): a popup the contractor closed is not opened
  //     again for the same amount. It used to come back on every live update.
  //     The "waiting on a deposit" banner still offers it.
  const checkAndShowDeposit = async (normalized, { auto = false } = {}) => {
    console.log('[deposit-check] checking', normalized.length, 'sites for fully-booked trades');
    // workers_no is the FIXED TOTAL needed and is never decremented — `assigned` is the
    // server-derived flag that flips true once committed workers reach that total, so
    // it's the correct "fully booked, ready for deposit" signal (not workers_no === 0).
    const candidates = normalized.filter((s) =>
      s.tradesNeeded?.some((t) => t.assigned === true && !t.depositHeld)
    );
    for (const site of candidates) {
      let summary;
      try {
        summary = await getSiteDepositSummary(site._id);
      } catch (err) {
        console.error('[deposit-check] error:', err);
        continue;
      }
      if (!(summary?.total > 0)) continue;
      if (auto && dismissedDepositsRef.current.get(String(site._id)) === summary.total) continue;
      console.log('[deposit-check] ✅ showing modal, total=$' + summary.total);
      setDepositData((open) => open ?? { siteId: site._id, ...summary });
      return;
    }
  };

  const refreshSites = ({ auto = false } = {}) =>
    getSites().then((loaded) => {
      const normalized = loaded.map((s) => ({
        ...s,
        tradesNeeded: (s.tradesNeeded || []).map((t) =>
          typeof t === 'string' ? { name: t, assigned: false } : t
        ),
      }));
      console.log('[refreshSites] sites after reload:',
        normalized.map(s => ({
          name: s.name,
          trades: s.tradesNeeded.map(t => ({ name: t.name, requiredDate: t.requiredDate, workers_no: t.workers_no })),
        }))
      );
      setSites(normalized);
      checkAndShowDeposit(normalized, { auto });
    }).catch(console.error);

  const liveVersion = useLiveStore((s) => s.messagesVersion);   // bumps on every message change

  // A booking / deposit / payment message changed → refresh badges, the
  // "place your deposit" alerts and the project cards right away
  useEffect(() => {
    if (!liveVersion) return;
    refreshApplicationCount();
    refreshPaymentCount();
    refreshPendingDeposits();
    refreshSites({ auto: true });
  }, [liveVersion]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSelectTrade = (siteId, trade) => {
    setSelection(trade ? { siteId, trade } : null);
  };

  const displayDist = `${distance} ${unit}`;   // the radius that is searched

  useEffect(() => {
    refreshApplicationCount();
    refreshPaymentCount();
    refreshPendingDeposits();
    getGradableTrades()
      .then(trades => {
        const count = trades?.length ?? 0;
        setGradableTradesCount(count);
        if (count) setGradableTrades(trades);
      })
      .catch(() => {});
  }, []);

  async function handleOpenGradeModal() {
    if (gradableTrades !== null) return; // modal already open
    setGradeLoading(true);
    try {
      const trades = await getGradableTrades();
      const count = trades?.length ?? 0;
      setGradableTradesCount(count);
      if (count) setGradableTrades(trades);
      // count === 0: do nothing — don't open an empty modal
    } catch {
      // keep existing count; don't open modal
    } finally {
      setGradeLoading(false);
    }
  }

  useEffect(() => {
    if (activeView === 'allSites') {
      setSitesLoading(true);
      getSites()
        .then((loaded) => {
          const normalized = loaded.map((s) => ({
            ...s,
            tradesNeeded: (s.tradesNeeded || []).map((t) =>
              typeof t === 'string' ? { name: t, assigned: false } : t
            ),
          }));
          setSites(normalized);

          checkAndShowDeposit(normalized);
        })
        .catch(console.error)
        .finally(() => setSitesLoading(false));
    }
  }, [activeView]);

  const handleNavClick = (item) => {
    if (item.route) { navigate(item.route); }
    else if (item.modal) { setOpenModal(item.id); }
    else { setActiveView(item.id); setOpenModal(null); }
  };

  const handleSiteCreated = (site) => {
    setSites((prev) => [site, ...prev]);
    setActiveView('allSites');
  };

  const handleTradesUpdated = (updatedSite) => {
    setSites((prev) => prev.map((s) => s._id === updatedSite._id ? updatedSite : s));
    // Hours may just have been added to a trade → a stuck booking can now be
    // priced, so re-check which deposits are waiting.
    refreshPendingDeposits();
  };

  const handleSearchForTrade = (query) => {
    if (!query) return;
    const trade = TRADE_PROFESSIONALITIES.find((t) => t.toLowerCase() === query.toLowerCase());
    // Search near the project that needs this trade — or, when none of them
    // lists it, near the first project. (A real trade that no project listed
    // used to be answered with "There is no such profession".)
    const site  = trade && (sites.find((s) => s.tradesNeeded?.some((tr) => tr.name === trade)) ?? sites[0]);
    if (site) return handleFind(site, trade, true);

    // Unknown trade (the search bar is only shown when there is a project to search near)
    Swal.fire({
      icon:  'error',
      title: lang === 'es' ? 'Oficio no encontrado' : 'Trade not found',
      text:  lang === 'es'
        ? `No existe el oficio "${query}". Por favor, elige otro.`
        : `There is no such profession as "${query}". Please choose again.`,
      showCloseButton:    true,
      confirmButtonText:  lang === 'es' ? 'Cerrar' : 'Close',
      confirmButtonColor: '#f59e0b',
      customClass: { popup: 'rounded-3xl' },
    });
  };

  const handleFind = async (site, trade, directSearch = false) => {
    const tradeEntry = site.tradesNeeded.find((t) => t.name === trade) || {};

    // No date guard: the trade comes from the project card itself, and a slot
    // without a requiredDate just searches without the date-availability filter.
    setSelection(null);
    setFindingFor({ siteId: site._id, trade });
    try {
      // Runs the search and remembers it as this contractor's last search —
      // the app then checks once an hour whether anyone new matches it
      const { path, state } = await runTradeSearch({
        siteId:      site._id,
        siteName:    site.name,
        siteAddress: site.address,
        trade,
        tradeEntry,
        distance,
        unit,
        maxRate:     maxRate < MAX_RATE ? maxRate : null,
        minRating:   minRating > 0 ? minRating : null,
        directSearch,
        mySiteNames: sites.map((s) => s.name),
      });
      navigate(path, { state });
    } catch (err) {
      const noLocation = err?.response?.status === 422;
      alert(noLocation
        ? (lang === 'es' ? 'No se pudo determinar la ubicación de la obra.' : 'Site location could not be determined from its address.')
        : (lang === 'es' ? 'Error en la búsqueda. Inténtalo de nuevo.' : 'Search failed. Please try again.')
      );
    } finally {
      setFindingFor(null);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-sky-50 via-yellow-50 to-amber-50 font-sans text-slate-800">

      {/* ── Mobile top bar ───────────────────────────────────────────────── */}
      <div className="sm:hidden sticky top-0 z-40 bg-white/80 backdrop-blur-md border-b border-yellow-100 shadow-sm flex items-center justify-between px-4 py-3">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-sky-400 to-amber-400 flex items-center justify-center shadow">
            <span className="text-white font-bold text-xs">T</span>
          </div>
          <span className="text-base font-bold text-sky-600 tracking-tight">TradeLink</span>
        </div>
        <div className="flex items-center gap-2">
          {(pendingPayments > 0 || applicationsCount > 0 || gradableTradesCount > 0 || unreadChats > 0) && (
            <span className="w-2 h-2 rounded-full bg-amber-400" />
          )}
          <Tip text={t.tips.menu} side="bottom">
            <button
              onClick={() => setSidebarOpen(true)}
              className="flex items-center justify-center w-9 h-9 rounded-xl bg-amber-50 text-amber-700 active:bg-amber-100 transition"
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
          <div className="flex items-center justify-between px-4 py-4 border-b border-slate-100 bg-gradient-to-r from-amber-50 to-white">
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
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-100 to-sky-100 flex items-center justify-center text-xl flex-shrink-0">🏗️</div>
            <div className="min-w-0">
              <p className="font-bold text-slate-800 text-sm truncate">{user?.companyName}</p>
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
                      isActive ? 'bg-amber-50 text-amber-700 border border-amber-200' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-800'
                    }`}>
                    <span className="text-base">{item.icon}</span>
                    <span>{item.label}</span>
                  </button>
                </Tip>
              );
            })}

            <div className="my-2 border-t border-slate-100" />

            <Tip text={t.tips.directChats} side="bottom" block>
            <button onClick={() => { navigate('/dashboard/contractor/direct-chats'); setSidebarOpen(false); }}
              className="flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-100 transition-all text-left w-full">
              <span className="text-base">💬</span>
              <span>{lang === 'es' ? 'Chats Directos' : 'Direct Chats'}</span>
              {unreadChats > 0 && (
                <span className="ml-auto text-xs font-extrabold text-violet-500">{unreadChats}</span>
              )}
            </button>
            </Tip>

            <Tip text={t.tips.payments} side="bottom" block>
            <button onClick={() => { navigate('/dashboard/contractor/payment-approvals'); setSidebarOpen(false); }}
              className="flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-100 transition-all text-left w-full">
              <span className="text-base">💵</span>
              <span>Payment Approvals</span>
              {pendingPayments > 0 && (
                <span className="ml-auto text-xs font-extrabold text-emerald-500">{pendingPayments}</span>
              )}
            </button>
            </Tip>

            <Tip text={t.tips.grade} side="bottom" block>
            <button onClick={() => { handleOpenGradeModal(); setSidebarOpen(false); }}
              disabled={gradeLoading}
              className="flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-100 transition-all text-left w-full disabled:opacity-60">
              <span className="text-base">{gradeLoading ? '⏳' : '⭐'}</span>
              <span>Grade Trades</span>
              {gradableTradesCount > 0 && (
                <span className="ml-auto text-xs font-extrabold text-amber-500">{gradableTradesCount}</span>
              )}
            </button>
            </Tip>

            <Tip text={t.tips.applications} block>
            <button onClick={() => { setSidebarOpen(false); navigate('/dashboard/contractor/applications'); }}
              className="flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-100 transition-all text-left w-full">
              <span className="text-base">📋</span>
              <span>Job Applications</span>
              {applicationsCount > 0 && (
                <span className="ml-auto text-xs font-extrabold text-orange-500">{applicationsCount}</span>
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
      <nav className="hidden sm:block sticky top-0 z-40 bg-white/80 backdrop-blur-md border-b border-yellow-100 shadow-sm">
        <div className="max-w-6xl mx-auto px-3 sm:px-6 flex items-center">

          <div className="flex items-center gap-2 py-3 sm:py-4 pr-4 sm:pr-8 border-r border-slate-100 mr-2 sm:mr-4 flex-shrink-0">
            <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-gradient-to-br from-sky-400 to-amber-400 flex items-center justify-center shadow">
              <span className="text-white font-bold text-xs sm:text-sm">T</span>
            </div>
            <span className="text-base sm:text-lg font-bold text-sky-600 tracking-tight hidden sm:block">TradeLink</span>
          </div>

          <div className="flex items-center flex-1 overflow-x-auto scrollbar-none">
            {NAV_ITEMS.map((item) => {
              const isActive = !item.modal && activeView === item.id;
              return (
                <Tip key={item.id} text={t.tips.nav[item.id]} side="bottom" className="flex-shrink-0">
                  <button onClick={() => handleNavClick(item)}
                    className={`flex items-center gap-1.5 px-2.5 sm:px-4 py-3 sm:py-4 text-xs sm:text-sm font-semibold border-b-2 transition-all duration-150 flex-shrink-0 ${
                      isActive ? 'border-amber-400 text-amber-600' : 'border-transparent text-slate-500 hover:text-slate-800 hover:border-slate-200'
                    }`}>
                    <span>{item.icon}</span>
                    <span className="hidden sm:inline">{item.label}</span>
                  </button>
                </Tip>
              );
            })}
          </div>

          <div className="flex items-center gap-2 pl-2 sm:pl-4 border-l border-slate-100 flex-shrink-0">

            {/* 💬 Direct chats (Quick Search bookings, no project) */}
            <Tip text={t.tips.directChats} side="bottom">
            <button
              onClick={() => navigate('/dashboard/contractor/direct-chats')}
              className="relative flex items-center justify-center w-9 h-9 rounded-xl bg-violet-50 hover:bg-violet-100 transition active:scale-95"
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

            {/* 💲 Payment approvals icon */}
            <Tip text={t.tips.payments} side="bottom">
            <button
              onClick={() => navigate('/dashboard/contractor/payment-approvals')}
              className="relative flex items-center justify-center w-9 h-9 rounded-xl bg-emerald-50 hover:bg-emerald-100 transition active:scale-95"
              aria-label="Payment Approvals"
            >
              <span className="text-xl leading-none select-none">💵</span>
              {pendingPayments > 0 && (
                <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-emerald-500 text-white text-[10px] font-extrabold flex items-center justify-center shadow border-2 border-white leading-none">
                  {pendingPayments > 99 ? '99+' : pendingPayments}
                </span>
              )}
            </button>
            </Tip>

            {/* ⭐ Grade your trades icon */}
            <Tip text={t.tips.grade} side="bottom">
            <button
              onClick={() => {
                if (gradableTrades !== null) return; // modal already visible
                handleOpenGradeModal();
              }}
              disabled={gradeLoading}
              aria-label="Grade your trades"
              className="relative flex items-center justify-center w-9 h-9 rounded-xl bg-amber-50 hover:bg-amber-100 transition active:scale-95 disabled:opacity-60 disabled:cursor-wait"
            >
              {gradeLoading ? (
                <span className="block w-4 h-4 rounded-full border-2 border-amber-400 border-t-transparent animate-spin" />
              ) : (
                <span className="text-xl leading-none select-none">⭐</span>
              )}
              {gradableTradesCount > 0 && (
                <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-amber-500 text-white text-[10px] font-extrabold flex items-center justify-center shadow border-2 border-white leading-none">
                  {gradableTradesCount > 99 ? '99+' : gradableTradesCount}
                </span>
              )}
            </button>
            </Tip>

            <Tip text={t.tips.applications} side="bottom">
            <button
              onClick={() => navigate('/dashboard/contractor/applications')}
              className="flex items-center gap-1.5 rounded-xl hover:bg-amber-50 px-1.5 sm:px-2 py-1 transition group"
              aria-label="Job Applications"
            >
              <div className="relative">
                <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-gradient-to-br from-amber-100 to-sky-100 flex items-center justify-center text-sm sm:text-base">🏗️</div>
                {applicationsCount > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-orange-500 text-white text-[10px] font-extrabold flex items-center justify-center shadow border-2 border-white leading-none animate-pulse">
                    {applicationsCount > 99 ? '99+' : applicationsCount}
                  </span>
                )}
              </div>
              <div className="hidden sm:block text-right">
                <p className="text-xs font-bold text-slate-700 leading-none">{user?.companyName}</p>
                {applicationsCount > 0
                  ? <p className="text-xs font-extrabold text-amber-500 mt-0.5">{applicationsCount} app{applicationsCount !== 1 ? 's' : ''}</p>
                  : <p className="text-xs text-slate-400 mt-0.5">{t.role}</p>
                }
              </div>
            </button>
            </Tip>
            <Tip text={t.tips.logOut} side="bottom">
              <button onClick={() => { logout(); navigate('/'); }}
                className="flex items-center gap-1 text-xs font-semibold text-red-500 hover:text-red-600 hover:bg-red-50 px-2 sm:px-3 py-2 rounded-xl transition">
                🚪<span className="hidden sm:inline"> {t.logOut}</span>
              </button>
            </Tip>
          </div>
        </div>
      </nav>

      <main className="max-w-6xl mx-auto px-3 sm:px-6 py-6 sm:py-10">

        {/* Someone new matches the last search (checked once an hour) */}
        <NewMatchesBanner className="mb-6" />

        {/* Missing-hours banner — approved bookings whose deposit can't be calculated
            because the project's trade has no job hours (saved before hours were mandatory) */}
        {needsHours.length > 0 && (
          <div role="alert" className="mb-6 bg-red-50 border border-red-200 rounded-2xl px-4 sm:px-5 py-4 space-y-3">
            <p className="text-sm font-bold text-red-700 flex items-center gap-2">
              ⚠️ {t.needsHours.title(needsHours.length)}
            </p>
            <p className="text-xs text-red-600 -mt-2">{t.needsHours.text}</p>
            <div className="space-y-2">
              {needsHours.map((item) => (
                <div key={item.messageId} className="flex items-center justify-between gap-3 bg-white border border-red-100 rounded-xl px-4 py-2.5">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-700 truncate">{item.siteName}</p>
                    <p className="text-xs text-slate-400 truncate">{t.needsHours.row(item.tradeName, item.tradeProName)}</p>
                  </div>
                  <Tip text={t.tips.addHours} className="flex-shrink-0">
                  <button
                    onClick={() => openProjectForHours(item.siteId)}
                    className="flex-shrink-0 text-xs font-bold px-3 py-1.5 rounded-xl bg-red-500 hover:bg-red-400 text-white shadow-sm shadow-red-200 transition active:scale-95"
                  >
                    {t.needsHours.btn}
                  </button>
                  </Tip>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Stuck-deposit banner — approved jobs where the Stripe deposit was never completed */}
        {pendingDeposits.length > 0 && (
          <div className="mb-6 bg-amber-50 border border-amber-200 rounded-2xl px-4 sm:px-5 py-4 space-y-3">
            <p className="text-sm font-bold text-amber-700 flex items-center gap-2">
              ⚠️ {pendingDeposits.length} job{pendingDeposits.length !== 1 ? 's' : ''} waiting on a deposit
            </p>
            <p className="text-xs text-amber-600 -mt-2">
              You approved these trades but never finished the deposit payment. The trade professional can't start work until this is completed.
            </p>
            <div className="space-y-2">
              {pendingDeposits.map((group) => (
                <div key={group.key} className="flex items-center justify-between gap-3 bg-white border border-amber-100 rounded-xl px-4 py-2.5">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-700 truncate">{group.siteName || 'Direct Request'}</p>
                    <p className="text-xs text-slate-400 truncate">
                      {group.rows.map((r) => r.tradeProName).join(', ')} · ${group.total.toFixed(2)} deposit
                    </p>
                  </div>
                  <Tip text={t.tips.approveDeposit} className="flex-shrink-0">
                  <button
                    onClick={() => setDepositData({
                      siteId:    group.siteId,
                      messageId: group.messageId,
                      siteName:  group.siteName,
                      rows:      group.rows,
                      total:     group.total,
                    })}
                    className="flex-shrink-0 text-xs font-bold px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-white shadow-sm shadow-amber-200 transition active:scale-95"
                  >
                    ✓ Approve
                  </button>
                  </Tip>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeView === 'allSites' && (
          <div>
            {sitesLoading ? (
              <div className="flex items-center justify-center py-20">
                <div className="w-10 h-10 border-4 border-amber-300 border-t-amber-500 rounded-full animate-spin" />
              </div>
            ) : sites.length === 0 ? (
              <div className="text-center py-20">
                <div className="text-6xl mb-4">🏗️</div>
                <h3 className="text-lg font-bold text-slate-700 mb-2">{t.allSites.empty.title}</h3>
                <p className="text-slate-400 text-sm mb-6">{t.allSites.empty.desc}</p>
                <Tip text={t.tips.addSite}>
                  <button onClick={() => setOpenModal('addSite')}
                    className="bg-gradient-to-r from-amber-500 to-sky-400 text-white text-sm font-semibold px-6 py-3 rounded-2xl shadow shadow-amber-200 transition hover:from-amber-400">
                    ➕ {t.allSites.empty.btn}
                  </button>
                </Tip>
              </div>
            ) : (
              <>
                {/* ── Section 1: Quick Trade Search ────────────────────────── */}
                <div className="mb-2">
                  <h1 className="text-xl sm:text-2xl font-extrabold text-slate-800">🔍 Quick Search for the Best Trades</h1>
                  <p className="text-slate-500 text-xs sm:text-sm mt-0.5">Type a trade and search across all your projects</p>
                </div>

                <div className="mb-6 bg-white/80 backdrop-blur-sm rounded-3xl border border-orange-100 shadow-md px-6 py-5">
                  <TradeSearchBar
                    tradeTypes={TRADE_PROFESSIONALITIES}
                    tradeFilter={tradeFilter}
                    setTradeFilter={setTradeFilter}
                    onSearch={handleSearchForTrade}
                    lang={lang}
                  />

                  <div className="border-t border-slate-100 mb-5" />

                  <DistancePanel
                    unit={unit} setUnit={setUnit}
                    distance={distance} setDistance={setDistance}
                    maxRate={maxRate} setMaxRate={setMaxRate}
                    minRating={minRating} setMinRating={setMinRating}
                    t={t.findTrade}
                  />
                </div>

                {/* ── Section 2: Search by Project ─────────────────────────── */}
                <div className="mb-4">
                  <h2 className="text-lg sm:text-xl font-extrabold text-slate-800">🏗️ Search for Trade by Project</h2>
                  <p className="text-slate-500 text-xs sm:text-sm mt-0.5">Pick a trade on a project card and click Find</p>
                </div>

                {/* ── All Projects header + Add button ─────────────────────── */}
                <div className="flex items-center justify-between gap-3 mb-4">
                  <div>
                    <h3 className="text-base sm:text-lg font-bold text-slate-700">{t.allSites.title}</h3>
                    <p className="text-slate-400 text-xs mt-0.5">{t.allSites.subtitle(sites.length)}</p>
                  </div>
                  <Tip text={t.tips.addSite} className="flex-shrink-0">
                    <button onClick={() => setOpenModal('addSite')}
                      className="flex-shrink-0 flex items-center gap-1.5 bg-gradient-to-r from-amber-500 to-sky-400 hover:from-amber-400 text-white text-xs sm:text-sm font-semibold px-3 sm:px-5 py-2 sm:py-2.5 rounded-2xl shadow shadow-amber-200 transition-all active:scale-[0.99]">
                      ➕ <span className="hidden xs:inline sm:inline">{t.allSites.addBtn}</span><span className="sm:hidden">Add</span>
                    </button>
                  </Tip>
                </div>

                {/* ── Project grid ─────────────────────────────────────────── */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                  {sites.map((site) => {
                    const autoTrade = tradeFilter && site.tradesNeeded?.some((tr) => tr.name === tradeFilter)
                      ? tradeFilter
                      : null;
                    const selectedTrade = autoTrade ?? (selection?.siteId === site._id ? selection.trade : null);
                    return (
                      <SiteCard
                        key={site._id}
                        site={site}
                        t={t}
                        displayDist={displayDist}
                        selectedTrade={selectedTrade}
                        onSelectTrade={handleSelectTrade}
                        onFind={handleFind}
                        onManageTrades={setManageSite}
                        onUpdatePhoto={setPhotoSite}
                        onWorkPlan={(siteId) => navigate(`/dashboard/contractor/work-plan/${siteId}`)}
                        onEditRateComment={(s, tr) => setRateCommentEdit({ siteId: s._id, tradeName: tr.name, text: tr.rateComment ?? '' })}
                        onSiteMessages={setMessagesSite}
                        onOpenDeposit={setDepositData}
                        searchState={findingFor?.siteId === site._id ? { loading: true } : null}
                      />
                    );
                  })}
                </div>
              </>
            )}
          </div>
        )}

      </main>

      {openModal === 'info'    && <ContractorInfoModal onClose={() => setOpenModal(null)} />}
      {openModal === 'addSite' && <AddSiteModal onClose={() => setOpenModal(null)} onCreated={handleSiteCreated} />}
      {manageSite && (
        <ManageTradesModal
          site={manageSite}
          onClose={() => setManageSite(null)}
          onUpdated={handleTradesUpdated}
          onDeleted={(id) => setSites((prev) => prev.filter((s) => s._id !== id))}
        />
      )}
      {photoSite && (
        <UpdateSitePhotoModal
          site={photoSite}
          onClose={() => setPhotoSite(null)}
          onUpdated={handleTradesUpdated}
        />
      )}

      {/* All messages for one project, opened from the card's 📬 Messages */}
      {messagesSite && (
        <SiteMessagesModal
          site={messagesSite}
          onClose={() => setMessagesSite(null)}
        />
      )}

      {/* Add / edit / delete a trade's rate explanation, opened from a chip's 💬 */}
      {rateCommentEdit && (
        <RateCommentModal
          tradeName={rateCommentEdit.tradeName}
          value={rateCommentEdit.text}
          onSave={async (text) => {
            try {
              const updated = text
                ? await updateRateComment(rateCommentEdit.siteId, rateCommentEdit.tradeName, text)
                : await deleteRateComment(rateCommentEdit.siteId, rateCommentEdit.tradeName);
              handleTradesUpdated(updated);
            } catch (err) {
              Swal.fire({ icon: 'error', title: 'Could not save the comment', text: err?.response?.data?.message ?? '', confirmButtonColor: '#f59e0b' });
              throw err;
            }
          }}
          onDelete={async () => {
            try {
              handleTradesUpdated(await deleteRateComment(rateCommentEdit.siteId, rateCommentEdit.tradeName));
            } catch (err) {
              Swal.fire({ icon: 'error', title: 'Could not delete the comment', confirmButtonColor: '#f59e0b' });
              throw err;
            }
          }}
          onClose={() => setRateCommentEdit(null)}
        />
      )}

      {depositData && (
        <DepositSummaryModal
          // One popup per booking: its card form can never be carried over to another one
          key={String(depositData.messageId || depositData.siteId)}
          siteId={depositData.siteId}
          messageId={depositData.messageId}
          siteName={depositData.siteName}
          rows={depositData.rows}
          total={depositData.total}
          onClose={() => {
            console.log('[deposit-modal] closed');
            // Closed without paying → a live update must not open it again.
            // (The payment form also calls onClose right after a success.)
            const paid = paidDepositRef.current === `${depositData.siteId}:${depositData.total}`;
            paidDepositRef.current = null;   // used once — a later deposit of the same amount is a new one
            if (depositData.siteId && !paid) dismissedDepositsRef.current.set(String(depositData.siteId), depositData.total);
            setDepositData(null);
          }}
          onSuccess={() => {
            console.log('[deposit-modal] onSuccess fired — clearing modal and refreshing sites');
            paidDepositRef.current = `${depositData.siteId}:${depositData.total}`;
            if (depositData.siteId) dismissedDepositsRef.current.delete(String(depositData.siteId));
            setDepositData(null);
            refreshPendingDeposits();
            refreshSites().then(() => console.log('[deposit-modal] refreshSites done — trade card should now be green'));
          }}
        />
      )}

      {/* Trade Grading — pops up automatically when ungraded trades exist */}
      {gradableTrades && (
        <TradeGradesListModal
          trades={gradableTrades}
          onClose={() => {
            setGradableTrades(null);
            // Re-fetch so badge reflects any grades just submitted
            getGradableTrades()
              .then(t => setGradableTradesCount(t?.length ?? 0))
              .catch(() => {});
          }}
        />
      )}
    </div>
  );
}
