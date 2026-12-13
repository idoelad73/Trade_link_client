import { useState, useRef, useEffect } from 'react';
import { createSite } from '../../api/contractor.js';
import useUIStore from '../../stores/uiStore.js';
import { TRADE_PROFESSIONALITIES } from '../../constants/trades.js';
import RateCommentModal from '../shared/RateCommentModal.jsx';
import AddressField from '../shared/AddressField.jsx';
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

// US ZIP: 12345 or 12345-6789 (the server checks the same rule)
const ZIP_RE = /^\d{5}(-\d{4})?$/;

// Trade budget rules — the same numbers as the Manage Trades form
const MIN_AMOUNT  = 180;  // minimum "$ amount" budget
const MIN_WORKERS = 1;    // minimum number of workers

const content = {
  en: {
    badge:   '🏗️ New Project',
    title:   'Add a Project',
    labels: {
      name:    'Project Name',
      type:    'Project Type',
      address: 'Street Address',
      addressHint: 'Kept private — trade pros only see city and ZIP until they are booked.',
      zip:     'ZIP Code',
      city:    'City',
      trades:  'Trades Needed',
      photo:   'Project Photo',
      optional:'(optional)',
      required:'*',
    },
    types:      { residential: '🏠 Residential', commercial: '🏢 Commercial' },
    photoHint:  'Click to upload a photo',
    selected:   (n) => `${n} selected`,
    btn:        { create: 'Create Project', creating: 'Creating…', cancel: 'Cancel' },
    errors: {
      name:    'Project name is required.',
      type:    'Project type is required.',
      address: 'Project street address is required.',
      zip:     'Please enter a valid 5-digit US ZIP code.',
      trades:  'Please select at least one trade needed.',
      server:  'Failed to create project. Please try again.',
    },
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
      errAmount:  `Enter a maximum amount of at least $${MIN_AMOUNT}, or choose Total Hours.`,
      errHours:   'Enter the job hours — they are needed to calculate the deposit.',
      errWorkers: 'Enter the number of workers (at least 1).',
      workersHint: 'Number of workers',
      next:       'Next: Pick Date →',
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
    help: {
      intro:       'Describe your job site and pick the trades you need — trade pros will see it and can apply.',
      typeTip:     'Choose whether the work is at a home or at a business property.',
      tradesTip:   'Tap a trade to add it with its budget, job hours and start date; tap it again to remove it.',
      photoTip:    'Add a photo so trade pros can see the site before they apply.',
      createTip:   'Saves the project and makes its trades visible to trade pros.',
      budgetIntro: 'Set the budget, job hours and number of workers for this trade, then pick its start date.',
      amountTip:   `Caps the total dollar amount you will pay for this trade (minimum $${MIN_AMOUNT}). You also enter the job hours.`,
      hoursTip:    'Caps the total number of hours you will pay for this trade.',
      commentTip:  'Optionally explain to trade pros how you set this rate.',
      nextTip:     'Keeps this budget and moves on to choosing the start date.',
      dateIntro:   'Pick the day you need this trade to start, then add it to the project.',
      addTradeTip: 'Adds this trade to the project with the chosen budget and start date.',
    },
  },
  es: {
    badge:   '🏗️ Nuevo Proyecto',
    title:   'Agregar Proyecto',
    labels: {
      name:    'Nombre del Proyecto',
      type:    'Tipo de Proyecto',
      address: 'Dirección',
      addressHint: 'Es privada — los profesionales solo ven la ciudad y el código postal hasta ser reservados.',
      zip:     'Código Postal (ZIP)',
      city:    'Ciudad',
      trades:  'Oficios Necesarios',
      photo:   'Foto del Proyecto',
      optional:'(opcional)',
      required:'*',
    },
    types:      { residential: '🏠 Residencial', commercial: '🏢 Comercial' },
    photoHint:  'Haz clic para subir una foto',
    selected:   (n) => `${n} seleccionados`,
    btn:        { create: 'Crear Proyecto', creating: 'Creando…', cancel: 'Cancelar' },
    errors: {
      name:    'El nombre del proyecto es obligatorio.',
      type:    'El tipo de proyecto es obligatorio.',
      address: 'La dirección del proyecto es obligatoria.',
      zip:     'Ingresa un código postal (ZIP) válido de 5 dígitos.',
      trades:  'Selecciona al menos un oficio necesario.',
      server:  'Error al crear el proyecto. Inténtalo de nuevo.',
    },
    budget: {
      title:      'Establecer Presupuesto para',
      typeAmount: '💰 Monto Total',
      typeHours:  '⏱️ Horas Totales',
      amountHint: 'Monto máximo ($)',
      hoursHint:  'Total de horas',
      jobHoursHint: 'Horas del trabajo (para el depósito)',
      hoursNote:  'Las horas son obligatorias — el depósito es trabajadores × tarifa por hora × horas.',
      hoursNoteAmount: 'Las horas son obligatorias también con un monto total. El monto es lo máximo que pagarás por este oficio; el depósito depende del profesional que contrates: trabajadores × su tarifa por hora × estas horas.',
      errAmount:  `Ingresa un monto máximo de al menos $${MIN_AMOUNT}, o elige Horas Totales.`,
      errHours:   'Ingresa las horas del trabajo — se necesitan para calcular el depósito.',
      errWorkers: 'Ingresa el número de trabajadores (al menos 1).',
      workersHint: 'Número de trabajadores',
      next:       'Siguiente: Elegir Fecha →',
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
    help: {
      intro:       'Describe tu obra y elige los oficios que necesitas — los profesionales la verán y podrán postularse.',
      typeTip:     'Elige si el trabajo es en una vivienda o en un local comercial.',
      tradesTip:   'Toca un oficio para agregarlo con su presupuesto, horas del trabajo y fecha de inicio; tócalo de nuevo para quitarlo.',
      photoTip:    'Agrega una foto para que los profesionales vean la obra antes de postularse.',
      createTip:   'Guarda el proyecto y hace visibles sus oficios para los profesionales.',
      budgetIntro: 'Define el presupuesto, las horas del trabajo y el número de trabajadores para este oficio, y luego elige la fecha de inicio.',
      amountTip:   `Limita el monto total en dólares que pagarás por este oficio (mínimo $${MIN_AMOUNT}). También ingresas las horas del trabajo.`,
      hoursTip:    'Limita el total de horas que pagarás por este oficio.',
      commentTip:  'Explica opcionalmente a los profesionales cómo fijaste esta tarifa.',
      nextTip:     'Guarda este presupuesto y pasa a elegir la fecha de inicio.',
      dateIntro:   'Elige el día en que necesitas que empiece este oficio y agrégalo al proyecto.',
      addTradeTip: 'Agrega este oficio al proyecto con el presupuesto y la fecha elegidos.',
    },
  },
};

const inputCls =
  'w-full rounded-xl border border-slate-200 bg-white/80 px-4 py-3 text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-300 transition';

function BudgetBadge({ trade }) {
  if (trade.budgetType === 'amount' && trade.maxAmount)
    return (
      <>
        <span className="ml-1 text-[10px] font-bold text-emerald-600 bg-emerald-50 border border-emerald-200 px-1 py-0.5 rounded">${trade.maxAmount}</span>
        {trade.totalHours ? <span className="ml-1 text-[10px] font-bold text-violet-600 bg-violet-50 border border-violet-200 px-1 py-0.5 rounded">{trade.totalHours}h</span> : null}
      </>
    );
  if (trade.budgetType === 'hours' && trade.totalHours)
    return <span className="ml-1 text-[10px] font-bold text-violet-600 bg-violet-50 border border-violet-200 px-1 py-0.5 rounded">{trade.totalHours}h</span>;
  return null;
}

function DateBadge({ trade }) {
  if (!trade.requiredDate) return null;
  return <span className="ml-1 text-[10px] font-bold text-sky-600 bg-sky-50 border border-sky-200 px-1 py-0.5 rounded">📅 {trade.requiredDate}</span>;
}

export default function AddSiteModal({ onClose, onCreated }) {
  const lang = useUIStore((s) => s.lang);
  const t = content[lang];
  const tb = t.budget;
  const td = t.datePick;
  const th = t.help;

  const today    = new Date();
  const todayKey = toDateKey(today.getFullYear(), today.getMonth(), today.getDate());

  const photoInputRef = useRef();
  const [form,         setForm]         = useState({ name: '', type: '', address: '', zip: '', city: '' });
  const [trades,       setTrades]       = useState([]); // [{name, assigned, budgetType, maxAmount, totalHours, requiredDate}]
  const [photoFile,    setPhotoFile]    = useState(null);
  const [photoPreview, setPhotoPreview] = useState(null);
  const [loading,      setLoading]      = useState(false);
  const [error,        setError]        = useState('');

  // budget mini-modal (step 1)
  const [pendingTrade,  setPendingTrade]  = useState(null);
  const [budgetType,    setBudgetType]    = useState('amount');
  const [budgetValue,   setBudgetValue]   = useState('');   // max $ amount ("amount" budget only)
  const [hoursValue,    setHoursValue]    = useState('');   // job hours — always required
  const [workersValue,  setWorkersValue]  = useState('');
  const [budgetError,   setBudgetError]   = useState('');
  const [rateComment,   setRateComment]   = useState('');
  const [commentOpen,   setCommentOpen]   = useState(false);

  // date picker mini-modal (step 2)
  const [pendingDateEntry, setPendingDateEntry] = useState(null);
  const [dateViewYear,  setDateViewYear]  = useState(today.getFullYear());
  const [dateViewMonth, setDateViewMonth] = useState(today.getMonth());
  const [selectedDate,  setSelectedDate]  = useState(null);

  const maxDateMonth   = today.getMonth() === 11 ? 0  : today.getMonth() + 1;
  const maxDateYear    = today.getMonth() === 11 ? today.getFullYear() + 1 : today.getFullYear();
  const isDateMaxMonth = dateViewYear === maxDateYear  && dateViewMonth === maxDateMonth;
  const isDateMinMonth = dateViewYear === today.getFullYear() && dateViewMonth === today.getMonth();

  useEffect(() => {
    const h = (e) => {
      if (e.key !== 'Escape') return;
      // The comment editor closes itself; bail so this handler doesn't also
      // tear down the budget step or the whole modal in the same keypress.
      if (commentOpen)      { return; }
      if (pendingDateEntry) { setPendingDateEntry(null); return; }
      if (pendingTrade)     { setPendingTrade(null);     return; }
      onClose();
    };
    document.addEventListener('keydown', h);
    return () => document.removeEventListener('keydown', h);
  }, [onClose, pendingTrade, pendingDateEntry, commentOpen]);

  const set = (field) => (e) => setForm((f) => ({ ...f, [field]: e.target.value }));

  const handleTradeClick = (name) => {
    const exists = trades.some((x) => x.name === name);
    if (exists) {
      setTrades((prev) => prev.filter((x) => x.name !== name));
    } else {
      setPendingTrade(name);
      setBudgetType('amount');
      setBudgetValue('');
      setHoursValue('');
      setWorkersValue('');
      setBudgetError('');
      setRateComment('');
    }
  };

  // Job hours are mandatory on every trade: the deposit is workers × hourly
  // rate × hours, so a trade without hours could be booked but never get a
  // deposit — and the trade pro could not start work. A "$ amount" budget
  // therefore asks for the hours too, and there is no "No budget" shortcut.
  const confirmBudget = () => {
    setBudgetError('');
    const amount = parseFloat(budgetValue);
    const hours  = parseFloat(hoursValue);
    const w      = parseInt(workersValue);
    // Same rules as the Manage Trades form (add and edit), so a trade that was
    // accepted here can always be edited later without new demands.
    if (budgetType === 'amount' && !(amount >= MIN_AMOUNT)) return setBudgetError(tb.errAmount);
    if (!(hours > 0))                                       return setBudgetError(tb.errHours);
    if (!(w >= MIN_WORKERS))                                return setBudgetError(tb.errWorkers);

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

  const handlePhoto = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoFile(file);
    setPhotoPreview(URL.createObjectURL(file));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!form.name.trim())    return setError(t.errors.name);
    if (!form.type)           return setError(t.errors.type);
    if (!form.address.trim())           return setError(t.errors.address);
    if (!ZIP_RE.test(form.zip.trim())) return setError(t.errors.zip);
    if (!trades.length)       return setError(t.errors.trades);

    setLoading(true);
    try {
      const fd = new FormData();
      fd.append('name',         form.name);
      fd.append('type',         form.type);
      fd.append('address',      form.address.trim());
      fd.append('zip',          form.zip.trim());
      if (form.city.trim()) fd.append('city', form.city.trim());
      fd.append('tradesNeeded', JSON.stringify(trades));
      if (photoFile) fd.append('photo', photoFile);
      const site = await createSite(fd);
      onCreated(site);
      onClose();
    } catch (err) {
      setError(err?.response?.data?.message || t.errors.server);
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm"
        onClick={(e) => e.target === e.currentTarget && !pendingTrade && !pendingDateEntry && onClose()}>
        <div className="relative w-full max-w-lg bg-white rounded-3xl shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">

          <div className="h-1.5 w-full bg-gradient-to-r from-sky-400 to-amber-400 flex-shrink-0" />

          <div className="flex items-center justify-between px-8 py-5 border-b border-slate-100 flex-shrink-0">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1 rounded-full bg-sky-100 text-sky-700 border border-sky-200 mb-2">{t.badge}</div>
              <h2 className="text-xl font-extrabold text-slate-800">{t.title}</h2>
              <Intro>{th.intro}</Intro>
            </div>
            <button onClick={onClose} className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-500 hover:text-slate-700 transition text-lg">×</button>
          </div>

          <form onSubmit={handleSubmit} className="overflow-y-auto px-8 py-6 flex-1 space-y-5">

            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1 uppercase tracking-wide">{t.labels.name} <span className="text-red-400">{t.labels.required}</span></label>
              <input className={inputCls} value={form.name} onChange={set('name')} placeholder="Downtown Office Renovation" />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1 uppercase tracking-wide">{t.labels.type} <span className="text-red-400">{t.labels.required}</span><InfoTip text={th.typeTip} side="bottom" /></label>
              <div className="flex gap-3">
                {['residential', 'commercial'].map((tp) => (
                  <button key={tp} type="button" onClick={() => setForm((f) => ({ ...f, type: tp }))}
                    className={`flex-1 py-3 rounded-2xl text-sm font-semibold border-2 capitalize transition-all duration-150 ${form.type === tp ? 'bg-amber-500 border-amber-500 text-white shadow' : 'bg-white border-amber-200 text-amber-700 hover:border-amber-400'}`}>
                    {t.types[tp]}
                  </button>
                ))}
              </div>
            </div>

            {/* Location — private street address + ZIP (required) + city (optional) */}
            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1 uppercase tracking-wide">{t.labels.address} <span className="text-red-400">{t.labels.required}</span></label>
              <AddressField
                onChange={(val) => setForm((f) => ({ ...f, address: val }))}
                onPick={({ zip, city }) => setForm((f) => ({
                  ...f,
                  zip:  zip  ? zip.slice(0, 10) : f.zip,
                  city: city || f.city,
                }))}
                placeholder="456 Oak Ave, Los Angeles, CA 90001"
                inputCls={inputCls}
              />
              <p className="text-[11px] text-slate-400 mt-1">🔒 {t.labels.addressHint}</p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1 uppercase tracking-wide">{t.labels.zip} <span className="text-red-400">{t.labels.required}</span></label>
                <input
                  className={inputCls}
                  value={form.zip}
                  onChange={(e) => setForm((f) => ({ ...f, zip: e.target.value.replace(/[^\d-]/g, '').slice(0, 10) }))}
                  placeholder="10001"
                  inputMode="numeric"
                  autoComplete="postal-code"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1 uppercase tracking-wide">{t.labels.city} <span className="text-slate-400 normal-case font-normal">{t.labels.optional}</span></label>
                <input
                  className={inputCls}
                  value={form.city}
                  onChange={set('city')}
                  placeholder="New York"
                  autoComplete="address-level2"
                  maxLength={100}
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1 uppercase tracking-wide">{t.labels.trades} <span className="text-red-400">{t.labels.required}</span><InfoTip text={th.tradesTip} /></label>
              <div className="flex flex-wrap gap-2 mt-1">
                {TRADE_PROFESSIONALITIES.map((item) => {
                  const tradeObj = trades.find((x) => x.name === item);
                  const active   = !!tradeObj;
                  return (
                    <button key={item} type="button" onClick={() => handleTradeClick(item)}
                      className={`inline-flex items-center px-3 py-1.5 rounded-xl text-xs font-semibold border-2 transition-all duration-150 ${active ? 'bg-sky-500 border-sky-500 text-white' : 'bg-white border-sky-200 text-sky-700 hover:border-sky-400'}`}>
                      {active && <span className="mr-1">✓</span>}
                      {item}
                      {tradeObj && <BudgetBadge trade={tradeObj} />}
                      {tradeObj && <DateBadge trade={tradeObj} />}
                    </button>
                  );
                })}
              </div>
              {trades.length > 0 && <p className="text-xs text-sky-600 font-medium mt-2">{t.selected(trades.length)}</p>}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1 uppercase tracking-wide">
                {t.labels.photo} <span className="text-slate-400 normal-case font-normal">{t.labels.optional}</span>
              </label>
              {photoPreview ? (
                <div className="relative rounded-2xl overflow-hidden border border-amber-100 shadow-sm">
                  <img src={photoPreview} alt="Site preview" className="w-full h-40 object-cover" />
                  <button type="button" onClick={() => { setPhotoFile(null); setPhotoPreview(null); photoInputRef.current.value = ''; }}
                    className="absolute top-2 right-2 w-7 h-7 rounded-full bg-black/50 text-white text-sm flex items-center justify-center hover:bg-black/70 transition">×</button>
                </div>
              ) : (
                <Tip text={th.photoTip} block>
                <button type="button" onClick={() => photoInputRef.current.click()}
                  className="w-full border-2 border-dashed border-amber-200 rounded-2xl py-8 text-center text-sm text-amber-600 hover:border-amber-400 hover:bg-amber-50 transition-all">
                  <span className="text-2xl block mb-1">📷</span>{t.photoHint}
                </button>
                </Tip>
              )}
              <input ref={photoInputRef} type="file" accept="image/*" className="hidden" onChange={handlePhoto} />
            </div>

            {error && <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-600">{error}</div>}
          </form>

          <div className="px-8 py-5 border-t border-slate-100 flex gap-3 flex-shrink-0">
            <Tip text={th.createTip} className="flex-1">
            <button onClick={handleSubmit} disabled={loading}
              className="flex-1 bg-gradient-to-r from-amber-500 to-sky-400 hover:from-amber-400 disabled:opacity-60 text-white font-semibold py-3 rounded-2xl shadow shadow-amber-200 transition-all active:scale-[0.99] text-sm">
              {loading ? t.btn.creating : t.btn.create}
            </button>
            </Tip>
            <button onClick={onClose} className="px-6 py-3 rounded-2xl border border-slate-200 text-slate-500 hover:bg-slate-50 font-medium text-sm transition">{t.btn.cancel}</button>
          </div>
        </div>
      </div>

      {/* ── Budget mini-modal ────────────────────────────────── */}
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
                    onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); confirmBudget(); } }}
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
                  onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); confirmBudget(); } }}
                />
              </div>
              <p className="text-[11px] text-slate-400 mb-3"><span className="text-red-400">*</span> {budgetType === 'amount' ? tb.hoursNoteAmount : tb.hoursNote}</p>

              {/* Workers needed */}
              <div className="relative mb-5">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-sm select-none">👷</span>
                <input
                  type="number" min="1" step="1"
                  value={workersValue} onChange={(e) => setWorkersValue(e.target.value)}
                  placeholder={tb.workersHint}
                  aria-label={tb.workersHint}
                  onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); confirmBudget(); } }}
                  className="w-full pl-9 pr-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-300 transition"
                />
              </div>

              {/* Free-text explanation of how this rate was set — travels with the
                  trade entry and is shown read-only to trade pros on job cards. */}
              <Tip text={th.commentTip} block>
              <button
                type="button"
                onClick={() => setCommentOpen(true)}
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
              <button type="button" onClick={() => setPendingTrade(null)}
                className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-500 hover:bg-slate-50 font-medium text-sm transition">
                {tb.cancel}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Rate comment editor (sits above the budget step) ─── */}
      {commentOpen && (
        <RateCommentModal
          tradeName={pendingTrade}
          value={rateComment}
          onSave={setRateComment}
          onClose={() => setCommentOpen(false)}
        />
      )}

      {/* ── Date picker mini-modal ───────────────────────────── */}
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
              {buildCalendar(dateViewYear, dateViewMonth).map((day, i) => {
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
    </>
  );
}
