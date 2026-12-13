import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import useAuthStore from '../../stores/authStore.js';
import useUIStore from '../../stores/uiStore.js';
import useSearchWatchStore from '../../stores/searchWatchStore.js';
import { currentUserId, newMatchesText, runSavedSearch } from '../../utils/savedSearch.js';
import { toast } from '../../utils/toast.js';

const content = {
  en: { see: 'See them', seeing: 'Searching…', dismiss: 'Dismiss', failed: 'Search failed. Please try again.' },
  es: { see: 'Verlos',   seeing: 'Buscando…',  dismiss: 'Cerrar',  failed: 'Error en la búsqueda. Inténtalo de nuevo.' },
};

/**
 * "2 new Painter professionals now match your last search" — shown on the
 * dashboard after the hourly check (SearchWatcher) found someone new, until
 * the user opens the results or dismisses it.
 */
export default function NewMatchesBanner({ className = '' }) {
  const navigate = useNavigate();
  const lang   = useUIStore((s) => s.lang);
  const t      = content[lang] ?? content.en;
  const userId = useAuthStore((s) => currentUserId(s));
  const entry  = useSearchWatchStore((s) => (userId ? s.byUser[userId] : null) ?? null);
  const [busy, setBusy] = useState(false);

  if (!entry?.newIds?.length) return null;

  const see = async () => {
    if (busy) return;
    setBusy(true);
    try {
      // Running the search again saves it as the new last search → the banner goes
      const { path, state } = await runSavedSearch(entry.search);
      navigate(path, { state });
    } catch {
      toast.error(t.failed);
      setBusy(false);
    }
  };

  return (
    <div role="status" className={`rounded-2xl border border-sky-200 bg-sky-50 px-4 py-3 flex flex-wrap items-center gap-3 ${className}`}>
      <p className="flex-1 min-w-[12rem] text-sm font-semibold text-sky-800">🔔 {newMatchesText(entry, lang)}</p>
      <button type="button" onClick={see} disabled={busy}
        className="text-xs font-bold px-3 py-1.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-white shadow-sm transition disabled:opacity-60">
        {busy ? t.seeing : t.see}
      </button>
      <button type="button" onClick={() => useSearchWatchStore.getState().clearNew(userId)}
        className="text-xs font-semibold px-3 py-1.5 rounded-xl border border-sky-200 text-sky-700 hover:bg-sky-100 transition">
        {t.dismiss}
      </button>
    </div>
  );
}
