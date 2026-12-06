import { Navigate, useNavigate } from 'react-router-dom';
import useAuthStore from '../../stores/authStore.js';
import useUIStore from '../../stores/uiStore.js';
import DirectChatsBox from '../../components/contractor/DirectChatsBox.jsx';

// Full-page list of the signed-in user's direct chats — Quick Search requests
// and bookings, which have no project. Opened from the 💬 icon in the top bar.
// One page for both sides: `userType` says whose page this route is
//   /dashboard/contractor/direct-chats → the contractor's trade pros
//   /dashboard/trade/direct-chats      → the trade pro's contractors
const HOME = { contractor: '/dashboard/contractor', trade: '/dashboard/trade' };

export default function DirectChatsPage({ userType = 'contractor' }) {
  const navigate = useNavigate();
  const lang     = useUIStore((s) => s.lang);
  const user     = useAuthStore((s) => s.user);
  const signedIn = useAuthStore((s) => s.isAuthenticated);

  // This page belongs to one kind of user. Nobody signed in → the start page;
  // the other kind of user → their own dashboard. (It used to show the other
  // side's page, empty.)
  if (!signedIn || !user) return <Navigate to="/" replace />;
  if (user.type && user.type !== userType) return <Navigate to={HOME[user.type] ?? '/'} replace />;

  const isTrade = userType === 'trade';

  return (
    <div className="min-h-screen bg-gradient-to-br from-sky-50 via-yellow-50 to-amber-50 font-sans text-slate-800">
      <div className={`sticky top-0 z-30 bg-white/80 backdrop-blur-md border-b shadow-sm px-4 sm:px-8 py-3 flex items-center gap-4 ${isTrade ? 'border-sky-100' : 'border-yellow-100'}`}>
        <button onClick={() => navigate(HOME[userType])} className={`flex items-center gap-2 font-semibold text-sm transition ${isTrade ? 'text-sky-600 hover:text-sky-500' : 'text-amber-600 hover:text-amber-500'}`}>
          {lang === 'es' ? '← Volver al Panel' : '← Back to Dashboard'}
        </button>
        <div className="h-5 w-px bg-slate-200" />
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded-lg bg-gradient-to-br from-sky-400 to-amber-400 flex items-center justify-center shadow">
            <span className="text-white font-bold text-xs">T</span>
          </div>
          <span className="text-base font-bold text-sky-600 tracking-tight hidden sm:block">TradeLink</span>
        </div>
      </div>

      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-8">
        <DirectChatsBox userType={userType} />
      </main>
    </div>
  );
}
