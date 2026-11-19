import { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { z } from 'zod';
import Navbar from '../../components/Navbar';
import useUIStore from '../../stores/uiStore';
import useAuthStore from '../../stores/authStore';
import { registerTrade } from '../../api/auth.js';
import { TRADE_PROFESSIONALITIES } from '../../constants/trades.js';
import TermsCheckbox, { termsError, TERMS_VERSION } from '../../components/shared/TermsCheckbox.jsx';
import api from '../../api/axios.js';
import PasswordChecklist from '../../components/shared/PasswordChecklist.jsx';
import PasswordInfoTip from '../../components/shared/PasswordInfoTip.jsx';
import { isPasswordValid, passwordPolicyError } from '../../utils/passwordPolicy.js';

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
      bank: 'Bank Account (Payouts)',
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
      employmentPlaceholder: 'Select work type',
      employmentOptions: { self_employed: 'Self-employed', subcontractor: 'Subcontractor' },
      address: 'Street Address',
      city: 'City',
      state: 'State',
      zip: 'ZIP Code',
      hourlyRate: 'Hourly Rate (optional)',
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
      email: 'you@gmail.com',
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
      holderName:   'Account Holder Name',
      holderType:   'Account Holder Type',
      holderTypes:  { individual: 'Individual', company: 'Company' },
      dob:          'Date of Birth',
      routing:      'Routing Number',
      account:      'Account Number',
      confirmAcct:  'Confirm Account Number',
      skip:         'Skip for now (connect bank later)',
      tokenizing:   'Setting up payout account…',
      secureNote:   '🔒 Bank numbers are tokenized by Stripe — your raw numbers never reach our server.',
      tos:          'By connecting my bank account, I agree to the Stripe Connected Account Agreement and authorize TradeLink to create a payout account on my behalf.',
      tosLink:      'Stripe Connected Account Agreement',
      mismatch:     'Account numbers do not match',
      stripeError:  'Bank account setup failed',
      dobRequired:  'Date of birth is required.',
      agreementRequired: 'Please agree to the Stripe Connected Account Agreement to continue.',
    },
    errors: {
      passwordMatch: 'Passwords do not match',
      emailMatch: 'Email addresses do not match',
      required: 'All fields are required',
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
      bank: 'Cuenta Bancaria (Pagos)',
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
      employmentPlaceholder: 'Selecciona el tipo de trabajo',
      employmentOptions: { self_employed: 'Trabajador independiente', subcontractor: 'Subcontratista' },
      address: 'Calle / Dirección',
      city: 'Ciudad',
      state: 'Estado',
      zip: 'Código Postal',
      hourlyRate: 'Tarifa por Hora (opcional)',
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
      email: 'tu@gmail.com',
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
      holderName:   'Nombre del Titular',
      holderType:   'Tipo de Titular',
      holderTypes:  { individual: 'Personal', company: 'Empresa' },
      dob:          'Fecha de Nacimiento',
      routing:      'Número de Ruta',
      account:      'Número de Cuenta',
      confirmAcct:  'Confirmar Número de Cuenta',
      skip:         'Omitir por ahora (conectar banco después)',
      tokenizing:   'Configurando cuenta de pagos…',
      secureNote:   '🔒 Los datos bancarios son tokenizados por Stripe y nunca llegan a nuestro servidor.',
      tos:          'Al conectar mi cuenta bancaria, acepto el Acuerdo de Cuenta Conectada de Stripe y autorizo a TradeLink a crear una cuenta de pagos en mi nombre.',
      tosLink:      'Acuerdo de Cuenta Conectada de Stripe',
      mismatch:     'Los números de cuenta no coinciden',
      stripeError:  'La configuración de cuenta bancaria falló',
      dobRequired:  'La fecha de nacimiento es requerida.',
      agreementRequired: 'Debes aceptar el Acuerdo de Cuenta Conectada de Stripe para continuar.',
    },
    errors: {
      passwordMatch: 'Las contraseñas no coinciden',
      emailMatch: 'Los correos electrónicos no coinciden',
      required: 'Todos los campos son obligatorios',
    },
  },
};

// ── Shared input style ────────────────────────────────────────────────────────
const inputCls =
  'w-full rounded-xl border border-slate-200 bg-white/80 px-4 py-3 text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-300 transition';

const labelCls = 'block text-xs font-semibold text-slate-500 mb-1 uppercase tracking-wide';

function SectionHeader({ children }) {
  return (
    <div className="flex items-center gap-3 mb-5 mt-8 first:mt-0">
      <div className="h-px flex-1 bg-gradient-to-r from-sky-200 to-transparent" />
      <span className="text-sm font-bold text-sky-600 uppercase tracking-widest whitespace-nowrap">{children}</span>
      <div className="h-px flex-1 bg-gradient-to-l from-amber-200 to-transparent" />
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

function FileField({ label, hint, name, accept, onChange, value }) {
  const inputRef = useRef();
  return (
    <div>
      <label className={labelCls}>{label}</label>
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

  // ── Bank account fields ───────────────────────────────────────────────────
  const [skipBank,  setSkipBank]  = useState(false);
  const [bankForm,  setBankForm]  = useState({
    holderName:    '',
    holderType:    'individual', // most tradespeople are sole proprietors
    dob:           '',           // YYYY-MM-DD from <input type="date">
    routingNumber: '',
    accountNumber: '',
    confirmAcct:   '',
    agreedToTerms: false,
  });
  const setBank = (field) => (e) => {
    // For numeric fields, strip any non-digit characters automatically
    const numericFields = ['routingNumber', 'accountNumber', 'confirmAcct'];
    const val = numericFields.includes(field) ? e.target.value.replace(/\D/g, '') : e.target.value;
    setBankForm((b) => ({ ...b, [field]: val }));
  };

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

    if (!isPasswordValid(form.password)) {
      return setError(passwordPolicyError(lang));
    }
    if (form.password !== form.confirmPassword) {
      return setError(t.errors.passwordMatch);
    }

    // Bank validation (only when not skipped)
    if (!skipBank) {
      if (!bankForm.agreedToTerms) {
        return setError(t.bank.agreementRequired);
      }
      if (!bankForm.dob) {
        return setError(t.bank.dobRequired);
      }
      if (bankForm.routingNumber.length !== 9) {
        return setError('Routing number must be exactly 9 digits.');
      }
      if (bankForm.accountNumber.length < 4) {
        return setError('Please enter a valid account number.');
      }
      if (bankForm.accountNumber !== bankForm.confirmAcct) {
        return setError(t.bank.mismatch);
      }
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
        if (v !== null && v !== undefined && k !== 'confirmPassword' && k !== 'confirmEmail') fd.append(k, v);
      });
      Object.entries(files).forEach(([k, v]) => {
        if (v) fd.append(k, v);
      });

      // ── KYC fields — sent to server (HTTPS), never stored in DB ──────────
      if (!skipBank) {
        fd.append('holderType', bankForm.holderType);
        fd.append('dob',        bankForm.dob);
      }

      // ── Tokenize bank account via Stripe.js (CDN) ───────────────────────
      // Raw routing/account numbers stay in the browser — only the btok_... token is sent
      console.log('[Register] skipBank:', skipBank);
      console.log('[Register] bankForm.routingNumber:', bankForm.routingNumber ? '✅ present' : '❌ empty');
      console.log('[Register] bankForm.accountNumber:', bankForm.accountNumber ? '✅ present' : '❌ empty');

      if (!skipBank && bankForm.routingNumber && bankForm.accountNumber) {
        console.log('[Stripe.js] Tokenizing bank account...');
        const stripe = window.Stripe(import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY);
        const { token, error: stripeErr } = await stripe.createToken('bank_account', {
          country:              'US',
          currency:             'usd',
          routing_number:       bankForm.routingNumber,
          account_number:       bankForm.accountNumber,
          account_holder_name:  bankForm.holderName || form.fullName,
          account_holder_type:  bankForm.holderType,
        });

        if (stripeErr) {
          console.error('[Stripe.js] ❌ createToken error:', stripeErr.message);
          setError(stripeErr.message ?? t.bank.stripeError);
          setLoading(false);
          return;
        }

        console.log('[Stripe.js] ✅ Bank token created:', token.id);
        fd.append('bankToken', token.id);
      } else {
        console.log('[Register] Bank tokenization skipped');
      }

      console.log('[Register] Sending registration request...');
      const data = await registerTrade(fd);
      console.log('[Register] ✅ Registered — stripeAccountId set:', !!data.user?.stripeAccountId);
      setAuth(data);
      // Custom accounts are verified in the background by Stripe — no redirect needed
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
              <button
                onClick={handleLocationAllow}
                className="flex-1 py-3 rounded-2xl bg-gradient-to-r from-sky-500 to-sky-400 text-white font-semibold text-sm shadow hover:from-sky-400 transition"
              >
                {t.locationModal.allow}
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="max-w-2xl mx-auto px-6 py-12">
        {/* Back to the area preview page this form was opened from */}
        <button
          type="button"
          onClick={() => navigate('/register/trade-area')}
          className="text-[21px] font-semibold text-sky-600 hover:text-sky-500 transition mb-6"
        >
          {lang === 'es' ? '← Volver' : '← Back'}
        </button>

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

          {/* ── Personal ── */}
          <SectionHeader>{t.sections.personal}</SectionHeader>

          {/* Profile photo */}
          <div>
            <label className={labelCls}>{t.fields.photo}</label>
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
            <label className={labelCls}>{t.fields.fullName}</label>
            <input className={inputCls} required value={form.fullName} onChange={set('fullName')} placeholder={t.placeholders.fullName} />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={labelCls}>{t.fields.email}</label>
              <input className={inputCls} type="email" required value={form.email} onChange={set('email')} placeholder={t.placeholders.email} autoComplete="email" />
            </div>
            <div>
              <label className={labelCls}>{t.fields.phone}</label>
              <input className={inputCls} type="tel" required value={form.phone} onChange={set('phone')} placeholder={t.placeholders.phone} />
            </div>
          </div>

          {/* Confirm email — full width with live match indicator */}
          <div>
            <label className={labelCls}>{t.fields.confirmEmail}</label>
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
              <label className={labelCls}>{t.fields.password}<PasswordInfoTip lang={lang} /></label>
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
              <label className={labelCls}>{t.fields.confirmPassword}</label>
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
          <SectionHeader>{t.sections.professional}</SectionHeader>

          <div>
            <label className={labelCls}>{t.fields.professionality}</label>
            <select className={inputCls} required value={form.professionality} onChange={set('professionality')}>
              <option value="">{t.fields.professionality}</option>
              {TRADE_PROFESSIONALITIES.map((p) => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
          </div>

          <div>
            <label className={labelCls}>
              {t.fields.employmentType}
              <span className="ml-2 text-slate-400 font-normal normal-case">{t.fields.optional}</span>
            </label>
            <select className={inputCls} value={form.employmentType} onChange={set('employmentType')}>
              <option value="">{t.fields.employmentPlaceholder}</option>
              {Object.entries(t.fields.employmentOptions).map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </div>

          <div>
            <label className={labelCls}>{t.fields.address}</label>
            <AddressField
              required
              inputCls={inputCls}
              placeholder={t.placeholders.address}
              onSelect={({ address, city, state, zip, lat, lng }) =>
                setForm(f => ({
                  ...f,
                  ...(address !== undefined && { address }),
                  ...(city    !== undefined && city    && { city }),
                  ...(state   !== undefined && state   && { state }),
                  ...(zip     !== undefined && zip     && { zip }),
                  // Use Photon's coordinates so stored location matches the typed address
                  ...(lat != null && lng != null && { latitude: lat, longitude: lng, locationConsent: true }),
                }))
              }
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div className="col-span-2 sm:col-span-1">
              <label className={labelCls}>{t.fields.city}</label>
              <input className={inputCls} required value={form.city} onChange={set('city')} placeholder={t.placeholders.city} />
            </div>
            <div>
              <label className={labelCls}>{t.fields.state}</label>
              <input className={inputCls} required value={form.state} onChange={set('state')} placeholder={t.placeholders.state} maxLength={2} style={{textTransform:'uppercase'}} />
            </div>
            <div>
              <label className={labelCls}>{t.fields.zip}</label>
              <input className={inputCls} required value={form.zip} onChange={(e) => setForm(f => ({...f, zip: e.target.value.replace(/\D/g,'')}))} placeholder={t.placeholders.zip} maxLength={5} inputMode="numeric" />
            </div>
          </div>

          <div>
            <label className={labelCls}>{t.fields.hourlyRate}</label>
            <div className="relative">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 font-semibold text-sm">$</span>
              <input
                className={inputCls + ' pl-8'}
                type="number"
                min="0"
                step="0.01"
                value={form.hourlyRate}
                onChange={set('hourlyRate')}
                placeholder="0.00"
              />
            </div>
          </div>

          {/* ── Documents ── */}
          <SectionHeader>{t.sections.documents}</SectionHeader>

          <FileField
            label={t.fields.licenseDoc}
            hint={t.fileHint}
            name="licenseDoc"
            accept=".pdf,.doc,.docx,.jpg,.jpeg,.png"
            value={files.licenseDoc}
            onChange={(f) => setFiles((prev) => ({ ...prev, licenseDoc: f }))}
          />
          <FileField
            label={t.fields.insuranceDoc}
            hint={t.fileHint}
            name="insuranceDoc"
            accept=".pdf,.doc,.docx,.jpg,.jpeg,.png"
            value={files.insuranceDoc}
            onChange={(f) => setFiles((prev) => ({ ...prev, insuranceDoc: f }))}
          />
          <FileField
            label={t.fields.cv}
            hint={t.fileHint}
            name="cv"
            accept=".pdf,.doc,.docx,.jpg,.jpeg,.png"
            value={files.cv}
            onChange={(f) => setFiles((prev) => ({ ...prev, cv: f }))}
          />

          {/* ── Bank Account ── */}
          <SectionHeader>{t.sections.bank}</SectionHeader>

          {/* Skip toggle */}
          <button
            type="button"
            onClick={() => setSkipBank((v) => !v)}
            className={`w-full flex items-center gap-3 rounded-2xl border-2 px-4 py-3 text-sm transition ${
              skipBank
                ? 'border-slate-200 bg-slate-50 text-slate-500'
                : 'border-sky-200 bg-sky-50/50 text-sky-600'
            }`}
          >
            <div className={`w-5 h-5 rounded border-2 flex items-center justify-center flex-shrink-0 ${
              skipBank ? 'border-slate-300 bg-white' : 'border-sky-400 bg-sky-400'
            }`}>
              {!skipBank && <span className="text-white text-xs font-bold">✓</span>}
            </div>
            <span className="font-medium">
              {skipBank ? t.bank.skip : '🏦 Connect bank account for automatic payouts'}
            </span>
          </button>

          {!skipBank && (
            <div className="space-y-4 rounded-2xl border border-sky-100 bg-sky-50/30 p-4">

              {/* Holder name + type */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className={labelCls}>{t.bank.holderName}</label>
                  <input
                    className={inputCls}
                    value={bankForm.holderName}
                    onChange={setBank('holderName')}
                    placeholder={form.fullName || 'John Smith'}
                  />
                </div>
                <div>
                  <label className={labelCls}>{t.bank.holderType}</label>
                  <select
                    className={inputCls}
                    value={bankForm.holderType}
                    onChange={setBank('holderType')}
                  >
                    <option value="individual">{t.bank.holderTypes.individual}</option>
                    <option value="company">{t.bank.holderTypes.company} ⚠️</option>
                  </select>
                  {bankForm.holderType === 'company' && (
                    <p className="mt-1 text-[11px] text-amber-600 font-medium">
                      ⚠️ Company accounts require additional verification (tax ID, owners, representative). Most tradespeople should choose Individual.
                    </p>
                  )}
                </div>
              </div>

              {/* Date of birth */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className={labelCls}>{t.bank.dob}</label>
                  <input
                    className={inputCls}
                    type="date"
                    value={bankForm.dob}
                    onChange={setBank('dob')}
                    max={new Date(new Date().setFullYear(new Date().getFullYear() - 18)).toISOString().slice(0, 10)}
                  />
                </div>
              </div>

              {/* Routing number */}
              <div>
                <label className={labelCls}>
                  {t.bank.routing}
                  <span className="ml-2 text-slate-400 font-normal text-xs">
                    ({bankForm.routingNumber.length}/9 digits)
                  </span>
                </label>
                <input
                  className={inputCls}
                  value={bankForm.routingNumber}
                  onChange={setBank('routingNumber')}
                  placeholder="110000000"
                  maxLength={9}
                  inputMode="numeric"
                  pattern="\d{9}"
                />
              </div>

              {/* Account number + confirm */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className={labelCls}>{t.bank.account}</label>
                  <input
                    className={inputCls}
                    type="password"
                    value={bankForm.accountNumber}
                    onChange={setBank('accountNumber')}
                    placeholder="••••••••••••"
                    inputMode="numeric"
                  />
                </div>
                <div>
                  <label className={labelCls}>{t.bank.confirmAcct}</label>
                  <input
                    className={inputCls}
                    type="password"
                    value={bankForm.confirmAcct}
                    onChange={setBank('confirmAcct')}
                    placeholder="••••••••••••"
                    inputMode="numeric"
                  />
                </div>
              </div>

              {/* Stripe ToS agreement — required by Stripe for Custom accounts */}
              <label className="flex items-start gap-3 cursor-pointer group">
                <input
                  type="checkbox"
                  checked={bankForm.agreedToTerms}
                  onChange={(e) => setBankForm((b) => ({ ...b, agreedToTerms: e.target.checked }))}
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
                </span>
              </label>

              <p className="text-[11px] text-slate-400">{t.bank.secureNote}</p>
            </div>
          )}

          {/* ── Location ── */}
          <SectionHeader>{t.sections.location}</SectionHeader>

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
                  <button
                    type="button"
                    onClick={() => openModal('loginTrade')}
                    className="font-bold underline hover:text-amber-800 transition-colors"
                  >
                    Sign in here
                  </button>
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
          <div className="rounded-xl border border-slate-200 bg-slate-50/60 px-4 py-3">
            <TermsCheckbox checked={acceptedTerms} onChange={setAcceptedTerms} accent="sky" />
          </div>

          {/* Submit */}
          <button
            type="submit"
            disabled={loading || !acceptedTerms}
            className="w-full bg-gradient-to-r from-sky-500 to-amber-400 hover:from-sky-400 hover:to-amber-300 disabled:opacity-60 disabled:cursor-not-allowed text-white font-semibold text-base py-4 rounded-2xl shadow-lg shadow-sky-200 transition-all duration-200 active:scale-[0.99] mt-2"
          >
            {loading ? t.submitting : t.submit}
          </button>

          <p className="text-center text-sm text-slate-400 pt-1">
            {t.loginPrompt}{' '}
            <button type="button" onClick={() => openModal('loginTrade')} className="text-sky-500 font-semibold hover:underline">
              {t.login}
            </button>
          </p>
        </form>
      </div>

      <footer className="text-center py-8 text-slate-400 text-sm border-t border-yellow-100">
        © 2026 TradeLink. All rights reserved.
      </footer>
    </div>
  );
}
