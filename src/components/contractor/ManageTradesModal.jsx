import { useState, useEffect } from 'react';
import AddressField from '../shared/AddressField.jsx';
import Swal from 'sweetalert2';
import { updateSite, deleteSite, getSiteOpenItems } from '../../api/contractor.js';
import useUIStore from '../../stores/uiStore.js';
import { TRADE_PROFESSIONALITIES } from '../../constants/trades.js';
import RateCommentModal from '../shared/RateCommentModal.jsx';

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
      next:       'Next: Pick Date →',
      skip:       'No budget',
      cancel:     'Cancel',
      comment:    '💬 Rate Comments',
      commentSet: '💬 Rate Comments ✓',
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
      approve:     '✅ Approve Trade',
      approved:    '✓ Approved',
      update:      'Update',
      cancel:      'Cancel',
      typeAmount:  '💰 Amount',
      typeHours:   '⏱ Hours',
      amountHint:  'Max amount ($)',
      hoursHint:   'Total hours',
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
    location:    'Ubicación',
    address:     'Dirección',
    addressHint: 'Es privada — los profesionales solo ven la ciudad y el código postal hasta ser reservados.',
    addressError:'La dirección del proyecto es obligatoria.',
    zip:         'Código Postal (ZIP)',
    city:        'Ciudad',
    optional:    '(opcional)',
    zipError:    'Ingresa un código postal (ZIP) válido de 5 dígitos.',
    manageBtn:   'Gestionar Oficio',
    budget: {
      title:      'Establecer Presupuesto para',
      typeAmount: '💰 Monto Total',
      typeHours:  '⏱️ Horas Totales',
      amountHint: 'Monto máximo ($)',
      hoursHint:  'Total de horas',
      next:       'Siguiente: Elegir Fecha →',
      skip:       'Sin presupuesto',
      cancel:     'Cancelar',
      comment:    '💬 Comentarios de Tarifa',
      commentSet: '💬 Comentarios de Tarifa ✓',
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
      approve:     '✅ Aprobar Oficio',
      approved:    '✓ Aprobado',
      update:      'Actualizar',
      cancel:      'Cancelar',
      typeAmount:  '💰 Monto',
      typeHours:   '⏱ Horas',
      amountHint:  'Monto máximo ($)',
      hoursHint:   'Total de horas',
    },
  },
};

function BudgetBadge({ trade }) {
  if (!trade.budgetType) return null;
  if (trade.budgetType === 'amount' && trade.maxAmount)
    return <span className="text-xs font-semibold text-emerald-600 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded-lg">${trade.maxAmount}</span>;
  if (trade.budgetType === 'hours' && trade.totalHours)
    return <span className="text-xs font-semibold text-violet-600 bg-violet-50 border border-violet-200 px-1.5 py-0.5 rounded-lg">{trade.totalHours}h</span>;
  return null;
}

export default function ManageTradesModal({ site, onClose, onUpdated, onDeleted }) {
  const lang = useUIStore((s) => s.lang);
  const t    = content[lang];
  const tb   = t.budget;
  const td   = t.datePick;
  const ti   = t.tradeInfo;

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

  // ── Validation constants ───────────────────────────────────
  const MIN_AMOUNT  = 180;  // minimum $ amount
  const MIN_WORKERS = 1;    // minimum workers

  // ── ADD flow: Step 1 — budget ──────────────────────────────
  const [pendingTrade,  setPendingTrade]  = useState(null);
  const [budgetType,    setBudgetType]    = useState('amount');
  const [budgetValue,   setBudgetValue]   = useState('');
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
  const [tiBudgetValue,   setTiBudgetValue]   = useState('');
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
    setWorkersValue('');
    setRateComment('');
  };

  const confirmBudget = (skip = false) => {
    setBudgetError('');

    if (!skip) {
      // Validate amount
      if (budgetType === 'amount') {
        const num = parseFloat(budgetValue);
        if (!budgetValue || isNaN(num) || num < MIN_AMOUNT) {
          setBudgetError(`Minimum amount is $${MIN_AMOUNT}`);
          return;
        }
      }
      // Validate workers
      const w = parseInt(workersValue);
      if (!workersValue || isNaN(w) || w < MIN_WORKERS) {
        setBudgetError(`Minimum ${MIN_WORKERS} worker required`);
        return;
      }
    }

    const entry = { name: pendingTrade, assigned: false, budgetType: null, maxAmount: null, totalHours: null, totalWorkingHrs: null, workers_no: null, rateComment: rateComment.trim() };
    if (!skip && budgetValue) {
      const num = parseFloat(budgetValue);
      if (!isNaN(num) && num > 0) {
        entry.budgetType = budgetType;
        if (budgetType === 'amount') entry.maxAmount  = num;
        else                         entry.totalHours = num;
      }
    }
    const w = parseInt(workersValue);
    if (!isNaN(w) && w > 0) {
      entry.workers_no = w;
      // Auto-compute total working hours when budget type is hours
      if (entry.budgetType === 'hours' && entry.totalHours) {
        entry.totalWorkingHrs = entry.totalHours * w;
      }
    }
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
    if (!tr) return;
    setTiTrade(tr);
    setTiBudgetType(tr.budgetType || 'amount');
    setTiBudgetValue(
      tr.budgetType === 'amount' ? (tr.maxAmount?.toString()  ?? '') :
      tr.budgetType === 'hours'  ? (tr.totalHours?.toString() ?? '') : ''
    );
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
    const num       = parseFloat(tiBudgetValue);
    const hasBudget = !isNaN(num) && num > 0;
    const w         = parseInt(tiWorkersValue);
    const hasWorkers = !isNaN(w) && w > 0;
    const hrs       = hasBudget && tiBudgetType === 'hours' ? num : null;
    // totalWorkingHrs is only meaningful when budgetType is 'hours'
    const totalWorkingHrs = hrs && hasWorkers ? hrs * w : null;
    return {
      ...tiTrade,
      budgetType:      hasBudget ? tiBudgetType : null,
      maxAmount:       hasBudget && tiBudgetType === 'amount' ? num : null,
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
    const w = parseInt(tiWorkersValue);
    if (!tiWorkersValue || isNaN(w) || w < MIN_WORKERS)
      return `Minimum ${MIN_WORKERS} worker required`;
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
    setTrades((prev) => prev.filter((x) => x.name !== name));
    if (selectedTradeName === name) setSelectedTradeName(null);
  };

  const available = TRADE_PROFESSIONALITIES.filter((tr) => !trades.some((x) => x.name === tr));
  const isEmpty   = trades.length === 0;

  const handleSave = async () => {
    setError('');
    const zipTrim  = zip.trim();
    const cityTrim = city.trim();
    const nameTrim    = name.trim();
    if (!nameTrim) return setError(t.nameError);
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
                  <button onClick={() => doDelete(true)} disabled={saving}
                    className="flex-1 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-sm font-bold shadow transition disabled:opacity-60">
                    {saving ? '…' : `🗑️ ${t.del.deleteAll}`}
                  </button>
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
                <p className="text-xs font-bold text-slate-500 uppercase tracking-wide">{t.current}</p>
                {selectedTradeName && (
                  <button
                    type="button"
                    onClick={openTradeInfo}
                    className="flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-xl bg-orange-500 hover:bg-orange-400 text-white shadow shadow-orange-200 transition-all active:scale-95"
                  >
                    📋 {t.manageBtn}
                  </button>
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
                    return (
                      <div
                        key={tr.name}
                        onClick={() => setSelectedTradeName((prev) => prev === tr.name ? null : tr.name)}
                        className={`group flex items-center gap-1.5 pl-3 pr-1.5 py-1.5 rounded-xl border-2 text-xs font-semibold cursor-pointer transition-all duration-150 active:scale-95 ${
                          isSelected
                            ? 'bg-orange-400 border-orange-400 text-white shadow shadow-orange-200 scale-[1.03]'
                            : tr.assigned
                              ? 'bg-orange-50 border-orange-300 text-orange-700 hover:border-orange-400'
                              : 'bg-amber-50 border-amber-200 text-amber-800 hover:border-amber-400'
                        }`}
                      >
                        {tr.assigned && <span className={isSelected ? 'text-white' : 'text-orange-500'}>✓</span>}
                        <span>{tr.name}</span>
                        {!isSelected && <BudgetBadge trade={tr} />}
                        {!isSelected && tr.requiredDate && (
                          <span className="text-xs font-semibold text-sky-600 bg-sky-50 border border-sky-200 px-1.5 py-0.5 rounded-lg">📅 {tr.requiredDate}</span>
                        )}
                        {!isSelected && tr.workers_no && (
                          <span className="text-xs font-semibold text-blue-600 bg-blue-50 border border-blue-200 px-1.5 py-0.5 rounded-lg">👷 {tr.workers_no}</span>
                        )}
                        {isSelected && (
                          <span className="text-[10px] text-white/80 font-normal">tap again to deselect</span>
                        )}
                        <button
                          type="button"
                          onClick={(e) => { e.stopPropagation(); removeTrade(tr.name); }}
                          title="Remove"
                          className={`w-5 h-5 rounded-full flex items-center justify-center font-bold transition text-xs ml-0.5 ${
                            isSelected
                              ? 'bg-white/30 hover:bg-white/50 text-white'
                              : 'bg-amber-200 hover:bg-red-200 text-amber-700 hover:text-red-600'
                          }`}
                        >×</button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {isEmpty && (
              <div className="flex items-center gap-2 bg-amber-50 border border-amber-200 rounded-2xl px-4 py-3 -mt-2">
                <span className="text-amber-500 text-base">ℹ️</span>
                <span className="text-xs text-amber-700">{t.warn}</span>
              </div>
            )}

            {/* Available trades */}
            <div>
              <p className="text-xs font-bold text-slate-500 uppercase tracking-wide mb-3">{t.available}</p>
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
              <button
                type="button"
                onClick={handleDelete}
                disabled={saving}
                className="px-4 py-2 rounded-xl border border-red-200 text-red-600 bg-red-50 hover:bg-red-100 text-sm font-semibold transition disabled:opacity-60"
              >
                🗑️ {t.del.btn}
              </button>
            </div>
          </div>

          <div className="px-8 py-5 border-t border-slate-100 flex gap-3 flex-shrink-0">
            <button
              onClick={handleSave}
              disabled={saving}
              className="flex-1 bg-gradient-to-r from-amber-500 to-sky-400 hover:from-amber-400 disabled:opacity-60 text-white font-semibold py-3 rounded-2xl shadow shadow-amber-200 transition-all active:scale-[0.99] text-sm"
            >
              {saving ? t.btn.saving : t.btn.save}
            </button>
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
              <p className="text-base font-extrabold text-slate-800 mb-4">{pendingTrade}</p>

              <div className="flex gap-2 mb-4">
                <button type="button" onClick={() => setBudgetType('amount')}
                  className={`flex-1 py-2 rounded-xl text-xs font-bold border-2 transition ${budgetType === 'amount' ? 'bg-emerald-50 border-emerald-400 text-emerald-700' : 'bg-white border-slate-200 text-slate-500 hover:border-emerald-300'}`}>
                  {tb.typeAmount}
                </button>
                <button type="button" onClick={() => setBudgetType('hours')}
                  className={`flex-1 py-2 rounded-xl text-xs font-bold border-2 transition ${budgetType === 'hours' ? 'bg-violet-50 border-violet-400 text-violet-700' : 'bg-white border-slate-200 text-slate-500 hover:border-violet-300'}`}>
                  {tb.typeHours}
                </button>
              </div>

              <div className="relative mb-3">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-sm select-none">
                  {budgetType === 'amount' ? '$' : '⏱'}
                </span>
                <input
                  type="number" min="0" step={budgetType === 'amount' ? '0.01' : '1'}
                  value={budgetValue} onChange={(e) => setBudgetValue(e.target.value)}
                  placeholder={budgetType === 'amount' ? tb.amountHint : tb.hoursHint}
                  className="w-full pl-8 pr-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-300 transition"
                  autoFocus
                  onKeyDown={(e) => { if (e.key === 'Enter') confirmBudget(false); }}
                />
              </div>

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
            </div>

            {budgetError && (
              <p className="mx-6 mb-2 text-xs font-semibold text-red-500 bg-red-50 border border-red-200 rounded-xl px-3 py-2 text-center">
                ⚠️ {budgetError}
              </p>
            )}
            <div className="px-6 pb-5 flex gap-2">
              <button type="button" onClick={() => confirmBudget(false)}
                className="flex-1 bg-gradient-to-r from-sky-500 to-sky-400 hover:from-sky-400 text-white font-semibold py-2.5 rounded-xl text-sm shadow shadow-sky-200 transition-all active:scale-[0.98]">
                {tb.next}
              </button>
              <button type="button" onClick={() => { setBudgetError(''); confirmBudget(true); }}
                className="px-3 py-2.5 rounded-xl border border-slate-200 text-slate-500 hover:bg-slate-50 font-medium text-xs transition">
                {tb.skip}
              </button>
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
              <button type="button" onClick={confirmWithDate} disabled={!selectedDate}
                className="flex-1 bg-gradient-to-r from-sky-500 to-emerald-400 hover:from-sky-400 disabled:opacity-40 disabled:cursor-not-allowed text-white font-bold py-3 rounded-2xl text-sm shadow shadow-sky-200 transition-all active:scale-[0.98]">
                {td.confirm}
              </button>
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
              </div>
              <button onClick={() => { setTradeInfoOpen(false); setTiError(''); }}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-500 hover:text-slate-700 transition text-lg">×</button>
            </div>

            <div className="overflow-y-auto flex-1 px-6 py-4 space-y-4">

              {/* Budget section */}
              <div>
                <p className="text-xs font-bold text-slate-500 uppercase tracking-wide mb-2">{ti.budgetLabel}</p>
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
                <div className="relative mb-3">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-sm select-none">
                    {tiBudgetType === 'amount' ? '$' : '⏱'}
                  </span>
                  <input
                    type="number" min="0" step={tiBudgetType === 'amount' ? '0.01' : '1'}
                    value={tiBudgetValue} onChange={(e) => setTiBudgetValue(e.target.value)}
                    placeholder={tiBudgetType === 'amount' ? ti.amountHint : ti.hoursHint}
                    className="w-full pl-8 pr-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-300 transition"
                  />
                </div>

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
              </div>

              {/* Date section */}
              <div>
                <p className="text-xs font-bold text-slate-500 uppercase tracking-wide mb-2">{ti.dateLabel}</p>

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
                      <button key={key} type="button" onClick={() => setTiSelectedDate((prev) => prev === key ? null : key)}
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
                <button type="button" onClick={approveTradeInfo}
                  className="w-full bg-gradient-to-r from-emerald-500 to-emerald-400 hover:from-emerald-400 text-white font-bold py-2.5 rounded-2xl text-sm shadow shadow-emerald-200 transition-all active:scale-[0.99]">
                  {ti.approve}
                </button>
              )}
              {tiTrade.assigned && (
                <div className="w-full flex items-center justify-center gap-2 bg-emerald-50 border border-emerald-200 rounded-2xl py-2.5">
                  <span className="text-emerald-500 text-sm font-bold">{ti.approved}</span>
                </div>
              )}
              <div className="flex gap-2">
                <button type="button" onClick={confirmTradeInfo}
                  className="flex-1 bg-gradient-to-r from-orange-500 to-amber-400 hover:from-orange-400 text-white font-bold py-2.5 rounded-2xl text-sm shadow shadow-orange-200 transition-all active:scale-[0.99]">
                  {ti.update}
                </button>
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
