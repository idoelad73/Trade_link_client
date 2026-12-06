import { useEffect, useState, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import useAuthStore from '../../stores/authStore.js';
import useUIStore from '../../stores/uiStore.js';
import useLiveStore from '../../stores/liveStore.js';
import { getChatHistory, uploadChatFile } from '../../api/contractor.js';
import { getDirectChatPartners } from '../../api/chat.js';
import useMediaQuery, { DESKTOP_QUERY } from '../../hooks/useMediaQuery.js';
import { LIVE_RELOAD_DELAY_MS } from '../../hooks/useDirectChatUnread.js';
import ChatPanel from '../shared/ChatPanel.jsx';
import Intro from '../shared/Intro.jsx';
import Tip from '../shared/Tip.jsx';

// Direct chats — between a contractor and a trade pro booked or asked through
// the Quick Search. Those bookings have no project, so their chat lives here
// instead of on a project card. One chat per pair. Shown on its own page for
// both sides (pages/dashboard/DirectChatsPage.jsx): `userType` says whose list
// this is — a contractor sees trade pros, a trade pro sees contractors.
const content = {
  en: {
    title:   '💬 Direct chats',
    you:     'You: ',
    noMsg:   'No messages yet — say hello',
    booked:  (d) => `Requested for ${d}`,
    error:   'Could not open this chat. Please try again.',
    directBooking: 'Direct booking',
    loadError:    'Could not load your direct chats. Check your connection and try again.',
    refreshError: 'Could not refresh this list — it may be out of date.',
    retry:   'Try again',
    unread:  (n) => (n === 1 ? '1 new message' : `${n} new messages`),
    contractor: {
      intro: 'Chat with trade pros you found through the Quick Search — those bookings have no project, so their chats live here.',
      empty: 'No direct chats yet. Ask a trade pro for availability from the Quick Search and they will appear here.',
      open:  'Opens the chat with this trade pro.',
    },
    trade: {
      intro: 'Chat with contractors who asked for you or booked you through the Quick Search — those bookings have no project, so their chats live here.',
      empty: 'No direct chats yet. When a contractor asks you for a date through the Quick Search, they will appear here.',
      open:  'Opens the chat with this contractor.',
    },
  },
  es: {
    title:   '💬 Chats directos',
    you:     'Tú: ',
    noMsg:   'Aún no hay mensajes — saluda',
    booked:  (d) => `Solicitado para ${d}`,
    error:   'No se pudo abrir este chat. Inténtalo de nuevo.',
    directBooking: 'Reserva directa',
    loadError:    'No se pudieron cargar tus chats directos. Revisa tu conexión e inténtalo de nuevo.',
    refreshError: 'No se pudo actualizar esta lista — puede estar desactualizada.',
    retry:   'Reintentar',
    unread:  (n) => (n === 1 ? '1 mensaje nuevo' : `${n} mensajes nuevos`),
    contractor: {
      intro: 'Chatea con los profesionales que encontraste en la Búsqueda Rápida — esas reservas no tienen proyecto, así que sus chats están aquí.',
      empty: 'Aún no hay chats directos. Pide disponibilidad a un profesional desde la Búsqueda Rápida y aparecerá aquí.',
      open:  'Abre el chat con este profesional.',
    },
    trade: {
      intro: 'Chatea con los contratistas que te pidieron o reservaron por la Búsqueda Rápida — esas reservas no tienen proyecto, así que sus chats están aquí.',
      empty: 'Aún no hay chats directos. Cuando un contratista te pida una fecha por la Búsqueda Rápida, aparecerá aquí.',
      open:  'Abre el chat con este contratista.',
    },
  },
};

const fmtDay = (d) => (d ? new Date(`${String(d).slice(0, 10)}T12:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : '');
const partnerKey = (p) => String(p.partnerId ?? p.tradeProId ?? p.contractorId);

export default function DirectChatsBox({ userType = 'contractor' }) {
  const lang        = useUIStore((s) => s.lang);
  const t           = content[lang] ?? content.en;
  const tr          = t[userType] ?? t.contractor;
  const user        = useAuthStore((s) => s.user);
  const chatVersion = useLiveStore((s) => s.chatVersion);
  const msgVersion  = useLiveStore((s) => s.messagesVersion);
  const isDesktop   = useMediaQuery(DESKTOP_QUERY);

  const [partners,   setPartners]   = useState(null);    // null = not loaded yet
  const [loadFailed, setLoadFailed] = useState(false);   // the last (re)load of the list failed
  const [openPro,    setOpenPro]    = useState(null);    // partner whose chat is open
  const [history,    setHistory]    = useState([]);
  const [historyMore, setHistoryMore] = useState(false); // the open chat has older messages to load
  const [error,      setError]      = useState('');

  // Answers can come back in another order than the questions were asked.
  // Only the answer to the LATEST question is used — for the list and for the
  // chat being opened (click Ann, then Bob: Bob's chat opens, whichever answer
  // is slower).
  const loadSeq = useRef(0);
  const openSeq = useRef(0);

  // A failed load must not look like "you have no chats": the list on screen
  // is kept, and the failure is said in words.
  const load = useCallback(() => {
    const seq = ++loadSeq.current;
    return getDirectChatPartners()
      .then((list) => { if (seq === loadSeq.current) { setPartners(Array.isArray(list) ? list : []); setLoadFailed(false); } })
      .catch(() => { if (seq === loadSeq.current) setLoadFailed(true); });
  }, []);

  // Loaded when the box appears; then again when a chat message arrives or a
  // booking / request changes. Live events come in bursts (every message of an
  // open chat is one) — they are gathered into ONE reload a moment later.
  const loadedOnce = useRef(false);
  useEffect(() => {
    if (!loadedOnce.current) { loadedOnce.current = true; load(); return undefined; }
    const timer = setTimeout(load, LIVE_RELOAD_DELAY_MS);
    return () => clearTimeout(timer);
  }, [load, chatVersion, msgVersion]);

  const retry = () => { if (partners === null) setLoadFailed(false); load(); };

  // The signed-in user comes from the login response, which calls the id `id`
  // (some older code and the tests call it `_id`). Reading only `_id` asked the
  // server for the chat of contractor "undefined" — no chat ever opened.
  const myId = user?._id ?? user?.id ?? null;

  // The two people of the chat with partner `p`: me, and them
  const chatIds = (p) => {
    const contractorId = userType === 'trade' ? (p.contractorId ?? p.partnerId) : myId;
    const tradeProId   = userType === 'trade' ? myId : (p.tradeProId ?? p.partnerId);
    return contractorId && tradeProId ? { contractorId: String(contractorId), tradeProId: String(tradeProId) } : null;
  };

  const openChat = async (p) => {
    const seq = ++openSeq.current;
    setError('');
    const ids = chatIds(p);
    if (!ids) { setError(t.error); return; }
    try {
      const chat = await getChatHistory(ids.contractorId, ids.tradeProId, 'direct');
      if (seq !== openSeq.current) return;           // someone else was clicked meanwhile
      setHistory(chat?.messages ?? []);
      setHistoryMore(!!chat?.hasMore);
      setOpenPro(p);
      // Opening a chat reads it (the server clears the count) — show that at once
      setPartners((list) => list?.map((x) => (partnerKey(x) === partnerKey(p) ? { ...x, unread: 0 } : x)) ?? list);
    } catch {
      if (seq === openSeq.current) setError(t.error);
    }
  };

  const closeChat = () => { openSeq.current += 1; setOpenPro(null); setHistory([]); load(); };

  const openIds = openPro ? chatIds(openPro) : null;

  return (
    <section className="mb-6 bg-white/80 backdrop-blur-sm rounded-3xl border border-violet-100 shadow-md px-6 py-5">
      <h2 className="text-sm font-bold text-slate-700">{t.title}</h2>
      <Intro>{tr.intro}</Intro>

      {partners === null && !loadFailed ? (
        <div className="py-6 flex justify-center"><div className="w-6 h-6 border-4 border-violet-200 border-t-violet-500 rounded-full animate-spin" /></div>
      ) : partners === null ? (
        <div role="alert" className="mt-3 rounded-2xl border border-red-100 bg-red-50 px-3 py-2.5 flex items-center gap-3">
          <p className="flex-1 text-xs font-semibold text-red-600">⚠️ {t.loadError}</p>
          <button type="button" onClick={retry} className="text-xs font-bold text-red-700 underline flex-shrink-0">{t.retry}</button>
        </div>
      ) : (
        <>
          {loadFailed && (
            <div role="alert" className="mt-3 rounded-2xl border border-amber-100 bg-amber-50 px-3 py-2 flex items-center gap-3">
              <p className="flex-1 text-xs font-semibold text-amber-700">⚠️ {t.refreshError}</p>
              <button type="button" onClick={retry} className="text-xs font-bold text-amber-800 underline flex-shrink-0">{t.retry}</button>
            </div>
          )}
          {partners.length === 0 ? (
            <p className="text-xs text-slate-400 mt-3">{tr.empty}</p>
          ) : (
            <ul className="mt-3 flex flex-col gap-2">
              {partners.map((p) => {
                const unread = Number(p.unread) || 0;
                return (
                  <li key={partnerKey(p)}>
                    <Tip text={tr.open} block>
                      <button
                        type="button"
                        onClick={() => openChat(p)}
                        className={`w-full flex items-center gap-3 rounded-2xl border px-3 py-2.5 text-left transition ${
                          unread > 0 ? 'border-violet-300 bg-violet-50/60 hover:bg-violet-50' : 'border-slate-100 hover:border-violet-200 hover:bg-violet-50/40'
                        }`}
                      >
                        {p.photo
                          ? <img src={p.photo} alt="" className="w-10 h-10 rounded-xl object-cover flex-shrink-0 border border-slate-100" />
                          : <span className="w-10 h-10 rounded-xl bg-violet-50 flex items-center justify-center text-lg flex-shrink-0">{userType === 'trade' ? '🏗️' : '🔧'}</span>}
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-bold text-slate-800 truncate">
                            {p.fullName}{p.trade && <span className="ml-1.5 text-[11px] font-semibold text-violet-600">· {p.trade}</span>}
                          </span>
                          <span className={`block text-xs truncate ${unread > 0 ? 'font-bold text-slate-700' : 'text-slate-400'}`}>
                            {p.lastMessage
                              ? `${p.lastMessage.sender === userType ? t.you : ''}${p.lastMessage.text}`
                              : (p.lastDate ? t.booked(fmtDay(p.lastDate)) : t.noMsg)}
                          </span>
                        </span>
                        {unread > 0 && (
                          <span
                            title={t.unread(unread)} aria-label={t.unread(unread)}
                            className="min-w-[20px] h-5 px-1.5 rounded-full bg-violet-500 text-white text-[11px] font-extrabold flex items-center justify-center flex-shrink-0 leading-none"
                          >
                            {unread > 99 ? '99+' : unread}
                          </span>
                        )}
                        <span className="text-lg flex-shrink-0" aria-hidden="true">💬</span>
                      </button>
                    </Tip>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
      {error && <p className="text-xs text-red-600 mt-2">{error}</p>}

      {/* Rendered on <body>: inside this card (backdrop-blur) "fixed" was placed
          relative to the card, so the chat landed half off the screen. */}
      {openPro && openIds && createPortal(
        <div
          className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex flex-col justify-end sm:justify-center sm:items-center sm:p-6"
          onClick={(e) => { if (e.target === e.currentTarget) closeChat(); }}
        >
          {/* ONE chat panel, shaped for the screen: a sheet from the bottom on a
              phone, a centred window on a desktop. There used to be two (one
              hidden with CSS) — both joined the chat and both listened.
              key: a different person = a NEW chat panel. Without it the panel
              kept the previous person's messages under the new person's name. */}
          <div className="w-full" style={isDesktop ? { maxWidth: 640 } : undefined}>
            <ChatPanel
              key={partnerKey(openPro)}
              contractorId={openIds.contractorId} tradeProId={openIds.tradeProId} siteId="direct"
              siteName={`${openPro.fullName} · ${t.directBooking}`} userType={userType}
              initialMessages={history} initialHasMore={historyMore} uploadFn={uploadChatFile}
              onClose={closeChat}
              className={isDesktop ? 'w-full' : 'w-full rounded-t-3xl rounded-b-none border-b-0'}
              style={{ height: isDesktop ? 'min(80dvh, 720px)' : '88dvh' }}
            />
          </div>
        </div>,
        document.body,
      )}
    </section>
  );
}
