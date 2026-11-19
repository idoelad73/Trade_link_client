import { PASSWORD_RULES } from '../../utils/passwordPolicy.js';

// Small ⓘ next to a password label. Hover or keyboard-focus shows the rules.
export default function PasswordInfoTip({ lang = 'en' }) {
  const title = lang === 'es' ? 'La contraseña debe tener:' : 'Your password must have:';
  return (
    <span className="relative inline-flex group align-middle ml-1.5 normal-case tracking-normal">
      <button
        type="button"
        aria-label={lang === 'es' ? 'Requisitos de la contraseña' : 'Password requirements'}
        aria-describedby="password-rules-tip"
        className="w-4 h-4 rounded-full bg-sky-100 text-sky-600 text-[10px] font-bold leading-none flex items-center justify-center hover:bg-sky-200 focus:outline-none focus:ring-2 focus:ring-sky-300"
      >
        i
      </button>
      <span
        id="password-rules-tip"
        role="tooltip"
        className="pointer-events-none invisible opacity-0 group-hover:visible group-hover:opacity-100 group-focus-within:visible group-focus-within:opacity-100 transition-opacity absolute left-0 top-6 z-50 w-60 rounded-xl bg-slate-800 text-white text-xs font-normal px-3 py-2.5 shadow-xl"
      >
        <span className="block font-semibold mb-1">{title}</span>
        {PASSWORD_RULES.filter((r) => !r.onlyWhenBroken).map((r) => (
          <span key={r.key} className="block">• {r[lang] ?? r.en}</span>
        ))}
      </span>
    </span>
  );
}
