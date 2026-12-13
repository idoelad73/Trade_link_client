import { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { z } from 'zod';
import Navbar from '../../components/Navbar';
import useUIStore from '../../stores/uiStore';
import useAuthStore from '../../stores/authStore';
import Swal from 'sweetalert2';
import { registerTrade } from '../../api/auth.js';
import { rateInRange } from '../../utils/hourlyRate.js';
import { isBlank } from '../../utils/requiredText.js';
import { TRADE_PROFESSIONALITIES } from '../../constants/trades.js';
import TermsCheckbox, { termsError, TERMS_VERSION } from '../../components/shared/TermsCheckbox.jsx';
import api from '../../api/axios.js';
import PasswordChecklist from '../../components/shared/PasswordChecklist.jsx';
import PasswordInfoTip from '../../components/shared/PasswordInfoTip.jsx';
import { isPasswordValid, passwordPolicyError } from '../../utils/passwordPolicy.js';
import Tip, { InfoTip } from '../../components/shared/Tip.jsx';
import Intro from '../../components/shared/Intro.jsx';

const RequiredMark = () => <span className="text-red-500 ml-0.5" aria-hidden="true">*</span>;

const emailSchema = z.object({
  email:        z.string().email('Invalid email address'),
  confirmEmail: z.string(),
}).refine(d => d.email === d.confirmEmail, {
  message: 'Email addresses do not match',
  path: ['confirmEmail'],
});

const content = {
  en: {
    title: 'Trade Professional Registration',
    subtitle: 'Join TradeLink and connect with clients who need your expertise.',
    sections: {
      personal: 'Personal Information',
      professional: 'Professional Details',
      documents: 'Documents & Certifications',
      location: 'Location Sharing',
      bank: 'Payments Wallet',
    },
    fields: {
      fullName: 'Full Name',
      email: 'Email Address',
      confirmEmail: 'Confirm Email Address',
      password: 'Password',
      confirmPassword: 'Confirm Password',
      phone: 'Phone Number',
      professionality: 'Select your trade',
      employmentType: 'Work type',
      optional: '(optional)',
      workTypeRequired: 'Please choose your work type.',
      zipRequired: 'Please enter a 5-digit ZIP code.',
      employmentPlaceholder: 'Select work type',
      employmentOptions: { self_employed: 'Self-employed', subcontractor: 'Subcontractor' },
      address: 'Street Address',
      city: 'City',
      state: 'State',
      zip: 'ZIP Code',
      hourlyRate: 'Hourly Rate',
      rateRequired: 'Please enter your hourly rate (a number above $0).',
      rateRange: 'Your hourly rate must be between $1 and $1,000, in whole dollars (no cents).',
      locationMissingTitle: 'We could not find your address on the map',
      locationMissing: 'Your account is ready, but until your address is found contractors cannot see you in their search and Find Jobs will not work. Open Trade Info, check your address and press Save — or turn on Location Sharing there.',
      photo: 'Profile Photo',
      licenseDoc: 'Trade License',
      insuranceDoc: 'Insurance Certificate',
      cv: 'CV / Resume',
      locationConsent: 'Allow location sharing',
      locationDesc: 'Sharing your location helps nearby clients find you. You can change this in settings.',
    },
    locationModal: {
      title: 'Enable Location Sharing?',
      body: 'Your location will be used to show you to clients in your area. TradeLink will never share your precise location publicly.',
      allow: 'Allow',
      decline: 'Not now',
    },
    placeholders: {
      fullName: 'John Smith',
      email: 'you@example.com',
      phone: '+1 (555) 000-0000',
      address: '123 Main St',
      city: 'New York',
      state: 'NY',
      zip: '10001',
    },
    fileHint: 'PDF, Word, or image — max 10 MB',
    submit: 'Create Account',
    submitting: 'Creating account…',
    loginPrompt: 'Already have an account?',
    login: 'Sign in',
    bank: {
      intro:        'Your job earnings collect in your TradeLink wallet. You add your bank account only when you cash out — no bank or SSN needed now.',
      dob:          'Date of Birth (optional)',
      tos:          'I agree to the Stripe Connected Account Agreement and authorize TradeLink to open a payment wallet for me with Stripe.',
      tosLink:      'Stripe Connected Account Agreement',
      agreementRequired: 'Please agree to the Stripe Connected Account Agreement to continue.',
    },
    errors: {
      passwordMatch: 'Passwords do not match',
      emailMatch: 'Email addresses do not match',
      required: 'All fields are required',
      blankName: 'Please enter your full name.',
      blankPhone: 'Please enter your phone number.',
    },
    requiredNote: 'Fields marked * are required.',
    intros: {
      personal: 'Your name, contact details and login; contractors see your name and photo on your profile.',
      professional: 'Tell contractors what you do, where you work and what you charge per hour.',
      documents: 'Optional: upload your license, insurance and CV so contractors trust you faster.',
      location: 'Optional: share your location so nearby contractors can find you in search.',
    },
    tips: {
      back: 'Returns to the Professional Trade Area overview without saving this form.',
      photo: 'A clear photo of your face helps contractors recognise and trust you.',
      professionality: 'Pick your main trade; contractors search for trade pros by this.',
      employmentType: 'Choose self-employed if you work for yourself, subcontractor if you work under another company.',
      address: 'Start typing and pick a suggestion to fill in city, state and ZIP for you.',
      hourlyRate: 'What you charge per hour; it sets your pay and the deposit contractors hold when they book you.',
      licenseDoc: 'Upload a photo or PDF of your trade license, if you have one.',
      insuranceDoc: 'Upload your liability insurance certificate, if you have one.',
      cv: 'Upload a CV showing your past jobs and experience.',
      stripe: 'Required: Stripe holds your earnings in a wallet until you cash out to your bank.',
      location: 'Turn on to share your current location; you can turn it off later in your profile.',
      allow: 'Lets your browser share your location with TradeLink.',
      terms: 'You must accept the Terms of Use before the account can be created.',
      submit: 'Creates your trade pro account and wallet, then opens your dashboard.',
      signIn: 'Opens the trade pro sign-in window instead of creating a new account.',
    },
  },
  es: {
    title: 'Registro de Profesional',
    subtitle: 'Únete a TradeLink y conecta con clientes que necesitan tu experiencia.',
    sections: {
      personal: 'Información Personal',
      professional: 'Detalles Profesionales',
      documents: 'Documentos y Certificaciones',
      location: 'Compartir Ubicación',
      bank: 'Billetera de Pagos',
    },
    fields: {
      fullName: 'Nombre Completo',
      email: 'Correo Electrónico',
      confirmEmail: 'Confirmar Correo Electrónico',
      password: 'Contraseña',
      confirmPassword: 'Confirmar Contraseña',
      phone: 'Número de Teléfono',
      professionality: 'Selecciona tu oficio',
      employmentType: 'Tipo de trabajo',
      optional: '(opcional)',
      workTypeRequired: 'Elige tu tipo de trabajo.',
      zipRequired: 'Ingresa un código postal de 5 dígitos.',
      employmentPlaceholder: 'Selecciona el tipo de trabajo',
      employmentOptions: { self_employed: 'Trabajador independiente', subcontractor: 'Subcontratista' },
      address: 'Calle / Dirección',
      city: 'Ciudad',
      state: 'Estado',
      zip: 'Código Postal',
      hourlyRate: 'Tarifa por Hora',
      rateRequired: 'Ingresa tu tarifa por hora (un número mayor que $0).',
      rateRange: 'Tu tarifa por hora debe estar entre $1 y $1,000, en dólares enteros (sin centavos).',
      locationMissingTitle: 'No pudimos encontrar tu dirección en el mapa',
      locationMissing: 'Tu cuenta está lista, pero hasta que se encuentre tu dirección los contratistas no te verán en su búsqueda y Buscar Trabajos no funcionará. Abre Info del Profesional, revisa tu dirección y pulsa Guardar — o activa Compartir Ubicación allí.',
      photo: 'Foto de Perfil',
      licenseDoc: 'Licencia Comercial',
      insuranceDoc: 'Certificado de Seguro',
      cv: 'CV / Currículum',
      locationConsent: 'Permitir compartir ubicación',
      locationDesc: 'Compartir tu ubicación ayuda a los clientes cercanos a encontrarte.',
    },
    locationModal: {
      title: '¿Activar Compartir Ubicación?',
      body: 'Tu ubicación se usará para mostrarte a clientes en tu área. TradeLink nunca compartirá tu ubicación exacta públicamente.',
      allow: 'Permitir',
      decline: 'Ahora no',
    },
    placeholders: {
      fullName: 'Juan García',
      email: 'tu@ejemplo.com',
      phone: '+1 (555) 000-0000',
      address: 'Calle Principal 123',
      city: 'Miami',
      state: 'FL',
      zip: '33101',
    },
    fileHint: 'PDF, Word o imagen — máx. 10 MB',
    submit: 'Crear Cuenta',
    submitting: 'Creando cuenta…',
    loginPrompt: '¿Ya tienes cuenta?',
    login: 'Iniciar sesión',
    bank: {
      intro:        'Tus ganancias se acumulan en tu billetera de TradeLink. Agregas tu cuenta bancaria solo al retirar — no necesitas banco ni SSN ahora.',
      dob:          'Fecha de Nacimiento (opcional)',
      tos:          'Acepto el Acuerdo de Cuenta Conectada de Stripe y autorizo a TradeLink a abrir una billetera de pagos para mí con Stripe.',
      tosLink:      'Acuerdo de Cuenta Conectada de Stripe',
      agreementRequired: 'Debes aceptar el Acuerdo de Cuenta Conectada de Stripe para continuar.',
    },
    errors: {
      passwordMatch: 'Las contraseñas no coinciden',
      emailMatch: 'Los correos electrónicos no coinciden',
      required: 'Todos los campos son obligatorios',
      blankName: 'Ingresa tu nombre completo.',
      blankPhone: 'Ingresa tu número de teléfono.',
    },
    requiredNote: 'Los campos marcados con * son obligatorios.',
    intros: {
      personal: 'Tu nombre, datos de contacto y acceso; los contratistas ven tu nombre y foto en tu perfil.',
      professional: 'Cuéntales a los contratistas qué haces, dónde trabajas y cuánto cobras por hora.',
      documents: 'Opcional: sube tu licencia, seguro y CV para que los contratistas confíen en ti antes.',
      location: 'Opcional: comparte tu ubicación para que los contratistas cercanos te encuentren.',
    },
    tips: {
      back: 'Vuelve a la presentación del Área de Profesionales sin guardar este formulario.',
      photo: 'Una foto clara de tu cara ayuda a que los contratistas te reconozcan y confíen en ti.',
      professionality: 'Elige tu oficio principal; los contratistas buscan profesionales por este dato.',
      employmentType: 'Elige independiente si trabajas por tu cuenta, o subcontratista si trabajas para otra empresa.',
      address: 'Empieza a escribir y elige una sugerencia para rellenar ciudad, estado y código postal.',
      hourlyRate: 'Lo que cobras por hora; define tu pago y el depósito que retiene el contratista al contratarte.',
      licenseDoc: 'Sube una foto o PDF de tu licencia de oficio, si la tienes.',
      insuranceDoc: 'Sube tu certificado de seguro de responsabilidad, si lo tienes.',
      cv: 'Sube un CV con tus trabajos anteriores y tu experiencia.',
      stripe: 'Obligatorio: Stripe guarda tus ganancias en una billetera hasta que las retires a tu banco.',
      location: 'Actívalo para compartir tu ubicación actual; puedes desactivarlo luego en tu perfil.',
      allow: 'Permite que tu navegador comparta tu ubicación con TradeLink.',
      terms: 'Debes aceptar los Términos de Uso antes de poder crear la cuenta.',
      submit: 'Crea tu cuenta de profesional y tu billetera, y abre tu panel.',
      signIn: 'Abre la ventana de inicio de sesión de profesional en lugar de crear una cuenta nueva.',
    },
  },
};

// ── Shared input style ────────────────────────────────────────────────────────
const inputCls =
  'w-full rounded-xl border border-slate-200 bg-white/80 px-4 py-3 text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-300 transition';

const labelCls = 'block text-xs font-semibold text-slate-500 mb-1 uppercase tracking-wide';

function SectionHeader({ children, intro }) {
  return (
    <div className="mb-5 mt-8 first:mt-0">
      <div className="flex items-center gap-3">
        <div className="h-px flex-1 bg-gradient-to-r from-sky-200 to-transparent" />
        <span className="text-sm font-bold text-sky-600 uppercase tracking-widest whitespace-nowrap">{children}</span>
        <div className="h-px flex-1 bg-gradient-to-l from-amber-200 to-transparent" />
      </div>
      <Intro tone="sky" className="text-center">{intro}</Intro>
    </div>
  );
}

/* ── Address autocomplete (proxied through /api/address/autocomplete) ──────
   onSelect({ street, city, state, zip }) auto-fills all four trade form fields */
function fmtAddr(p) {
  const parts = [];
  if (p.housenumber && p.street) parts.push(`${p.housenumber} ${p.street}`);
  else if (p.street) parts.push(p.street);
  else if (p.name)   parts.push(p.name);
  if (p.city)     parts.push(p.city);
  if (p.state)    parts.push(p.state);
  if (p.postcode) parts.push(p.postcode);
  return parts.join(', ');
}

function AddressField({ onSelect, inputCls, placeholder, required }) {
  const [query,   setQuery]   = useState('');
  const [items,   setItems]   = useState([]);  // [{label, props}]
  const [busy,    setBusy]    = useState(false);
  const [hi,      setHi]      = useState(-1);
  const inputRef = useRef(null);
  const skipRef  = useRef(false);

  useEffect(() => {
    if (skipRef.current) { skipRef.current = false; return; }
    const q = query.trim();
    if (q.length < 3) { setItems([]); setBusy(false); return; }

    let cancelled = false;
    setBusy(true);

    const tid = setTimeout(async () => {
      try {
        const { data } = await api.get('/address/autocomplete', { params: { q } });
        if (cancelled) return;
        const list = (data.features || [])
          .map(f => ({ label: fmtAddr(f.properties), props: f.properties, coords: f.geometry?.coordinates }))
          .filter(x => x.label)
          .filter((x, i, arr) => arr.findIndex(y => y.label === x.label) === i);
        setItems(list); setHi(-1);
      } catch { if (!cancelled) setItems([]); }
      finally  { if (!cancelled) setBusy(false); }
    }, 400);

    return () => { cancelled = true; clearTimeout(tid); };
  }, [query]);

  useEffect(() => {
    const fn = (e) => { if (inputRef.current && !inputRef.current.parentNode.contains(e.target)) setItems([]); };
    document.addEventListener('mousedown', fn);
    return () => document.removeEventListener('mousedown', fn);
  }, []);

  function pick(item) {
    skipRef.current = true;
    const p = item.props;
    const street = p.housenumber && p.street
      ? `${p.housenumber} ${p.street}`
      : (p.street || p.name || '');
    // coords = [lng, lat] from Photon GeoJSON geometry
    const [lng, lat] = item.coords || [];
    onSelect({
      address: street,
      city:    p.city    || p.locality || '',
      state:   p.state   ? usStateAbbr(p.state) : '',
      zip:     p.postcode || '',
      ...(lat != null && lng != null ? { lat, lng } : {}),
    });
    setQuery(street);
    setItems([]); setHi(-1);
  }

  function onKey(e) {
    if (e.key === 'ArrowDown')            { e.preventDefault(); setHi(h => Math.min(h + 1, items.length - 1)); }
    else if (e.key === 'ArrowUp')         { e.preventDefault(); setHi(h => Math.max(h - 1, -1)); }
    else if (e.key === 'Enter' && hi >= 0){ e.preventDefault(); pick(items[hi]); }
    else if (e.key === 'Escape')            setItems([]);
  }

  const charsLeft = 3 - query.trim().length;

  return (
    <div className="relative">
      <style>{`@keyframes addr-spin{to{transform:rotate(360deg)}}`}</style>
      <div className="relative">
        <input
          ref={inputRef} type="text" autoComplete="off" required={required}
          value={query}
          onChange={e => { setQuery(e.target.value); onSelect({ address: e.target.value }); }}
          onKeyDown={onKey} placeholder={placeholder} className={inputCls}
        />
        {busy && (
          <span aria-hidden style={{position:'absolute',right:12,top:'50%',marginTop:-7,width:14,height:14,border:'2px solid #38bdf8',borderTopColor:'transparent',borderRadius:'50%',animation:'addr-spin 0.65s linear infinite',display:'inline-block'}}/>
        )}
      </div>

      {busy && <p style={{fontSize:11,color:'#0284c7',marginTop:3}}>Searching…</p>}
      {!busy && query.trim().length > 0 && charsLeft > 0 && (
        <p style={{fontSize:11,color:'#94a3b8',marginTop:3}}>
          Type {charsLeft} more character{charsLeft !== 1 ? 's' : ''} to search…
        </p>
      )}

      {items.length > 0 && (
        <ul style={{position:'absolute',top:'calc(100% + 4px)',left:0,right:0,maxHeight:260,overflowY:'auto',zIndex:50,background:'#fff',border:'1px solid #e2e8f0',borderRadius:12,boxShadow:'0 8px 30px rgba(0,0,0,.12)',fontSize:14,margin:0,padding:0,listStyle:'none'}}>
          {items.map((item, i) => (
            <li key={item.label}
              onMouseDown={e => { e.preventDefault(); pick(item); }}
              onMouseEnter={() => setHi(i)}
              style={{display:'flex',alignItems:'center',gap:8,padding:'10px 16px',cursor:'pointer',background:i===hi?'#f0f9ff':'#fff',color:i===hi?'#0369a1':'#334155',borderTop:i>0?'1px solid #f1f5f9':'none'}}>
              <span>📍</span>
              <span style={{lineHeight:1.3,overflowWrap:'anywhere'}}>{item.label}</span>
            </li>
          ))}
          <li style={{padding:'4px 16px',fontSize:10,color:'#94a3b8',borderTop:'1px solid #f1f5f9'}}>
            <a href="https://photon.komoot.io" target="_blank" rel="noreferrer" style={{textDecoration:'underline'}}>Photon / OpenStreetMap</a>
          </li>
        </ul>
      )}
    </div>
  );
}

// Convert full US state name → 2-letter abbreviation
const STATE_MAP = {
  'Alabama':'AL','Alaska':'AK','Arizona':'AZ','Arkansas':'AR','California':'CA',
  'Colorado':'CO','Connecticut':'CT','Delaware':'DE','Florida':'FL','Georgia':'GA',
  'Hawaii':'HI','Idaho':'ID','Illinois':'IL','Indiana':'IN','Iowa':'IA','Kansas':'KS',
  'Kentucky':'KY','Louisiana':'LA','Maine':'ME','Maryland':'MD','Massachusetts':'MA',
  'Michigan':'MI','Minnesota':'MN','Mississippi':'MS','Missouri':'MO','Montana':'MT',
  'Nebraska':'NE','Nevada':'NV','New Hampshire':'NH','New Jersey':'NJ','New Mexico':'NM',
  'New York':'NY','North Carolina':'NC','North Dakota':'ND','Ohio':'OH','Oklahoma':'OK',
  'Oregon':'OR','Pennsylvania':'PA','Rhode Island':'RI','South Carolina':'SC',
  'South Dakota':'SD','Tennessee':'TN','Texas':'TX','Utah':'UT','Vermont':'VT',
  'Virginia':'VA','Washington':'WA','West Virginia':'WV','Wisconsin':'WI','Wyoming':'WY',
};
function usStateAbbr(name) {
  if (!name) return '';
  if (name.length === 2) return name.toUpperCase();
  return STATE_MAP[name] || name;
}

function FileField({ label, hint, name, accept, onChange, value, tip }) {
  const inputRef = useRef();
  return (
    <div>
      <label className={labelCls}>{label}<InfoTip text={tip} /></label>
      <button
        type="button"
        onClick={() => inputRef.current.click()}
        className="w-full rounded-xl border-2 border-dashed border-sky-200 hover:border-sky-400 bg-sky-50/50 px-4 py-4 text-sm text-sky-500 font-medium transition flex items-center gap-3"
      >
        <span className="text-xl">📎</span>
        <span className="truncate flex-1 text-left">
          {value ? value.name : <span className="text-slate-400">{hint}</span>}
        </span>
        {value && <span className="text-green-500 text-lg">✓</span>}
      </button>
      <input
        ref={inputRef}
        type="file"
        name={name}
        accept={accept}
        className="hidden"
        onChange={(e) => onChange(e.target.files[0] || null)}
      />
    </div>
  );
}

export default function TradeRegister() {
  const { lang, openModal } = useUIStore();
  const navigate = useNavigate();
  const setAuth = useAuthStore((s) => s.setAuth);
  const t = content[lang];

  const [form, setForm] = useState({
    fullName: '', email: '', confirmEmail: '', password: '', confirmPassword: '',
    phone: '', professionality: '', employmentType: '', address: '',
    city: '', state: '', zip: '',
    hourlyRate: '',
    locationConsent: false, latitude: null, longitude: null,
  });
  const [files, setFiles] = useState({
    photo: null, licenseDoc: null, insuranceDoc: null, cv: null,
  });
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm]   = useState(false);
  const [showLocationModal, setShowLocationModal] = useState(false);
  const [error, setError]         = useState('');
  const [locationError, setLocationError] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [emailTaken, setEmailTaken] = useState(false);
  const [loading, setLoading]     = useState(false);
  const [photoPreview, setPhotoPreview] = useState(null);

  // ── Payments wallet (Stripe account opened at registration — no bank, no SSN) ──
  const [walletForm, setWalletForm] = useState({
    dob:           '',     // optional, YYYY-MM-DD from <input type="date">
    agreedToTerms: false,  // Stripe Connected Account Agreement
  });

  const set = (field) => (e) => setForm((f) => ({ ...f, [field]: e.target.value }));

  const handlePhotoChange = (file) => {
    setFiles((f) => ({ ...f, photo: file }));
    if (file) setPhotoPreview(URL.createObjectURL(file));
  };

  const handleLocationToggle = () => {
    if (!form.locationConsent) {
      setShowLocationModal(true);
    } else {
      setForm((f) => ({ ...f, locationConsent: false, latitude: null, longitude: null }));
    }
  };

  const handleLocationAllow = () => {
    setShowLocationModal(false);
    setLocationError('');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocationError('');
        setForm((f) => ({
          ...f,
          locationConsent: true,
          latitude:  pos.coords.latitude,
          longitude: pos.coords.longitude,
        }));
      },
      () => {
        // Geolocation denied or unavailable — keep consent false so [0,0] is not stored
        setForm((f) => ({ ...f, locationConsent: false, latitude: null, longitude: null }));
        setLocationError('Location access was denied. You can enable it later from your profile.');
      },
      { enableHighAccuracy: false, timeout: 10000 }
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    const emailValidation = emailSchema.safeParse({ email: form.email, confirmEmail: form.confirmEmail });
    if (!emailValidation.success) {
      return setError(emailValidation.error.errors[0].message);
    }

    // The browser's "required" accepts a field of spaces only
    if (isBlank(form.fullName)) return setError(t.errors.blankName);
    if (isBlank(form.phone))    return setError(t.errors.blankPhone);

    if (!form.employmentType) {
      return setError(t.fields.workTypeRequired);
    }
    if (!/^\d{5}$/.test(form.zip)) {
      return setError(t.fields.zipRequired);
    }

    // Hourly rate drives the booking deposit and the pay — required
    const rate = Number(form.hourlyRate);
    if (!form.hourlyRate || !Number.isFinite(rate) || rate <= 0) {
      return setError(t.fields.rateRequired);
    }
    if (!rateInRange(form.hourlyRate)) {
      return setError(t.fields.rateRange);
    }

    if (!isPasswordValid(form.password)) {
      return setError(passwordPolicyError(lang));
    }
    if (form.password !== form.confirmPassword) {
      return setError(t.errors.passwordMatch);
    }

    // Stripe's agreement is needed to open the payments wallet
    if (!walletForm.agreedToTerms) {
      return setError(t.bank.agreementRequired);
    }

    // Guarded here as well as via the disabled button — the button alone would
    // still let an Enter keypress inside a field submit the form.
    if (!acceptedTerms) {
      return setError(termsError(lang));
    }

    setLoading(true);
    try {
      const fd = new FormData();
      fd.append('termsVersion', TERMS_VERSION);
      Object.entries(form).forEach(([k, v]) => {
        if (v === null || v === undefined || k === 'confirmPassword' || k === 'confirmEmail') return;
        // Text is sent without spaces around it (never the password)
        fd.append(k, typeof v === 'string' && k !== 'password' ? v.trim() : v);
      });
      Object.entries(files).forEach(([k, v]) => {
        if (v) fd.append(k, v);
      });

      // ── Payments wallet — the server opens the Stripe account (no bank, no SSN) ──
      fd.append('stripeTosAccepted', 'true');
      if (walletForm.dob) fd.append('dob', walletForm.dob);

      console.log('[Register] Sending registration request...');
      const data = await registerTrade(fd);
      setAuth(data);
      // The address lookup failed: say so now (it used to be silent — the pro
      // was simply invisible). The server tries again at every login.
      if (data?.locationMissing) {
        await Swal.fire({
          icon: 'warning',
          title: t.fields.locationMissingTitle,
          text: t.fields.locationMissing,
          confirmButtonColor: '#0ea5e9',
          customClass: { popup: 'rounded-3xl' },
        });
      }
      // The wallet is ready — the bank account is asked for only at payout time
      navigate('/dashboard/trade');
    } catch (err) {
      if (err.response?.status === 409) {
        setEmailTaken(true);
        setError('');
      } else {
        setEmailTaken(false);
        setError(err.response?.data?.message || 'Registration failed. Please try again.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-sky-50 via-yellow-50 to-amber-50 font-sans text-slate-800 overflow-x-hidden">
      <Navbar showLogin />

      {/* Location consent modal */}
      {showLocationModal && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-8 max-w-sm w-full shadow-2xl">
            <div className="text-4xl mb-4 text-center">📍</div>
            <h3 className="text-xl font-bold text-slate-800 mb-3 text-center">
              {t.locationModal.title}
            </h3>
            <p className="text-sm text-slate-500 text-center leading-relaxed mb-6">
              {t.locationModal.body}
            </p>
            <div className="flex gap-3">
              <button
                onClick={() => setShowLocationModal(false)}
                className="flex-1 py-3 rounded-2xl border-2 border-slate-200 text-slate-600 font-semibold text-sm hover:border-slate-300 transition"
              >
                {t.locationModal.decline}
              </button>
              <Tip text={t.tips.allow} className="flex-1">
                <button
                  onClick={handleLocationAllow}
                  className="flex-1 py-3 rounded-2xl bg-gradient-to-r from-sky-500 to-sky-400 text-white font-semibold text-sm shadow hover:from-sky-400 transition"
                >
                  {t.locationModal.allow}
                </button>
              </Tip>
            </div>
          </div>
        </div>
      )}

      <div className="max-w-2xl mx-auto px-6 py-12">
        {/* Back to the area preview page this form was opened from */}
        <Tip text={t.tips.back}>
          <button
            type="button"
            onClick={() => navigate('/register/trade-area')}
            className="text-[21px] font-semibold text-sky-600 hover:text-sky-500 transition mb-6"
          >
            {lang === 'es' ? '← Volver' : '← Back'}
          </button>
        </Tip>

        {/* Header */}
        <div className="text-center mb-10">
          <div className="inline-flex items-center gap-2 bg-sky-100 text-sky-700 text-xs font-semibold px-4 py-1.5 rounded-full mb-4 border border-sky-200">
            🔧 Professional Trade Area
          </div>
          <h1 className="text-4xl font-extrabold tracking-tight mb-3">
            <span className="bg-gradient-to-br from-sky-500 via-sky-400 to-amber-400 bg-clip-text text-transparent">
              {t.title}
            </span>
          </h1>
          <p className="text-slate-500 text-sm leading-relaxed">{t.subtitle}</p>
        </div>

        <form onSubmit={handleSubmit} className="bg-white/80 backdrop-blur-sm rounded-3xl shadow-lg border border-sky-100 p-8 space-y-5">

          <p className="text-xs text-slate-400 text-right"><span className="text-red-500" aria-hidden="true">*</span> {t.requiredNote}</p>

          {/* ── Personal ── */}
          <SectionHeader intro={t.intros.personal}>{t.sections.personal}</SectionHeader>

          {/* Profile photo */}
          <div>
            <label className={labelCls}>{t.fields.photo}<InfoTip text={t.tips.photo} /></label>
            <div className="flex items-center gap-4">
              <div className="w-16 h-16 rounded-2xl bg-sky-100 border-2 border-sky-200 overflow-hidden flex items-center justify-center flex-shrink-0">
                {photoPreview
                  ? <img src={photoPreview} alt="preview" className="w-full h-full object-cover" />
                  : <span className="text-2xl">👤</span>}
              </div>
              <button
                type="button"
                onClick={() => document.getElementById('photoInput').click()}
                className="flex-1 min-w-0 rounded-xl border-2 border-dashed border-sky-200 hover:border-sky-400 bg-sky-50/50 px-4 py-3 text-sm text-sky-500 font-medium transition flex items-center gap-2"
              >
                <span>📷</span>
                <span className="truncate">
                  {files.photo ? files.photo.name : <span className="text-slate-400">Upload photo (JPG, PNG)</span>}
                </span>
                {files.photo && <span className="text-green-500">✓</span>}
              </button>
              <input
                id="photoInput"
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => handlePhotoChange(e.target.files[0] || null)}
              />
            </div>
          </div>

          <div>
            <label className={labelCls}>{t.fields.fullName}<RequiredMark /></label>
            <input className={inputCls} required value={form.fullName} onChange={set('fullName')} placeholder={t.placeholders.fullName} />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={labelCls}>{t.fields.email}<RequiredMark /></label>
              <input className={inputCls} type="email" required value={form.email} onChange={set('email')} placeholder={t.placeholders.email} autoComplete="email" />
            </div>
            <div>
              <label className={labelCls}>{t.fields.phone}<RequiredMark /></label>
              <input className={inputCls} type="tel" required value={form.phone} onChange={set('phone')} placeholder={t.placeholders.phone} />
            </div>
          </div>

          {/* Confirm email — full width with live match indicator */}
          <div>
            <label className={labelCls}>{t.fields.confirmEmail}<RequiredMark /></label>
            <div className="relative">
              <input
                className={inputCls + ' pr-10'}
                type="email"
                required
                autoComplete="off"
                value={form.confirmEmail}
                onChange={set('confirmEmail')}
                placeholder={t.placeholders.email}
              />
              {form.confirmEmail.length > 0 && (
                <span className={`absolute right-3 top-1/2 -translate-y-1/2 text-base font-bold ${
                  form.email === form.confirmEmail ? 'text-green-500' : 'text-red-400'
                }`}>
                  {form.email === form.confirmEmail ? '✓' : '✗'}
                </span>
              )}
            </div>
            {form.confirmEmail.length > 0 && form.email !== form.confirmEmail && (
              <p className="mt-1 text-xs text-red-500 font-medium">{t.errors.emailMatch}</p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={labelCls}>{t.fields.password}<RequiredMark /><PasswordInfoTip lang={lang} /></label>
              <div className="relative">
                <input
                  className={inputCls + ' pr-10'}
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={form.password}
                  onChange={set('password')}
                  placeholder="••••••••"
                />
                <button type="button" onClick={() => setShowPassword((v) => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-sm">
                  {showPassword ? '🙈' : '👁'}
                </button>
              </div>
            </div>
            <div>
              <label className={labelCls}>{t.fields.confirmPassword}<RequiredMark /></label>
              <div className="relative">
                <input
                  className={inputCls + ' pr-10'}
                  type={showConfirm ? 'text' : 'password'}
                  required
                  value={form.confirmPassword}
                  onChange={set('confirmPassword')}
                  placeholder="••••••••"
                />
                <button type="button" onClick={() => setShowConfirm((v) => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-sm">
                  {showConfirm ? '🙈' : '👁'}
                </button>
              </div>
            </div>
          </div>
          <PasswordChecklist password={form.password} lang={lang} />

          {/* ── Professional ── */}
          <SectionHeader intro={t.intros.professional}>{t.sections.professional}</SectionHeader>

          <div>
            <label className={labelCls}>{t.fields.professionality}<RequiredMark /><InfoTip text={t.tips.professionality} /></label>
            <select className={inputCls} required value={form.professionality} onChange={set('professionality')}>
              <option value="">{t.fields.professionality}</option>
              {TRADE_PROFESSIONALITIES.map((p) => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
          </div>

          <div>
            <label className={labelCls}>
              {t.fields.employmentType}<RequiredMark /><InfoTip text={t.tips.employmentType} />
            </label>
            <select className={inputCls} required value={form.employmentType} onChange={set('employmentType')}>
              <option value="">{t.fields.employmentPlaceholder}</option>
              {Object.entries(t.fields.employmentOptions).map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </div>

          <div>
            <label className={labelCls}>{t.fields.address} <span className="text-slate-400 font-normal normal-case">{t.fields.optional}</span><InfoTip text={t.tips.address} /></label>
            <AddressField
              inputCls={inputCls}
              placeholder={t.placeholders.address}
              onSelect={({ address, city, state, zip }) =>
                setForm(f => ({
                  ...f,
                  ...(address !== undefined && { address }),
                  ...(city    !== undefined && city    && { city }),
                  ...(state   !== undefined && state   && { state }),
                  ...(zip     !== undefined && zip     && { zip }),
                  // The suggestion's map point is NOT the user's GPS and picking an
                  // address is not consent: it used to switch Location Sharing on
                  // by itself. The server places the pro from the address they submit.
                }))
              }
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div className="col-span-2 sm:col-span-1">
              <label className={labelCls}>{t.fields.city} <span className="text-slate-400 font-normal normal-case">{t.fields.optional}</span></label>
              <input className={inputCls} value={form.city} onChange={set('city')} placeholder={t.placeholders.city} />
            </div>
            <div>
              <label className={labelCls}>{t.fields.state} <span className="text-slate-400 font-normal normal-case">{t.fields.optional}</span></label>
              <input className={inputCls} value={form.state} onChange={set('state')} placeholder={t.placeholders.state} maxLength={2} style={{textTransform:'uppercase'}} />
            </div>
            <div>
              <label className={labelCls}>{t.fields.zip}<RequiredMark /></label>
              <input className={inputCls} required value={form.zip} onChange={(e) => setForm(f => ({...f, zip: e.target.value.replace(/\D/g,'')}))} placeholder={t.placeholders.zip} maxLength={5} inputMode="numeric" />
            </div>
          </div>

          <div>
            <label className={labelCls}>{t.fields.hourlyRate}<RequiredMark /><InfoTip text={t.tips.hourlyRate} /></label>
            <div className="relative">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 font-semibold text-sm">$</span>
              <input
                className={inputCls + ' pl-8'}
                type="number"
                min="1"
                max="1000"
                step="1"
                required
                value={form.hourlyRate}
                onChange={set('hourlyRate')}
                placeholder="0"
              />
            </div>
          </div>

          {/* ── Documents ── */}
          <SectionHeader intro={t.intros.documents}>{t.sections.documents}</SectionHeader>

          <FileField
            label={t.fields.licenseDoc}
            hint={t.fileHint}
            tip={t.tips.licenseDoc}
            name="licenseDoc"
            accept=".pdf,.doc,.docx,.jpg,.jpeg,.png"
            value={files.licenseDoc}
            onChange={(f) => setFiles((prev) => ({ ...prev, licenseDoc: f }))}
          />
          <FileField
            label={t.fields.insuranceDoc}
            hint={t.fileHint}
            tip={t.tips.insuranceDoc}
            name="insuranceDoc"
            accept=".pdf,.doc,.docx,.jpg,.jpeg,.png"
            value={files.insuranceDoc}
            onChange={(f) => setFiles((prev) => ({ ...prev, insuranceDoc: f }))}
          />
          <FileField
            label={t.fields.cv}
            hint={t.fileHint}
            tip={t.tips.cv}
            name="cv"
            accept=".pdf,.doc,.docx,.jpg,.jpeg,.png"
            value={files.cv}
            onChange={(f) => setFiles((prev) => ({ ...prev, cv: f }))}
          />

          {/* ── Payments wallet ── */}
          <SectionHeader>{t.sections.bank}</SectionHeader>

          <div className="space-y-4 rounded-2xl border border-sky-100 bg-sky-50/30 p-4">
            <p className="text-xs text-sky-800 leading-relaxed">💼 {t.bank.intro}</p>

            <div>
              <label className={labelCls}>{t.bank.dob}</label>
              <input
                className={inputCls}
                type="date"
                value={walletForm.dob}
                onChange={(e) => setWalletForm((w) => ({ ...w, dob: e.target.value }))}
                max={new Date(new Date().setFullYear(new Date().getFullYear() - 18)).toISOString().slice(0, 10)}
              />
            </div>

            {/* Stripe ToS agreement — required by Stripe to open the wallet account */}
            <label className="flex items-start gap-3 cursor-pointer group">
              <input
                type="checkbox"
                checked={walletForm.agreedToTerms}
                onChange={(e) => setWalletForm((w) => ({ ...w, agreedToTerms: e.target.checked }))}
                className="mt-0.5 w-4 h-4 rounded border-slate-300 text-sky-500 accent-sky-500 flex-shrink-0"
              />
              <span className="text-[11px] text-slate-500 leading-relaxed">
                {t.bank.tos.split(t.bank.tosLink)[0]}
                <a
                  href="https://stripe.com/legal/connect-account"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-sky-500 underline hover:text-sky-700"
                >
                  {t.bank.tosLink}
                </a>
                {t.bank.tos.split(t.bank.tosLink)[1]}
                <RequiredMark />
                <InfoTip text={t.tips.stripe} />
              </span>
            </label>
          </div>

          {/* ── Location ── */}
          <SectionHeader intro={t.intros.location}>{t.sections.location}</SectionHeader>

          <Tip text={t.tips.location} block>
          <button
            type="button"
            onClick={handleLocationToggle}
            className={`w-full flex items-center gap-4 rounded-2xl border-2 px-5 py-4 transition-all duration-200 ${
              form.locationConsent
                ? 'border-sky-400 bg-sky-50'
                : 'border-slate-200 bg-white/60 hover:border-sky-300'
            }`}
          >
            <div className={`w-10 h-10 rounded-xl flex items-center justify-center text-xl flex-shrink-0 ${
              form.locationConsent ? 'bg-sky-500' : 'bg-slate-100'
            }`}>
              📍
            </div>
            <div className="text-left flex-1">
              <p className={`font-semibold text-sm ${form.locationConsent ? 'text-sky-700' : 'text-slate-700'}`}>
                {t.fields.locationConsent}
                {form.locationConsent && form.latitude && (
                  <span className="ml-2 text-xs font-normal text-sky-500">✓ Location acquired</span>
                )}
              </p>
              <p className="text-xs text-slate-400 mt-0.5">{t.fields.locationDesc}</p>
            </div>
            <div className={`w-12 h-6 rounded-full transition-colors relative flex-shrink-0 ${
              form.locationConsent ? 'bg-sky-500' : 'bg-slate-200'
            }`}>
              <div className={`w-5 h-5 bg-white rounded-full shadow absolute top-0.5 transition-transform ${
                form.locationConsent ? 'translate-x-6' : 'translate-x-0.5'
              }`} />
            </div>
          </button>
          </Tip>

          {/* Location error */}
          {locationError && (
            <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-sm text-amber-700 flex items-start gap-2">
              <span className="text-base leading-none mt-0.5">⚠️</span>
              <p>{locationError}</p>
            </div>
          )}

          {/* Error */}
          {emailTaken && (
            <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-sm text-amber-700 flex items-start gap-3">
              <span className="text-lg leading-none mt-0.5">📧</span>
              <div>
                <p className="font-semibold">This email is already registered.</p>
                <p className="mt-0.5 text-amber-600">
                  Already have an account?{' '}
                  <Tip text={t.tips.signIn}>
                    <button
                      type="button"
                      onClick={() => openModal('loginTrade')}
                      className="font-bold underline hover:text-amber-800 transition-colors"
                    >
                      Sign in here
                    </button>
                  </Tip>
                </p>
              </div>
            </div>
          )}
          {error && (
            <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-600">
              {error}
            </div>
          )}

          {/* Terms of Use acceptance */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/60 px-4 py-3 flex items-start">
            <TermsCheckbox checked={acceptedTerms} onChange={setAcceptedTerms} accent="sky" />
            <RequiredMark />
            <InfoTip text={t.tips.terms} />
          </div>

          {/* Submit */}
          <Tip text={t.tips.submit} block>
            <button
              type="submit"
              disabled={loading || !acceptedTerms}
              className="w-full bg-gradient-to-r from-sky-500 to-amber-400 hover:from-sky-400 hover:to-amber-300 disabled:opacity-60 disabled:cursor-not-allowed text-white font-semibold text-base py-4 rounded-2xl shadow-lg shadow-sky-200 transition-all duration-200 active:scale-[0.99] mt-2"
            >
              {loading ? t.submitting : t.submit}
            </button>
          </Tip>

          <p className="text-center text-sm text-slate-400 pt-1">
            {t.loginPrompt}{' '}
            <Tip text={t.tips.signIn}>
              <button type="button" onClick={() => openModal('loginTrade')} className="text-sky-500 font-semibold hover:underline">
                {t.login}
              </button>
            </Tip>
          </p>
        </form>
      </div>

      <footer className="text-center py-8 text-slate-400 text-sm border-t border-yellow-100">
        © 2026 TradeLink. All rights reserved.
      </footer>
    </div>
  );
}
