import { useState, useEffect } from 'react';
import AddressField from '../shared/AddressField.jsx';
import Swal from 'sweetalert2';
import { updateSite, deleteSite, getSiteOpenItems } from '../../api/contractor.js';
import useUIStore from '../../stores/uiStore.js';
import { TRADE_PROFESSIONALITIES } from '../../constants/trades.js';
import RateCommentModal from '../shared/RateCommentModal.jsx';
import Intro from '../shared/Intro.jsx';
import Tip, { InfoTip } from '../shared/Tip.jsx';

const DAYS = {
  en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
  es: ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'],
};
const MONTHS = {
  en: ['January','February','March','April','May','June','July','August','September','October','November','December'],
  es: ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'],
};

function toDateKey(year, month, day) {
  return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function buildCalendar(year, month) {
  const firstDay    = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells = [];
  for (let i = 0; i < firstDay; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);
  return cells;
}

function formatDisplay(dateKey, lang) {
  return new Date(dateKey + 'T12:00:00').toLocaleDateString(lang === 'es' ? 'es-ES' : 'en-US', {
    weekday: 'short', year: 'numeric', month: 'long', day: 'numeric',
  });
}

const content = {
  en: {
    badge:       '🔧 Manage Trades',
    title:       'Edit project',
    current:     'Current Trades',
    noCurrent:   'No trades assigned — project is inactive.',
    available:   'Add a Trade',
    allAssigned: 'All trades are already assigned to this project.',
    warn:        'Removing all trades will mark this project as inactive.',
    btn:         { save: 'Save Changes', saving: 'Saving…', cancel: 'Cancel' },
    error:       'Failed to save. Please try again.',
    manageBtn:   'Manage Trade',
    lockedBtn:   'Booked — locked',
    projectName: 'Project Name',
    del: {
      title:     'Delete project',
      hint:      'You\'ll see any open bookings or deposits before anything is deleted.',
      btn:       'Delete project',
      confirmT:  'Delete this project?',
      confirmX:  (name) => `"${name}" will be removed permanently. This can't be undone.`,
      yes:       'Yes, delete',
      no:        'Cancel',
      blockedT:  'Can\'t delete this project',
      failed:    'Failed to delete the project. Please try again.',
      openTitle: 'This project still has open items',
      openText:  'Deleting will release the deposit holds and remove these bookings from the trade pros\' schedules:',
      blockText: 'A trade pro is still owed money. Settle the items marked ⚠️ before deleting:',
      settle:    'settle first',
      deleteAll: 'Delete',
      cancel:    'Cancel',
      close:     'Close',
    },
    nameError:   'Project name is required.',
    tradesError: 'A project needs at least one trade. Add a trade before saving.',
    location:    'Location',
    address:     'Street Address',
    addressHint: 'Kept private — trade pros only see city and ZIP until they are booked.',
    addressError:'Project street address is required.',
    zip:         'ZIP Code',
    city:        'City',
    optional:    '(optional)',
    zipError:    'Please enter a valid 5-digit US ZIP code.',
    budget: {
      title:      'Set Budget for',
      typeAmount: '💰 Total Amount',
      typeHours:  '⏱️ Total Hours',
      amountHint: 'Max amount ($)',
      hoursHint:  'Total hours',
      jobHoursHint: 'Job hours (for the deposit)',
      hoursNote:  'Hours are required — the deposit is workers × hourly rate × hours.',
      // Shown with "Total Amount": why the hours are still asked for
      hoursNoteAmount: 'Hours are required even with a total amount. The amount is the most you will pay for this trade; the deposit depends on the trade pro you book: workers × their hourly rate × these hours.',
      errHours:   'Enter the job hours — they are needed to calculate the deposit.',
      next:       'Next: Pick Date →',
      cancel:     'Cancel',
      comment:    '💬 Rate Comments',
      commentSet: '💬 Rate Comments ✓',
    },
    noHours: {
      badge:  'add hours',
      notice: (names) => `${names} ${names.includes(',') ? 'have' : 'has'} no job hours. Tap the trade, choose Manage Trade and add the hours — without them the deposit can't be calculated and the trade can't be booked.`,
    },
    datePick: {
      badge:   '📅 Required Date',
      title:   (name) => `Start date for ${name}`,
      hint:    'Tap a day to select the required start date',
      confirm: 'Add Trade',
      cancel:  'Cancel',
    },
    tradeInfo: {
      badge:         '📋 Trade Details',
      budgetLabel:   'Budget',
      workersLabel:  'Workers Needed',
      workersHint:   'Number of workers',
      dateLabel:     'Required Date',
      hint:        'Tap a day to change the date',
      errDate:     'Pick the start date for this trade.',
      approve:     '✅ Approve Trade',
      approved:    '✓ Approved',
      update:      'Update',
      cancel:      'Cancel',
      typeAmount:  '💰 Amount',
      typeHours:   '⏱ Hours',
      amountHint:  'Max amount ($)',
      hoursHint:   'Total hours',
    },
    help: {
      intro:          'Update the project\'s name, location and trades, then save — or delete the project at the bottom.',
      currentTip:     'Tap a trade to select it and use Manage Trade to edit it; × removes it from the project.',
      manageTip:      'Opens the selected trade so you can change its budget, workers and start date.',
      lockedTip:      "A trade pro is booked for this trade, so its date, hours, workers and budget are locked and it can't be removed.",
      availableTip:   'Tap a trade to add it to the project with a budget and start date.',
      deleteTip:      'Checks for open bookings or deposits first, then asks you to confirm.',
      saveTip:        'Saves the name, location and trade changes to this project.',
      openIntro:      'Review what is still open on this project before deciding to delete it.',
      deleteAllTip:   'Releases the deposit holds, removes these bookings and permanently deletes the project.',
      budgetIntro:    'Set the budget, job hours and number of workers for this trade, then pick its start date.',
      amountTip:      'Caps the total dollar amount you will pay for this trade (minimum $180). You also enter the job hours.',
      hoursTip:       'Caps the total number of hours you will pay for this trade.',
      commentTip:     'Optionally explain to trade pros how you set this rate.',
      nextTip:        'Keeps this budget and moves on to choosing the start date.',
      dateIntro:      'Pick the day you need this trade to start, then add it to the project.',
      addTradeTip:    'Adds this trade to the project with the chosen budget and start date.',
      tradeInfoIntro: 'Adjust this trade\'s budget, job hours, workers and start date, then update or approve it.',
      tiBudgetTip:    'Choose a total dollar cap (minimum $180) or a total-hours cap for this trade. The job hours are always required — the deposit is calculated from them.',
      tiDateTip:      'Tap a day to set when this trade must start. A start date is always required.',
      approveTip:     'Saves these details and marks the trade as approved for this project.',
      updateTip:      'Applies these changes to the trade — then press Save Changes to store them.',
    },
  },
  es: {
    badge:       '🔧 Gestionar Oficios',
    title:       'Editar proyecto',
    current:     'Oficios Actuales',
    noCurrent:   'Sin oficios asignados — la obra está inactiva.',
    available:   'Agregar un Oficio',
    allAssigned: 'Todos los oficios ya están asignados a esta obra.',
    warn:        'Eliminar todos los oficios marcará esta obra como inactiva.',
    btn:         { save: 'Guardar Cambios', saving: 'Guardando…', cancel: 'Cancelar' },
    error:       'Error al guardar. Inténtalo de nuevo.',
    projectName: 'Nombre del Proyecto',
    del: {
      title:     'Eliminar proyecto',
      hint:      'Verás las reservas o depósitos pendientes antes de eliminar nada.',
      btn:       'Eliminar proyecto',
      confirmT:  '¿Eliminar este proyecto?',
      confirmX:  (name) => `"${name}" se eliminará permanentemente. No se puede deshacer.`,
      yes:       'Sí, eliminar',
      no:        'Cancelar',
      blockedT:  'No se puede eliminar este proyecto',
      failed:    'Error al eliminar el proyecto. Inténtalo de nuevo.',
      openTitle: 'Este proyecto aún tiene pendientes',
      openText:  'Al eliminarlo se liberarán los depósitos retenidos y se quitarán estas reservas de las agendas de los profesionales:',
      blockText: 'Aún se le debe dinero a un profesional. Resuelve los puntos marcados ⚠️ antes de eliminar:',
      settle:    'resolver primero',
      deleteAll: 'Eliminar',
      cancel:    'Cancelar',
      close:     'Cerrar',
    },
    nameError:   'El nombre del proyecto es obligatorio.',
    tradesError: 'Un proyecto necesita al menos un oficio. Agrega un oficio antes de guardar.',
    location:    'Ubicación',
    address:     'Dirección',
    addressHint: 'Es privada — los profesionales solo ven la ciudad y el código postal hasta ser reservados.',
    addressError:'La dirección del proyecto es obligatoria.',
    zip:         'Código Postal (ZIP)',
    city:        'Ciudad',
    optional:    '(opcional)',
    zipError:    'Ingresa un código postal (ZIP) válido de 5 dígitos.',
    manageBtn:   'Gestionar Oficio',
    lockedBtn:   'Reservado — bloqueado',
    budget: {
      title:      'Establecer Presupuesto para',
      typeAmount: '💰 Monto Total',
      typeHours:  '⏱️ Horas Totales',
      amountHint: 'Monto máximo ($)',
      hoursHint:  'Total de horas',
      jobHoursHint: 'Horas del trabajo (para el depósito)',
      hoursNote:  'Las horas son obligatorias — el depósito es trabajadores × tarifa por hora × horas.',
      hoursNoteAmount: 'Las horas son obligatorias también con un monto total. El monto es lo máximo que pagarás por este oficio; el depósito depende del profesional que contrates: trabajadores × su tarifa por hora × estas horas.',
      errHours:   'Ingresa las horas del trabajo — se necesitan para calcular el depósito.',
      next:       'Siguiente: Elegir Fecha →',
      cancel:     'Cancelar',
      comment:    '💬 Comentarios de Tarifa',
      commentSet: '💬 Comentarios de Tarifa ✓',
    },
    noHours: {
      badge:  'agregar horas',
      notice: (names) => `${names} no ${names.includes(',') ? 'tienen' : 'tiene'} horas de trabajo. Toca el oficio, elige Gestionar Oficio y agrega las horas — sin ellas no se puede calcular el depósito ni reservar el oficio.`,
    },
    datePick: {
      badge:   '📅 Fecha Requerida',
      title:   (name) => `Fecha de inicio para ${name}`,
      hint:    'Toca un día para seleccionar la fecha de inicio requerida',
      confirm: 'Agregar Oficio',
      cancel:  'Cancelar',
    },
    tradeInfo: {
      badge:         '📋 Detalles del Oficio',
      budgetLabel:   'Presupuesto',
      workersLabel:  'Trabajadores Necesarios',
      workersHint:   'Número de trabajadores',
      dateLabel:     'Fecha Requerida',
      hint:        'Toca un día para cambiar la fecha',
      errDate:     'Elige la fecha de inicio de este oficio.',
      approve:     '✅ Aprobar Oficio',
      approved:    '✓ Aprobado',
      update:      'Actualizar',
      cancel:      'Cancelar',
      typeAmount:  '💰 Monto',
      typeHours:   '⏱ Horas',
      amountHint:  'Monto máximo ($)',
      hoursHint:   'Total de horas',
    },
    help: {
      intro:          'Actualiza el nombre, la ubicación y los oficios del proyecto y guarda — o elimina el proyecto al final.',
      currentTip:     'Toca un oficio para seleccionarlo y usa Gestionar Oficio para editarlo; × lo quita del proyecto.',
      manageTip:      'Abre el oficio seleccionado para cambiar su presupuesto, trabajadores y fecha de inicio.',
      lockedTip:      'Hay un profesional reservado para este oficio: su fecha, horas, trabajadores y presupuesto están bloqueados y no se puede quitar.',
      availableTip:   'Toca un oficio para agregarlo al proyecto con presupuesto y fecha de inicio.',
      deleteTip:      'Primero revisa si hay reservas o depósitos pendientes y luego te pide confirmar.',
      saveTip:        'Guarda los cambios de nombre, ubicación y oficios de este proyecto.',
      openIntro:      'Revisa lo que sigue pendiente en este proyecto antes de decidir eliminarlo.',
      deleteAllTip:   'Libera los depósitos retenidos, quita estas reservas y elimina el proyecto permanentemente.',
      budgetIntro:    'Define el presupuesto, las horas del trabajo y el número de trabajadores para este oficio, y luego elige la fecha de inicio.',
      amountTip:      'Limita el monto total en dólares que pagarás por este oficio (mínimo $180). También ingresas las horas del trabajo.',
      hoursTip:       'Limita el total de horas que pagarás por este oficio.',
      commentTip:     'Explica opcionalmente a los profesionales cómo fijaste esta tarifa.',
      nextTip:        'Guarda este presupuesto y pasa a elegir la fecha de inicio.',
      dateIntro:      'Elige el día en que necesitas que empiece este oficio y agrégalo al proyecto.',
      addTradeTip:    'Agrega este oficio al proyecto con el presupuesto y la fecha elegidos.',
      tradeInfoIntro: 'Ajusta el presupuesto, las horas del trabajo, los trabajadores y la fecha de inicio de este oficio, y luego actualízalo o apruébalo.',
      tiBudgetTip:    'Elige un tope total en dólares (mínimo $180) o un tope de horas totales para este oficio. Las horas del trabajo siempre son obligatorias — el depósito se calcula con ellas.',
      tiDateTip:      'Toca un día para fijar cuándo debe empezar este oficio. La fecha de inicio siempre es obligatoria.',
      approveTip:     'Guarda estos datos y marca el oficio como aprobado para este proyecto.',
      updateTip:      'Aplica estos cambios al oficio — luego pulsa Guardar Cambios para almacenarlos.',
    },
  },
};

// A trade is only bookable with job hours (the deposit is workers × rate × hours).
const hasJobHours = (trade) => Number(trade?.totalHours) > 0;

function BudgetBadge({ trade, missingLabel }) {
  return (
    <>
      {trade.budgetType === 'amount' && trade.maxAmount ? (
        <span className="text-xs font-semibold text-emerald-600 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded-lg">${trade.maxAmount}</span>
      ) : null}
      {hasJobHours(trade) ? (
        <span className="text-xs font-semibold text-violet-600 bg-violet-50 border border-violet-200 px-1.5 py-0.5 rounded-lg">{trade.totalHours}h</span>
      ) : (
        // Saved before hours became mandatory — must be fixed before it can be booked
        <span className="text-xs font-bold text-red-600 bg-red-50 border border-red-200 px-1.5 py-0.5 rounded-lg">⚠️ {missingLabel}</span>
      )}
    </>
  );
}

export default function ManageTradesModal({ site, onClose, onUpdated, onDeleted }) {
  const lang = useUIStore((s) => s.lang);
  const t    = content[lang];
  const tb   = t.budget;
  const td   = t.datePick;
  const ti   = t.tradeInfo;
  const th   = t.help;

  const today    = new Date();
  const todayKey = toDateKey(today.getFullYear(), today.getMonth(), today.getDate());

  // Initialise from DB; recompute totalWorkingHrs for any entry where it was
  // previously stripped (old normalizeTrades bug) but totalHours + workers_no exist.
  const [trades,  setTrades]  = useState(() =>
    (site.tradesNeeded || []).map((t) => ({
      ...t,
      totalWorkingHrs:
        t.totalWorkingHrs != null
          ? t.totalWorkingHrs
          : (t.budgetType === 'hours' && t.totalHours && t.workers_no)
              ? t.totalHours * t.workers_no
              : null,
    }))
  );
  const [saving,  setSaving]  = useState(false);
  const [openItems, setOpenItems] = useState(null); // { items, blocking } — open-items modal before delete
  // Location — ZIP / city (older projects: ZIP read from the stored address)
  const initialZip  = site.zip || site.address?.match(/\b\d{5}(?:-\d{4})?\b/)?.[0] || '';
  const initialCity = site.city || '';
  const [name, setName] = useState(site.name || '');
  const initialAddress = site.address || '';
  const [address, setAddress] = useState(initialAddress);
  const [zip,  setZip]  = useState(initialZip);
  const [city, setCity] = useState(initialCity);
  const [error,   setError]   = useState('');

  // Selected trade chip (click to select → orange)
  const [selectedTradeName, setSelectedTradeName] = useState(null);
  // Trades with a booked pro (green on the dashboard, or fully assigned) are
  // locked — the pro agreed to them and the deposit was priced on them.
  // The server refuses such changes too (409 trade_booked).
  // A booked trade still missing its job hours stays open so the hours can be
  // added (the server keeps its date and workers locked).
  const lockedTrades = new Set((site.tradesNeeded || []).filter((x) => (x.assigned || x.depositHeld) && hasJobHours(x)).map((x) => x.name));

  // ── Validation constants ───────────────────────────────────
  const MIN_AMOUNT  = 180;  // minimum $ amount
  const MIN_WORKERS = 1;    // minimum workers

  // ── ADD flow: Step 1 — budget ──────────────────────────────
  const [pendingTrade,  setPendingTrade]  = useState(null);
  const [budgetType,    setBudgetType]    = useState('amount');
  const [budgetValue,   setBudgetValue]   = useState('');   // max $ amount ("amount" budget only)
  const [hoursValue,    setHoursValue]    = useState('');   // job hours — always required
  const [workersValue,  setWorkersValue]  = useState('');
  const [budgetError,   setBudgetError]   = useState('');
  const [rateComment,   setRateComment]   = useState('');

  // Rate-comment editor — shared by the ADD (step 1) and EDIT flows.
  // `commentTarget` is 'add' | 'edit' | null so the right state gets written.
  const [commentTarget, setCommentTarget] = useState(null);

  // ── ADD flow: Step 2 — date picker ─────────────────────────
  const [pendingDateEntry, setPendingDateEntry] = useState(null);
  const [dateViewYear,  setDateViewYear]  = useState(today.getFullYear());
  const [dateViewMonth, setDateViewMonth] = useState(today.getMonth());
  const [selectedDate,  setSelectedDate]  = useState(null);

  // ── EDIT flow: TradeInfo modal ─────────────────────────────
  const [tradeInfoOpen,   setTradeInfoOpen]   = useState(false);
  const [tiTrade,         setTiTrade]         = useState(null);
  const [tiBudgetType,    setTiBudgetType]    = useState('amount');
  const [tiBudgetValue,   setTiBudgetValue]   = useState('');   // max $ amount ("amount" budget only)
  const [tiHoursValue,    setTiHoursValue]    = useState('');   // job hours — always required
  const [tiWorkersValue,  setTiWorkersValue]  = useState('');
  const [tiError,         setTiError]         = useState('');
  const [tiSelectedDate,  setTiSelectedDate]  = useState(null);
  const [tiRateComment,   setTiRateComment]   = useState('');
  const [tiViewYear,      setTiViewYear]      = useState(today.getFullYear());
  const [tiViewMonth,     setTiViewMonth]     = useState(today.getMonth());

  const tiMaxMonth  = today.getMonth() === 11 ? 0  : today.getMonth() + 1;
  const tiMaxYear   = today.getMonth() === 11 ? today.getFullYear() + 1 : today.getFullYear();
  const tiIsMax     = tiViewYear === tiMaxYear  && tiViewMonth === tiMaxMonth;
  const tiIsMin     = tiViewYear === today.getFullYear() && tiViewMonth === today.getMonth();

  const maxDateMonth  = today.getMonth() === 11 ? 0  : today.getMonth() + 1;
  const maxDateYear   = today.getMonth() === 11 ? today.getFullYear() + 1 : today.getFullYear();
  const isDateMaxMonth = dateViewYear === maxDateYear  && dateViewMonth === maxDateMonth;
  const isDateMinMonth = dateViewYear === today.getFullYear() && dateViewMonth === today.getMonth();

  useEffect(() => {
    const h = (e) => {
      if (e.key !== 'Escape') return;
      // The comment editor closes itself; bail so this handler doesn't also
      // tear down the layer underneath in the same keypress.
      if (commentTarget)    { return; }
      if (tradeInfoOpen)    { setTradeInfoOpen(false); setTiError(''); return; }
      if (pendingDateEntry) { setPendingDateEntry(null); return; }
      if (pendingTrade)     { setPendingTrade(null);     return; }
      onClose();
    };
    document.addEventListener('keydown', h);
    return () => document.removeEventListener('keydown', h);
  }, [onClose, pendingTrade, pendingDateEntry, tradeInfoOpen, commentTarget]);

  // ── ADD flow handlers ──────────────────────────────────────
  const openBudgetModal = (name) => {
    setPendingTrade(name);
    setBudgetType('amount');
    setBudgetValue('');
    setHoursValue('');
    setWorkersValue('');
    setBudgetError('');
    setRateComment('');
  };

  // Job hours are mandatory on every trade: the deposit is workers × hourly
  // rate × hours, so a trade without hours could be booked but never get a
  // deposit — and the trade pro could not start work. A "$ amount" budget
  // therefore asks for the hours too, and there is no "No budget" shortcut.
  const confirmBudget = () => {
    setBudgetError('');

    const amount = parseFloat(budgetValue);
    const hours  = parseFloat(hoursValue);
    if (budgetType === 'amount' && (!budgetValue || isNaN(amount) || amount < MIN_AMOUNT)) {
      setBudgetError(`Minimum amount is $${MIN_AMOUNT}`);
      return;
    }
    if (!(hours > 0)) {
      setBudgetError(tb.errHours);
      return;
    }
    const w = parseInt(workersValue);
    if (!workersValue || isNaN(w) || w < MIN_WORKERS) {
      setBudgetError(`Minimum ${MIN_WORKERS} worker required`);
      return;
    }

    const entry = {
      name: pendingTrade, assigned: false,
      budgetType,
      maxAmount:  budgetType === 'amount' ? amount : null,
      totalHours: hours,
      // totalWorkingHrs is only meaningful when budgetType is 'hours'
      totalWorkingHrs: budgetType === 'hours' ? hours * w : null,
      workers_no: w,
      rateComment: rateComment.trim(),
    };
    setPendingTrade(null);
    setPendingDateEntry(entry);
    setSelectedDate(null);
    setDateViewYear(today.getFullYear());
    setDateViewMonth(today.getMonth());
  };

  const confirmWithDate = () => {
    if (!selectedDate) return;
    setTrades((prev) => [...prev, { ...pendingDateEntry, requiredDate: selectedDate }]);
    setPendingDateEntry(null);
    setSelectedDate(null);
  };

  // ── EDIT flow handlers ─────────────────────────────────────
  const openTradeInfo = () => {
    const tr = trades.find((x) => x.name === selectedTradeName);
    if (!tr || lockedTrades.has(tr.name)) return;
    setTiTrade(tr);
    setTiBudgetType(tr.budgetType || 'amount');
    setTiBudgetValue(tr.budgetType === 'amount' ? (tr.maxAmount?.toString() ?? '') : '');
    setTiHoursValue(hasJobHours(tr) ? tr.totalHours.toString() : '');
    setTiError('');
    setTiWorkersValue(tr.workers_no ? tr.workers_no.toString() : '');
    setTiRateComment(tr.rateComment ?? '');
    const preDate = tr.requiredDate ?? null;
    setTiSelectedDate(preDate);
    if (preDate) {
      const [y, m] = preDate.split('-').map(Number);
      setTiViewYear(y);
      setTiViewMonth(m - 1);
    } else {
      setTiViewYear(today.getFullYear());
      setTiViewMonth(today.getMonth());
    }
    setTradeInfoOpen(true);
  };

  const buildTiUpdated = (extraFields = {}) => {
    const amount    = parseFloat(tiBudgetValue);
    const hours     = parseFloat(tiHoursValue);
    const hrs       = hours > 0 ? hours : null;
    const w         = parseInt(tiWorkersValue);
    const hasWorkers = !isNaN(w) && w > 0;
    // totalWorkingHrs is only meaningful when budgetType is 'hours'
    const totalWorkingHrs = tiBudgetType === 'hours' && hrs && hasWorkers ? hrs * w : null;
    return {
      ...tiTrade,
      budgetType:      tiBudgetType,
      maxAmount:       tiBudgetType === 'amount' && amount > 0 ? amount : null,
      // Job hours are kept for BOTH budget types — the deposit needs them
      totalHours:      hrs,
      totalWorkingHrs,
      requiredDate:    tiSelectedDate,
      workers_no:      hasWorkers ? w : null,
      rateComment:     tiRateComment.trim(),
      ...extraFields,
    };
  };

  // Returns an error string if invalid, empty string if valid
  const validateTiFields = () => {
    if (tiBudgetType === 'amount') {
      const num = parseFloat(tiBudgetValue);
      if (!tiBudgetValue || isNaN(num) || num < MIN_AMOUNT)
        return `Minimum amount is $${MIN_AMOUNT}`;
    }
    // Job hours — required for both budget types (deposit = workers × rate × hours)
    if (!(parseFloat(tiHoursValue) > 0)) return tb.errHours;
    const w = parseInt(tiWorkersValue);
    if (!tiWorkersValue || isNaN(w) || w < MIN_WORKERS)
      return `Minimum ${MIN_WORKERS} worker required`;
    // Start date — required here just as it is when the trade is added
    // (only a trade added by an admin can arrive without one)
    if (!tiSelectedDate) return ti.errDate;
    return '';
  };

  const confirmTradeInfo = () => {
    const err = validateTiFields();
    if (err) { setTiError(err); return; }
    setTiError('');
    setTrades((prev) => prev.map((tr) => tr.name === tiTrade.name ? buildTiUpdated() : tr));
    setTradeInfoOpen(false);
    setTiTrade(null);
    setSelectedTradeName(null);
  };

  const approveTradeInfo = () => {
    const err = validateTiFields();
    if (err) { setTiError(err); return; }
    setTiError('');
    setTrades((prev) => prev.map((tr) => tr.name === tiTrade.name ? buildTiUpdated({ assigned: true }) : tr));
    setTradeInfoOpen(false);
    setTiTrade(null);
    setSelectedTradeName(null);
  };

  const removeTrade = (name) => {
    if (lockedTrades.has(name)) return;
    setTrades((prev) => prev.filter((x) => x.name !== name));
    if (selectedTradeName === name) setSelectedTradeName(null);
  };

  const available = TRADE_PROFESSIONALITIES.filter((tr) => !trades.some((x) => x.name === tr));
  const isEmpty   = trades.length === 0;
  const tradesWithoutHours = trades.filter((tr) => !hasJobHours(tr));

  const handleSave = async () => {
    setError('');
    const zipTrim  = zip.trim();
    const cityTrim = city.trim();
    const nameTrim    = name.trim();
    if (!nameTrim) return setError(t.nameError);
    // A project needs at least one trade — the same rule as Add Project
    if (trades.length === 0) return setError(t.tradesError);
    const addressTrim = address.trim();
    const locationChanged = zipTrim !== initialZip || cityTrim !== initialCity || addressTrim !== initialAddress;
    if (locationChanged && !addressTrim) return setError(t.addressError);
    if (locationChanged && !/^\d{5}(-\d{4})?$/.test(zipTrim)) return setError(t.zipError);
    setSaving(true);
    try {
      const updated = await updateSite(site._id, {
        tradesNeeded: trades,
        ...(nameTrim !== site.name && { name: nameTrim }),
        ...(locationChanged && { address: addressTrim, zip: zipTrim, city: cityTrim }),
      });
      onUpdated(updated);
      onClose();
    } catch (err) {
      setError(err?.response?.data?.message || t.error);
    } finally {
      setSaving(false);
    }
  };

  // Delete — the server is asked what's still open on the project first.
  // Nothing open → a plain confirmation. Open items → a list with Cancel / Delete
  // (Delete releases deposit holds and removes bookings). Money still owed to a
  // trade pro → the list with Close only.
  const doDelete = async (force) => {
    setError('');
    setSaving(true);
    try {
      await deleteSite(site._id, { force });
      setOpenItems(null);
      onDeleted?.(site._id);
      onClose();
    } catch (err) {
      const data = err?.response?.data;
      if (err?.response?.status === 409 && data?.items) setOpenItems({ items: data.items, blocking: data.blocking, message: data.message });
      else setError(data?.message || t.del.failed);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    setError('');
    let open;
    try {
      open = await getSiteOpenItems(site._id);
    } catch {
      return setError(t.del.failed);
    }
    if (open.items.length) return setOpenItems(open);

    const { isConfirmed } = await Swal.fire({
      icon: 'warning',
      title: t.del.confirmT,
      text:  t.del.confirmX(site.name),
      showCancelButton:   true,
      confirmButtonText:  t.del.yes,
      cancelButtonText:   t.del.no,
      confirmButtonColor: '#dc2626',
      focusCancel:        true,
      customClass: { popup: 'rounded-3xl' },
    });
    if (isConfirmed) doDelete(false);
  };

  const dateCells = buildCalendar(dateViewYear, dateViewMonth);
  const tiCells   = buildCalendar(tiViewYear, tiViewMonth);

  return (
    <>
      {/* ── Open items before delete ─────────────────────────── */}
      {openItems && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm"
          onClick={(e) => e.target === e.currentTarget && !saving && setOpenItems(null)}>
          <div className="w-full max-w-md bg-white rounded-3xl shadow-2xl overflow-hidden">
            <div className="h-1.5 w-full bg-gradient-to-r from-red-400 to-amber-400" />
            <div className="px-6 pt-5 pb-3">
              <h3 className="text-base font-extrabold text-slate-800">⚠️ {t.del.openTitle}</h3>
              <Intro>{th.openIntro}</Intro>
              <p className="text-xs text-slate-500 mt-1">{openItems.blocking ? t.del.blockText : t.del.openText}</p>
            </div>
            <ul className="px-6 pb-2 space-y-2 max-h-72 overflow-y-auto">
              {/* Blocking items first — they explain why delete is disabled */}
              {[...openItems.items].sort((a, b) => Number(!!b.blocking) - Number(!!a.blocking)).map((it, i) => (
                <li key={i} className={`rounded-xl border px-3 py-2 text-sm ${it.blocking ? 'border-red-200 bg-red-50' : 'border-slate-100 bg-slate-50'}`}>
                  <div className="flex items-start gap-2">
                    <span>{it.blocking ? '⚠️' : (it.kind === 'deposit' || it.kind === 'deposit_refund') ? '💰' : it.kind === 'booking' ? '📅' : '📋'}</span>
                    <div className="min-w-0">
                      <p className={`font-semibold ${it.blocking ? 'text-red-700' : 'text-slate-700'}`}>{it.label}</p>
                      {(it.detail || it.blocking) && (
                        <p className="text-[11px] text-slate-400">
                          {it.detail}{it.detail && it.blocking ? ' · ' : ''}{it.blocking ? t.del.settle : ''}
                        </p>
                      )}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
            <div className="px-6 py-4 flex gap-2">
              {openItems.blocking ? (
                <button onClick={() => setOpenItems(null)}
                  className="flex-1 py-2.5 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 text-sm font-semibold transition">
                  {t.del.close}
                </button>
              ) : (
                <>
                  <button onClick={() => setOpenItems(null)} disabled={saving}
                    className="flex-1 py-2.5 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 text-sm font-semibold transition disabled:opacity-60">
                    {t.del.cancel}
                  </button>
                  <Tip text={th.deleteAllTip} className="flex-1">
                  <button onClick={() => doDelete(true)} disabled={saving}
                    className="flex-1 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-sm font-bold shadow transition disabled:opacity-60">
                    {saving ? '…' : `🗑️ ${t.del.deleteAll}`}
                  </button>
                  </Tip>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── Main modal ──────────────────────────────────────── */}
      <div
        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm"
        onClick={(e) => e.target === e.currentTarget && !pendingTrade && !pendingDateEntry && !tradeInfoOpen && onClose()}
      >
        <div className="relative w-full max-w-lg bg-white rounded-3xl shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">

          <div className="h-1.5 w-full bg-gradient-to-r from-amber-400 to-sky-400 flex-shrink-0" />

          <div className="flex items-center justify-between px-8 py-5 border-b border-slate-100 flex-shrink-0">
            <div>
              <h2 className="text-lg font-extrabold text-slate-800 leading-tight">{t.title}</h2>
              <Intro>{th.intro}</Intro>
            </div>
            <button
              onClick={onClose}
              className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-500 hover:text-slate-700 transition text-lg"
            >×</button>
          </div>

          <div className="overflow-y-auto px-8 py-6 flex-1 space-y-6">

            {/* Project name */}
            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase tracking-wide mb-2">{t.projectName} <span className="text-red-400">*</span></label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={120}
                placeholder="Downtown Office Renovation"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-300 transition"
              />
            </div>

            {/* Location — ZIP (required) + city (optional); the street address stays private */}
            <div>
              <p className="text-xs font-bold text-slate-500 uppercase tracking-wide mb-2">📍 {t.location}</p>
              <label className="block text-[11px] font-semibold text-slate-400 mb-1 uppercase tracking-wide">{t.address} <span className="text-red-400">*</span></label>
              <AddressField
                value={initialAddress}
                onChange={setAddress}
                onPick={({ zip: z, city: c }) => {
                  if (z) setZip(z.slice(0, 10));
                  if (c) setCity(c);
                }}
                placeholder="456 Oak Ave, Los Angeles, CA 90001"
                inputCls="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-300 transition"
              />
              <p className="text-[11px] text-slate-400 mt-1 mb-3">🔒 {t.addressHint}</p>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-400 mb-1 uppercase tracking-wide">{t.zip} <span className="text-red-400">*</span></label>
                  <input
                    value={zip}
                    onChange={(e) => setZip(e.target.value.replace(/[^\d-]/g, '').slice(0, 10))}
                    placeholder="10001"
                    inputMode="numeric"
                    autoComplete="postal-code"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-300 transition"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-400 mb-1 uppercase tracking-wide">{t.city} <span className="normal-case font-normal">{t.optional}</span></label>
                  <input
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="New York"
                    maxLength={100}
                    autoComplete="address-level2"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-300 transition"
                  />
                </div>
              </div>
            </div>

            {/* Current trades */}
            <div>
              <div className="flex items-center justify-between mb-3">
                <p className="text-xs font-bold text-slate-500 uppercase tracking-wide">{t.current}<InfoTip text={th.currentTip} /></p>
                {selectedTradeName && lockedTrades.has(selectedTradeName) && (
                  <Tip text={th.lockedTip}>
                  <button
                    type="button"
                    disabled
                    className="flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-xl bg-slate-200 text-slate-500 cursor-not-allowed"
                  >
                    🔒 {t.lockedBtn}
                  </button>
                  </Tip>
                )}
                {selectedTradeName && !lockedTrades.has(selectedTradeName) && (
                  <Tip text={th.manageTip}>
                  <button
                    type="button"
                    onClick={openTradeInfo}
                    className="flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-xl bg-orange-500 hover:bg-orange-400 text-white shadow shadow-orange-200 transition-all active:scale-95"
                  >
                    📋 {t.manageBtn}
                  </button>
                  </Tip>
                )}
              </div>

              {isEmpty ? (
                <div className="flex items-center gap-2 bg-red-50 border border-red-200 rounded-2xl px-4 py-3">
                  <span className="text-red-400 text-lg">⚠️</span>
                  <span className="text-sm text-red-600 font-medium">{t.noCurrent}</span>
                </div>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {trades.map((tr) => {
                    const isSelected = selectedTradeName === tr.name;
                    const isLocked   = lockedTrades.has(tr.name);
                    return (
                      <div
                        key={tr.name}
                        onClick={() => setSelectedTradeName((prev) => prev === tr.name ? null : tr.name)}
                        className={`group flex items-center gap-1.5 pl-3 pr-1.5 py-1.5 rounded-xl border-2 text-xs font-semibold cursor-pointer transition-all duration-150 active:scale-95 ${
                          isSelected
                            ? 'bg-orange-400 border-orange-400 text-white shadow shadow-orange-200 scale-[1.03]'
                            : isLocked
                              ? 'bg-emerald-50 border-emerald-300 text-emerald-700 hover:border-emerald-400'
                            : tr.assigned
                              ? 'bg-orange-50 border-orange-300 text-orange-700 hover:border-orange-400'
                              : 'bg-amber-50 border-amber-200 text-amber-800 hover:border-amber-400'
                        }`}
                      >
                        {isLocked
                          ? <span title={th.lockedTip} className={isSelected ? 'text-white' : 'text-emerald-600'}>🔒</span>
                          : tr.assigned && <span className={isSelected ? 'text-white' : 'text-orange-500'}>✓</span>}
                        <span>{tr.name}</span>
                        {!isSelected && <BudgetBadge trade={tr} missingLabel={t.noHours.badge} />}
                        {!isSelected && tr.requiredDate && (
                          <span className="text-xs font-semibold text-sky-600 bg-sky-50 border border-sky-200 px-1.5 py-0.5 rounded-lg">📅 {tr.requiredDate}</span>
                        )}
                        {!isSelected && tr.workers_no && (
                          <span className="text-xs font-semibold text-blue-600 bg-blue-50 border border-blue-200 px-1.5 py-0.5 rounded-lg">👷 {tr.workers_no}</span>
                        )}
                        {isSelected && (
                          <span className="text-[10px] text-white/80 font-normal">tap again to deselect</span>
                        )}
                        {!isLocked && <button
                          type="button"
                          onClick={(e) => { e.stopPropagation(); removeTrade(tr.name); }}
                          title="Remove"
                          className={`w-5 h-5 rounded-full flex items-center justify-center font-bold transition text-xs ml-0.5 ${
                            isSelected
                              ? 'bg-white/30 hover:bg-white/50 text-white'
                              : 'bg-amber-200 hover:bg-red-200 text-amber-700 hover:text-red-600'
                          }`}
                        >×</button>}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Trades saved before job hours became mandatory — ask for the hours */}
            {tradesWithoutHours.length > 0 && (
              <div role="alert" className="flex items-start gap-2 bg-red-50 border border-red-200 rounded-2xl px-4 py-3 -mt-2">
                <span className="text-red-500 text-base">⚠️</span>
                <span className="text-xs text-red-700 font-medium">{t.noHours.notice(tradesWithoutHours.map((x) => x.name).join(', '))}</span>
              </div>
            )}

            {isEmpty && (
              <div className="flex items-center gap-2 bg-amber-50 border border-amber-200 rounded-2xl px-4 py-3 -mt-2">
                <span className="text-amber-500 text-base">ℹ️</span>
                <span className="text-xs text-amber-700">{t.warn}</span>
              </div>
            )}

            {/* Available trades */}
            <div>
              <p className="text-xs font-bold text-slate-500 uppercase tracking-wide mb-3">{t.available}<InfoTip text={th.availableTip} /></p>
              {available.length === 0 ? (
                <p className="text-sm text-slate-400 italic">{t.allAssigned}</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {available.map((tr) => (
                    <button
                      key={tr}
                      type="button"
                      onClick={() => openBudgetModal(tr)}
                      className="flex items-center gap-1 pl-2.5 pr-3 py-1.5 rounded-xl bg-white border-2 border-sky-200 text-sky-700 text-xs font-semibold hover:border-sky-400 hover:bg-sky-50 transition active:scale-95"
                    >
                      <span className="text-sky-400 font-bold">+</span> {tr}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {error && (
              <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-600">{error}</div>
            )}

            {/* Delete project */}
            <div className="pt-4 border-t border-slate-100">
              <p className="text-xs font-bold text-red-500 uppercase tracking-wide mb-1">{t.del.title}</p>
              <p className="text-[11px] text-slate-400 mb-2">{t.del.hint}</p>
              <Tip text={th.deleteTip}>
              <button
                type="button"
                onClick={handleDelete}
                disabled={saving}
                className="px-4 py-2 rounded-xl border border-red-200 text-red-600 bg-red-50 hover:bg-red-100 text-sm font-semibold transition disabled:opacity-60"
              >
                🗑️ {t.del.btn}
              </button>
              </Tip>
            </div>
          </div>

          <div className="px-8 py-5 border-t border-slate-100 flex gap-3 flex-shrink-0">
            <Tip text={th.saveTip} className="flex-1">
            <button
              onClick={handleSave}
              disabled={saving}
              className="flex-1 bg-gradient-to-r from-amber-500 to-sky-400 hover:from-amber-400 disabled:opacity-60 text-white font-semibold py-3 rounded-2xl shadow shadow-amber-200 transition-all active:scale-[0.99] text-sm"
            >
              {saving ? t.btn.saving : t.btn.save}
            </button>
            </Tip>
            <button
              onClick={onClose}
              className="px-6 py-3 rounded-2xl border border-slate-200 text-slate-500 hover:bg-slate-50 font-medium text-sm transition"
            >
              {t.btn.cancel}
            </button>
          </div>
        </div>
      </div>

      {/* ── ADD: Budget mini-modal (step 1) ─────────────────── */}
      {pendingTrade && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/30 backdrop-blur-[2px]">
          <div className="w-full max-w-xs bg-white rounded-2xl shadow-2xl overflow-hidden border border-slate-100">

            <div className="h-1 w-full bg-gradient-to-r from-emerald-400 to-violet-400" />

            <div className="flex items-center gap-2 px-6 pt-4 pb-0">
              <div className="flex items-center gap-1.5">
                <span className="w-5 h-5 rounded-full bg-sky-500 text-white text-[10px] font-bold flex items-center justify-center">1</span>
                <span className="text-[10px] font-bold text-sky-600 uppercase tracking-wide">Budget</span>
              </div>
              <div className="flex-1 h-px bg-slate-200" />
              <div className="flex items-center gap-1.5">
                <span className="w-5 h-5 rounded-full bg-slate-200 text-slate-400 text-[10px] font-bold flex items-center justify-center">2</span>
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wide">Date</span>
              </div>
            </div>

            <div className="px-6 pt-4 pb-2">
              <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-0.5">{tb.title}</p>
              <p className="text-base font-extrabold text-slate-800">{pendingTrade}</p>
              <Intro className="mb-4">{th.budgetIntro}</Intro>

              <div className="flex gap-2 mb-4">
                <Tip text={th.amountTip} className="flex-1">
                <button type="button" onClick={() => setBudgetType('amount')}
                  className={`flex-1 py-2 rounded-xl text-xs font-bold border-2 transition ${budgetType === 'amount' ? 'bg-emerald-50 border-emerald-400 text-emerald-700' : 'bg-white border-slate-200 text-slate-500 hover:border-emerald-300'}`}>
                  {tb.typeAmount}
                </button>
                </Tip>
                <Tip text={th.hoursTip} className="flex-1">
                <button type="button" onClick={() => setBudgetType('hours')}
                  className={`flex-1 py-2 rounded-xl text-xs font-bold border-2 transition ${budgetType === 'hours' ? 'bg-violet-50 border-violet-400 text-violet-700' : 'bg-white border-slate-200 text-slate-500 hover:border-violet-300'}`}>
                  {tb.typeHours}
                </button>
                </Tip>
              </div>

              {/* Max $ amount — "amount" budget only */}
              {budgetType === 'amount' && (
                <div className="relative mb-3">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-sm select-none">$</span>
                  <input
                    type="number" min="0" step="0.01"
                    value={budgetValue} onChange={(e) => setBudgetValue(e.target.value)}
                    placeholder={tb.amountHint}
                    aria-label={tb.amountHint}
                    className="w-full pl-8 pr-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-300 transition"
                    autoFocus
                    onKeyDown={(e) => { if (e.key === 'Enter') confirmBudget(); }}
                  />
                </div>
              )}

              {/* Job hours — always required (the deposit is calculated from them) */}
              <div className="relative mb-1">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-sm select-none">⏱</span>
                <input
                  type="number" min="0" step="0.5"
                  value={hoursValue} onChange={(e) => setHoursValue(e.target.value)}
                  placeholder={budgetType === 'amount' ? tb.jobHoursHint : tb.hoursHint}
                  aria-label={budgetType === 'amount' ? tb.jobHoursHint : tb.hoursHint}
                  className="w-full pl-8 pr-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-300 transition"
                  autoFocus={budgetType === 'hours'}
                  onKeyDown={(e) => { if (e.key === 'Enter') confirmBudget(); }}
                />
              </div>
              <p className="text-[11px] text-slate-400 mb-3"><span className="text-red-400">*</span> {budgetType === 'amount' ? tb.hoursNoteAmount : tb.hoursNote}</p>

              {/* Workers needed */}
              <div className="relative mb-5">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-sm select-none">👷</span>
                <input
                  type="number" min="1" step="1"
                  value={workersValue} onChange={(e) => setWorkersValue(e.target.value)}
                  placeholder={lang === 'es' ? 'Número de trabajadores' : 'Number of workers'}
                  className="w-full pl-9 pr-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-300 transition"
                />
              </div>

              {/* Free-text explanation of how this rate was set */}
              <Tip text={th.commentTip} block>
              <button
                type="button"
                onClick={() => setCommentTarget('add')}
                className={`w-full mb-5 py-2.5 rounded-xl text-xs font-bold border-2 transition ${
                  rateComment.trim()
                    ? 'bg-amber-50 border-amber-400 text-amber-700'
                    : 'bg-white border-slate-200 text-slate-500 hover:border-amber-300'
                }`}
              >
                {rateComment.trim() ? tb.commentSet : tb.comment}
              </button>
              </Tip>
            </div>

            {budgetError && (
              <p role="alert" className="mx-6 mb-2 text-xs font-semibold text-red-500 bg-red-50 border border-red-200 rounded-xl px-3 py-2 text-center">
                ⚠️ {budgetError}
              </p>
            )}
            <div className="px-6 pb-5 flex gap-2">
              <Tip text={th.nextTip} className="flex-1">
              <button type="button" onClick={() => confirmBudget()}
                className="flex-1 bg-gradient-to-r from-sky-500 to-sky-400 hover:from-sky-400 text-white font-semibold py-2.5 rounded-xl text-sm shadow shadow-sky-200 transition-all active:scale-[0.98]">
                {tb.next}
              </button>
              </Tip>
              <button type="button" onClick={() => { setBudgetError(''); setPendingTrade(null); }}
                className="px-3 py-2.5 rounded-xl border border-slate-200 text-slate-500 hover:bg-slate-50 font-medium text-xs transition">
                {tb.cancel}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── ADD: Date picker mini-modal (step 2) ────────────── */}
      {pendingDateEntry && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/30 backdrop-blur-[2px]">
          <div className="w-full max-w-sm bg-white rounded-3xl shadow-2xl overflow-hidden border border-slate-100">

            <div className="h-1.5 w-full bg-gradient-to-r from-sky-400 to-emerald-400" />

            <div className="px-6 pt-5 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2 mb-3">
                <div className="flex items-center gap-1.5">
                  <span className="w-5 h-5 rounded-full bg-emerald-400 text-white text-[10px] font-bold flex items-center justify-center">✓</span>
                  <span className="text-[10px] font-bold text-emerald-600 uppercase tracking-wide">Budget</span>
                </div>
                <div className="flex-1 h-px bg-sky-200" />
                <div className="flex items-center gap-1.5">
                  <span className="w-5 h-5 rounded-full bg-sky-500 text-white text-[10px] font-bold flex items-center justify-center">2</span>
                  <span className="text-[10px] font-bold text-sky-600 uppercase tracking-wide">Date</span>
                </div>
              </div>
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1 rounded-full bg-sky-100 text-sky-700 border border-sky-200 mb-1.5">{td.badge}</div>
              <h3 className="text-base font-extrabold text-slate-800">{td.title(pendingDateEntry.name)}</h3>
              <Intro>{th.dateIntro}</Intro>
            </div>

            <div className="flex items-center justify-between px-4 py-3 bg-gradient-to-r from-sky-500 to-sky-400">
              <button onClick={() => { if (isDateMinMonth) return; if (dateViewMonth === 0) { setDateViewYear(y => y-1); setDateViewMonth(11); } else setDateViewMonth(m => m-1); }}
                disabled={isDateMinMonth}
                className="w-8 h-8 rounded-xl bg-white/20 hover:bg-white/30 disabled:opacity-30 disabled:cursor-not-allowed flex items-center justify-center text-white font-bold transition">‹</button>
              <h4 className="text-white font-extrabold text-sm tracking-tight">{MONTHS[lang][dateViewMonth]} {dateViewYear}</h4>
              <button onClick={() => { if (isDateMaxMonth) return; if (dateViewMonth === 11) { setDateViewYear(y => y+1); setDateViewMonth(0); } else setDateViewMonth(m => m+1); }}
                disabled={isDateMaxMonth}
                className="w-8 h-8 rounded-xl bg-white/20 hover:bg-white/30 disabled:opacity-30 disabled:cursor-not-allowed flex items-center justify-center text-white font-bold transition">›</button>
            </div>

            <div className="grid grid-cols-7 px-3 pt-2 pb-1">
              {DAYS[lang].map((d) => <div key={d} className="text-center text-xs font-bold text-slate-400 uppercase tracking-wide py-1">{d}</div>)}
            </div>

            <div className="grid grid-cols-7 gap-1 px-3 pb-3">
              {dateCells.map((day, i) => {
                if (!day) return <div key={`e-${i}`} />;
                const key    = toDateKey(dateViewYear, dateViewMonth, day);
                const isPast = new Date(dateViewYear, dateViewMonth, day) < new Date(today.getFullYear(), today.getMonth(), today.getDate());
                const isSel  = key === selectedDate;
                if (isPast) return <div key={key} className="w-full aspect-square rounded-xl bg-slate-100 ring-1 ring-black/20 flex items-center justify-center text-xs text-slate-300 font-medium select-none">{day}</div>;
                return (
                  <button key={key} type="button" onClick={() => setSelectedDate((prev) => prev === key ? null : key)}
                    className={`relative w-full aspect-square rounded-xl ring-1 ring-black/20 text-sm font-semibold flex items-center justify-center transition-all duration-150 active:scale-90 select-none
                      ${isSel ? 'bg-amber-400 text-white shadow-md shadow-amber-200 scale-105 ring-2 ring-amber-500 ring-offset-1' : 'bg-emerald-400 text-white shadow-sm shadow-emerald-100 hover:bg-emerald-500'}
                      ${key === todayKey && !isSel ? 'ring-2 ring-offset-1 ring-sky-400' : ''}`}>
                    {day}
                    {key === todayKey && <span className="absolute bottom-0.5 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-white/80" />}
                  </button>
                );
              })}
            </div>

            <div className="px-4 pb-2">
              {selectedDate ? (
                <div className="flex items-center gap-2 bg-amber-50 border border-amber-200 rounded-2xl px-4 py-2.5">
                  <span className="text-amber-500">📅</span>
                  <span className="text-sm font-semibold text-amber-700">{formatDisplay(selectedDate, lang)}</span>
                </div>
              ) : (
                <p className="text-center text-xs text-slate-400 py-1">{td.hint}</p>
              )}
            </div>

            <div className="px-4 pb-5 pt-2 flex gap-2">
              <Tip text={th.addTradeTip} className="flex-1">
              <button type="button" onClick={confirmWithDate} disabled={!selectedDate}
                className="flex-1 bg-gradient-to-r from-sky-500 to-emerald-400 hover:from-sky-400 disabled:opacity-40 disabled:cursor-not-allowed text-white font-bold py-3 rounded-2xl text-sm shadow shadow-sky-200 transition-all active:scale-[0.98]">
                {td.confirm}
              </button>
              </Tip>
              <button type="button" onClick={() => setPendingDateEntry(null)}
                className="px-5 py-3 rounded-2xl border border-slate-200 text-slate-500 hover:bg-slate-50 font-medium text-sm transition">
                {td.cancel}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── EDIT: TradeInfo modal ────────────────────────────── */}
      {tradeInfoOpen && tiTrade && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/30 backdrop-blur-[2px]">
          <div className="w-full max-w-sm bg-white rounded-3xl shadow-2xl overflow-hidden border border-slate-100 max-h-[90vh] flex flex-col">

            <div className="h-1.5 w-full bg-gradient-to-r from-orange-400 to-amber-400 flex-shrink-0" />

            {/* Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 flex-shrink-0">
              <div>
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1 rounded-full bg-orange-100 text-orange-700 border border-orange-200 mb-1">
                  {ti.badge}
                </div>
                <h3 className="text-base font-extrabold text-slate-800">{tiTrade.name}</h3>
                <Intro>{th.tradeInfoIntro}</Intro>
              </div>
              <button onClick={() => { setTradeInfoOpen(false); setTiError(''); }}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-500 hover:text-slate-700 transition text-lg">×</button>
            </div>

            <div className="overflow-y-auto flex-1 px-6 py-4 space-y-4">

              {/* Budget section */}
              <div>
                <p className="text-xs font-bold text-slate-500 uppercase tracking-wide mb-2">{ti.budgetLabel}<InfoTip text={th.tiBudgetTip} side="bottom" /></p>
                <div className="flex gap-2 mb-3">
                  <button type="button" onClick={() => setTiBudgetType('amount')}
                    className={`flex-1 py-2 rounded-xl text-xs font-bold border-2 transition ${tiBudgetType === 'amount' ? 'bg-emerald-50 border-emerald-400 text-emerald-700' : 'bg-white border-slate-200 text-slate-500 hover:border-emerald-300'}`}>
                    {ti.typeAmount}
                  </button>
                  <button type="button" onClick={() => setTiBudgetType('hours')}
                    className={`flex-1 py-2 rounded-xl text-xs font-bold border-2 transition ${tiBudgetType === 'hours' ? 'bg-violet-50 border-violet-400 text-violet-700' : 'bg-white border-slate-200 text-slate-500 hover:border-violet-300'}`}>
                    {ti.typeHours}
                  </button>
                </div>
                {/* Max $ amount — "amount" budget only */}
                {tiBudgetType === 'amount' && (
                  <div className="relative mb-3">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-sm select-none">$</span>
                    <input
                      type="number" min="0" step="0.01"
                      value={tiBudgetValue} onChange={(e) => setTiBudgetValue(e.target.value)}
                      placeholder={ti.amountHint}
                      aria-label={ti.amountHint}
                      className="w-full pl-8 pr-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-300 transition"
                    />
                  </div>
                )}

                {/* Job hours — always required (the deposit is calculated from them) */}
                <div className="relative mb-1">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-sm select-none">⏱</span>
                  <input
                    type="number" min="0" step="0.5"
                    value={tiHoursValue} onChange={(e) => setTiHoursValue(e.target.value)}
                    placeholder={tiBudgetType === 'amount' ? tb.jobHoursHint : ti.hoursHint}
                    aria-label={tiBudgetType === 'amount' ? tb.jobHoursHint : ti.hoursHint}
                    className="w-full pl-8 pr-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-300 transition"
                  />
                </div>
                <p className="text-[11px] text-slate-400 mb-3"><span className="text-red-400">*</span> {tiBudgetType === 'amount' ? tb.hoursNoteAmount : tb.hoursNote}</p>

                {/* Workers needed */}
                <p className="text-xs font-bold text-slate-500 uppercase tracking-wide mt-3 mb-1.5">{ti.workersLabel}</p>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-sm select-none">👷</span>
                  <input
                    type="number" min="1" step="1"
                    value={tiWorkersValue} onChange={(e) => setTiWorkersValue(e.target.value)}
                    placeholder={ti.workersHint}
                    className="w-full pl-9 pr-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-300 transition"
                  />
                </div>

                {/* Free-text explanation of how this rate was set */}
                <Tip text={th.commentTip} block>
                <button
                  type="button"
                  onClick={() => setCommentTarget('edit')}
                  className={`w-full mt-3 py-2.5 rounded-xl text-xs font-bold border-2 transition ${
                    tiRateComment.trim()
                      ? 'bg-amber-50 border-amber-400 text-amber-700'
                      : 'bg-white border-slate-200 text-slate-500 hover:border-amber-300'
                  }`}
                >
                  {tiRateComment.trim() ? tb.commentSet : tb.comment}
                </button>
                </Tip>
              </div>

              {/* Date section */}
              <div>
                <p className="text-xs font-bold text-slate-500 uppercase tracking-wide mb-2">{ti.dateLabel}<InfoTip text={th.tiDateTip} /></p>

                {/* Month nav */}
                <div className="flex items-center justify-between px-3 py-2.5 rounded-2xl bg-gradient-to-r from-sky-500 to-sky-400 mb-2">
                  <button onClick={() => { if (tiIsMin) return; if (tiViewMonth === 0) { setTiViewYear(y => y-1); setTiViewMonth(11); } else setTiViewMonth(m => m-1); }}
                    disabled={tiIsMin}
                    className="w-7 h-7 rounded-lg bg-white/20 hover:bg-white/30 disabled:opacity-30 disabled:cursor-not-allowed flex items-center justify-center text-white font-bold transition text-sm">‹</button>
                  <span className="text-white font-extrabold text-sm">{MONTHS[lang][tiViewMonth]} {tiViewYear}</span>
                  <button onClick={() => { if (tiIsMax) return; if (tiViewMonth === 11) { setTiViewYear(y => y+1); setTiViewMonth(0); } else setTiViewMonth(m => m+1); }}
                    disabled={tiIsMax}
                    className="w-7 h-7 rounded-lg bg-white/20 hover:bg-white/30 disabled:opacity-30 disabled:cursor-not-allowed flex items-center justify-center text-white font-bold transition text-sm">›</button>
                </div>

                {/* Day names */}
                <div className="grid grid-cols-7 pb-1">
                  {DAYS[lang].map((d) => <div key={d} className="text-center text-[10px] font-bold text-slate-400 uppercase tracking-wide py-0.5">{d}</div>)}
                </div>

                {/* Day cells */}
                <div className="grid grid-cols-7 gap-0.5">
                  {tiCells.map((day, i) => {
                    if (!day) return <div key={`e-${i}`} />;
                    const key    = toDateKey(tiViewYear, tiViewMonth, day);
                    const isPast = new Date(tiViewYear, tiViewMonth, day) < new Date(today.getFullYear(), today.getMonth(), today.getDate());
                    const isSel  = key === tiSelectedDate;
                    if (isPast) return <div key={key} className="w-full aspect-square rounded-lg bg-slate-100 flex items-center justify-center text-[11px] text-slate-300 font-medium select-none">{day}</div>;
                    return (
                      // A trade always needs a start date (as when it is added), so a
                      // tap only picks a day — tapping the chosen day does not clear it.
                      <button key={key} type="button" onClick={() => { setTiSelectedDate(key); setTiError(''); }}
                        className={`relative w-full aspect-square rounded-lg text-[11px] font-semibold flex items-center justify-center transition-all duration-150 active:scale-90 select-none
                          ${isSel ? 'bg-amber-400 text-white shadow shadow-amber-200 scale-105 ring-2 ring-amber-500 ring-offset-1' : 'bg-emerald-400 text-white hover:bg-emerald-500'}
                          ${key === todayKey && !isSel ? 'ring-2 ring-offset-1 ring-sky-400' : ''}`}>
                        {day}
                        {key === todayKey && <span className="absolute bottom-0.5 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-white/80" />}
                      </button>
                    );
                  })}
                </div>

                {/* Selected date display */}
                <div className="mt-2">
                  {tiSelectedDate ? (
                    <div className="flex items-center gap-2 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
                      <span className="text-amber-500 text-sm">📅</span>
                      <span className="text-xs font-semibold text-amber-700">{formatDisplay(tiSelectedDate, lang)}</span>
                    </div>
                  ) : (
                    <p className="text-center text-xs text-slate-400">{ti.hint}</p>
                  )}
                </div>
              </div>
            </div>

            {/* Footer buttons */}
            <div className="px-6 py-4 border-t border-slate-100 flex flex-col gap-2 flex-shrink-0">
              {tiError && (
                <p className="text-xs font-semibold text-red-500 bg-red-50 border border-red-200 rounded-xl px-3 py-2 text-center">
                  ⚠️ {tiError}
                </p>
              )}
              {/* Approve button — only show if not already assigned */}
              {!tiTrade.assigned && (
                <Tip text={th.approveTip} block>
                <button type="button" onClick={approveTradeInfo}
                  className="w-full bg-gradient-to-r from-emerald-500 to-emerald-400 hover:from-emerald-400 text-white font-bold py-2.5 rounded-2xl text-sm shadow shadow-emerald-200 transition-all active:scale-[0.99]">
                  {ti.approve}
                </button>
                </Tip>
              )}
              {tiTrade.assigned && (
                <div className="w-full flex items-center justify-center gap-2 bg-emerald-50 border border-emerald-200 rounded-2xl py-2.5">
                  <span className="text-emerald-500 text-sm font-bold">{ti.approved}</span>
                </div>
              )}
              <div className="flex gap-2">
                <Tip text={th.updateTip} className="flex-1">
                <button type="button" onClick={confirmTradeInfo}
                  className="flex-1 bg-gradient-to-r from-orange-500 to-amber-400 hover:from-orange-400 text-white font-bold py-2.5 rounded-2xl text-sm shadow shadow-orange-200 transition-all active:scale-[0.99]">
                  {ti.update}
                </button>
                </Tip>
                <button type="button" onClick={() => { setTradeInfoOpen(false); setTiError(''); }}
                  className="px-5 py-2.5 rounded-2xl border border-slate-200 text-slate-500 hover:bg-slate-50 font-medium text-sm transition">
                  {ti.cancel}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── Rate comment editor — shared by the add and edit flows ───────── */}
      {commentTarget && (
        <RateCommentModal
          tradeName={commentTarget === 'edit' ? tiTrade?.name : pendingTrade}
          value={commentTarget === 'edit' ? tiRateComment : rateComment}
          onSave={commentTarget === 'edit' ? setTiRateComment : setRateComment}
          onClose={() => setCommentTarget(null)}
        />
      )}
    </>
  );
}
