import api from './axios.js';

// Chat calls that are the same for a contractor and a trade pro.

// The people the signed-in user has a direct (no-project) chat with — for a
// contractor the trade pros they asked or booked through the Quick Search, for
// a trade pro the contractors who asked or booked them.
// → [{ partnerId, contractorId, tradeProId, fullName, photo, trade, lastDate, lastMessage, lastAt, unread }]
export const getDirectChatPartners = () => api.get('/chat/direct/partners').then(r => r.data.partners);

// How many direct-chat messages the signed-in user has not read yet (the 💬 badge)
export const getDirectChatUnread = () => api.get('/chat/direct/unread').then(r => r.data.count ?? 0);

// A chat opens with its newest messages only; this asks for the page just
// before the message `beforeId` → { messages, hasMore }
export const getEarlierChatMessages = (contractorId, tradeProId, siteId, beforeId) =>
  api.get(`/chat/${contractorId}/${tradeProId}/${siteId}/earlier`, { params: { before: beforeId } }).then(r => r.data);
