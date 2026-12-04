import { useEffect, useState, useCallback } from 'react';
import useAuthStore from '../../stores/authStore.js';
import useUIStore from '../../stores/uiStore.js';
import useLiveStore from '../../stores/liveStore.js';
import { getDirectChatPartners, getChatHistory, uploadChatFile } from '../../api/contractor.js';
import ChatPanel from '../shared/ChatPanel.jsx';
import Intro from '../shared/Intro.jsx';
import Tip from '../shared/Tip.jsx';

// Chats with trade pros booked or asked through the Quick Search — those
// bookings have no project, so their chat lives here instead of on a project
// card. One chat per trade pro.
const content = {
  en: {
    title:   '💬 Direct chats',
    intro:   'Chat with trade pros you found through the Quick Search — those bookings have no project, so their chats live here.',
    empty:   'No direct chats yet. Ask a trade pro for availability from the Quick Search and they will appear here.',
    open:    'Opens the chat with this trade pro.',
    you:     'You: ',
    noMsg:   'No messages yet — say hello',
    booked:  (d) => `Requested for ${d}`,
    error:   'Could not open this chat. Please try again.',
    directBooking: 'Direct booking',
  },
  es: {
    title:   '💬 Chats directos',
    intro:   'Chatea con los profesionales que encontraste en la Búsqueda Rápida — esas reservas no tienen proyecto, así que sus chats están aquí.',
    empty:   'Aún no hay chats directos. Pide disponibilidad a un profesional desde la Búsqueda Rápida y aparecerá aquí.',
    open:    'Abre el chat con este profesional.',
    you:     'Tú: ',
    noMsg:   'Aún no hay mensajes — saluda',
    booked:  (d) => `Solicitado para ${d}`,
    error:   'No se pudo abrir este chat. Inténtalo de nuevo.',
    directBooking: 'Reserva directa',
  },
};

const fmtDay = (d) => (d ? new Date(`${String(d).slice(0, 10)}T12:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : '');

export default function DirectChatsBox() {
  const lang        = useUIStore((s) => s.lang);
  const t           = content[lang] ?? content.en;
  const user        = useAuthStore((s) => s.user);
  const chatVersion = useLiveStore((s) => s.chatVersion);
  const msgVersion  = useLiveStore((s) => s.messagesVersion);

  const [partners, setPartners] = useState(null);   // null = loading
  const [openPro,  setOpenPro]  = useState(null);   // partner whose chat is open
  const [history,  setHistory]  = useState([]);
  const [error,    setError]    = useState('');

  const load = useCallback(() => {
    getDirectChatPartners().then(setPartners).catch(() => setPartners([]));
  }, []);
  // Reload when a chat message arrives or a booking/request changes
  useEffect(load, [load, chatVersion, msgVersion]);

  // The signed-in user comes from the login response, which calls the id `id`
  // (some older code and the tests call it `_id`). Reading only `_id` asked the
  // server for the chat of contractor "undefined" — no chat ever opened.
  const myId = user?._id ?? user?.id ?? null;

  const openChat = async (p) => {
    setError('');
    if (!myId) { setError(t.error); return; }
    try {
      const chat = await getChatHistory(String(myId), p.tradeProId, 'direct');
      setHistory(chat?.messages ?? []);
      setOpenPro(p);
    } catch {
      setError(t.error);
    }
  };

  return (
    <section className="mb-6 bg-white/80 backdrop-blur-sm rounded-3xl border border-violet-100 shadow-md px-6 py-5">
      <h2 className="text-sm font-bold text-slate-700">{t.title}</h2>
      <Intro>{t.intro}</Intro>

      {partners === null ? (
        <div className="py-6 flex justify-center"><div className="w-6 h-6 border-4 border-violet-200 border-t-violet-500 rounded-full animate-spin" /></div>
      ) : partners.length === 0 ? (
        <p className="text-xs text-slate-400 mt-3">{t.empty}</p>
      ) : (
        <ul className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
          {partners.map((p) => (
            <li key={p.tradeProId}>
              <Tip text={t.open} block>
                <button
                  type="button"
                  onClick={() => openChat(p)}
                  className="w-full flex items-center gap-3 rounded-2xl border border-slate-100 hover:border-violet-200 hover:bg-violet-50/40 px-3 py-2.5 text-left transition"
                >
                  {p.photo
                    ? <img src={p.photo} alt="" className="w-10 h-10 rounded-xl object-cover flex-shrink-0 border border-slate-100" />
                    : <span className="w-10 h-10 rounded-xl bg-violet-50 flex items-center justify-center text-lg flex-shrink-0">🔧</span>}
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-bold text-slate-800 truncate">
                      {p.fullName}{p.trade && <span className="ml-1.5 text-[11px] font-semibold text-violet-600">· {p.trade}</span>}
                    </span>
                    <span className="block text-xs text-slate-400 truncate">
                      {p.lastMessage
                        ? `${p.lastMessage.sender === 'contractor' ? t.you : ''}${p.lastMessage.text}`
                        : (p.lastDate ? t.booked(fmtDay(p.lastDate)) : t.noMsg)}
                    </span>
                  </span>
                  <span className="text-lg flex-shrink-0" aria-hidden="true">💬</span>
                </button>
              </Tip>
            </li>
          ))}
        </ul>
      )}
      {error && <p className="text-xs text-red-600 mt-2">{error}</p>}

      {openPro && (
        <div className="fixed inset-0 z-50 pointer-events-none">
          {/* Mobile — full screen from the bottom */}
          {/* key: a different person = a NEW chat panel. Without it the panel kept
              the previous person's messages under the new person's name. */}
          <div className="sm:hidden absolute inset-0 bg-black/40 backdrop-blur-sm flex flex-col justify-end pointer-events-auto">
            <ChatPanel
              key={`m-${openPro.tradeProId}`}
              contractorId={String(myId)} tradeProId={openPro.tradeProId} siteId="direct"
              siteName={`${openPro.fullName} · ${t.directBooking}`} userType="contractor"
              initialMessages={history} uploadFn={uploadChatFile}
              onClose={() => { setOpenPro(null); setHistory([]); load(); }}
              className="rounded-t-3xl rounded-b-none border-b-0" style={{ height: '72dvh' }}
            />
          </div>
          {/* Desktop — floating bottom-right */}
          <div className="hidden sm:block">
            <ChatPanel
              key={`d-${openPro.tradeProId}`}
              contractorId={String(myId)} tradeProId={openPro.tradeProId} siteId="direct"
              siteName={`${openPro.fullName} · ${t.directBooking}`} userType="contractor"
              initialMessages={history} uploadFn={uploadChatFile}
              onClose={() => { setOpenPro(null); setHistory([]); load(); }}
              className="absolute bottom-4 right-4 pointer-events-auto"
              style={{ width: 'min(50vw, 380px)', height: 'min(50vh, 440px)' }}
            />
          </div>
        </div>
      )}
    </section>
  );
}
