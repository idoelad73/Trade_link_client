import { PASSWORD_RULES } from '../../utils/passwordPolicy.js';

// Live password requirements list — each rule turns green once met.
export default function PasswordChecklist({ password = '', lang = 'en' }) {
  return (
    <ul className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1" aria-label="Password requirements">
      {PASSWORD_RULES.map((r) => {
        const ok = r.test(password);
        // e.g. the 72-character maximum: only worth showing once it is exceeded
        if (r.onlyWhenBroken && ok) return null;
        return (
          <li key={r.key}
            className={`flex items-center gap-1.5 text-xs transition-colors ${ok ? 'text-emerald-600 font-semibold' : 'text-slate-400'}`}>
            <span aria-hidden="true" className={`inline-flex w-4 h-4 items-center justify-center rounded-full text-[10px] ${ok ? 'bg-emerald-100' : 'bg-slate-100'}`}>
              {ok ? '✓' : '•'}
            </span>
            <span>{r[lang] ?? r.en}</span>
            <span className="sr-only">{ok ? '(met)' : '(not met)'}</span>
          </li>
        );
      })}
    </ul>
  );
}
