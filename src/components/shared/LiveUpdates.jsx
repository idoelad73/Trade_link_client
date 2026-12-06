import { useEffect } from 'react';
import useAuthStore from '../../stores/authStore.js';
import useLiveStore from '../../stores/liveStore.js';
import { getSocket, disconnectSocket } from '../../api/socket.js';

// App-wide listener (mounted once in main.jsx). While someone is signed in it
// keeps a socket open; the server sends 'messages:changed' whenever one of their
// messages is created or changed, and every open view reloads its data.
export default function LiveUpdates() {
  const token = useAuthStore((s) => s.token);

  useEffect(() => {
    if (!token) { disconnectSocket(); return undefined; }
    const socket = getSocket();
    const onChange = () => useLiveStore.getState().bumpMessages();
    const onChat   = () => useLiveStore.getState().bumpChat();
    const onWallet = () => useLiveStore.getState().bumpWallet();
    socket.on('messages:changed', onChange);
    socket.on('chat:changed', onChat);
    socket.on('wallet:changed', onWallet);
    // Back online after a drop → catch up on anything missed meanwhile
    socket.io.on('reconnect', onChange);
    return () => {
      socket.off('messages:changed', onChange);
      socket.off('chat:changed', onChat);
      socket.off('wallet:changed', onWallet);
      socket.io.off('reconnect', onChange);
    };
  }, [token]);

  return null;
}
