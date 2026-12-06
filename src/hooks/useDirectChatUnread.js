import { useEffect, useRef, useState } from 'react';
import useAuthStore from '../stores/authStore.js';
import useLiveStore from '../stores/liveStore.js';
import { getDirectChatUnread } from '../api/chat.js';

// Several live events often arrive together (a message, then "read") — wait a
// moment and ask the server once.
export const LIVE_RELOAD_DELAY_MS = 400;

// How many direct-chat messages the signed-in user has not read yet — for the
// 💬 badge on both dashboards. Counted by the server; asked again whenever a
// chat message arrives, a chat is read, or a booking / request changes.
export default function useDirectChatUnread() {
  const token       = useAuthStore((s) => s.token);
  const chatVersion = useLiveStore((s) => s.chatVersion);
  const msgVersion  = useLiveStore((s) => s.messagesVersion);
  const [count, setCount] = useState(0);
  const asked = useRef(false);     // the first question goes out at once

  useEffect(() => {
    if (!token) { asked.current = false; setCount(0); return undefined; }
    let active = true;
    const load = () => getDirectChatUnread()
      .then((n) => { if (active) setCount(Number(n) || 0); })
      .catch(() => { /* keep the number on screen */ });

    if (!asked.current) {
      asked.current = true;
      load();
      return () => { active = false; };
    }
    const timer = setTimeout(load, LIVE_RELOAD_DELAY_MS);
    return () => { active = false; clearTimeout(timer); };
  }, [token, chatVersion, msgVersion]);

  return count;
}
