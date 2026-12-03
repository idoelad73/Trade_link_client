import { io } from 'socket.io-client';
import useAuthStore from '../stores/authStore.js';

let _socket = null;
let _token  = null;

// One shared socket for the signed-in user (chat + live message updates).
// Reused while it exists — even before it has finished connecting, so callers
// never open a second one — and replaced when a different user signs in.
export function getSocket() {
  const token = useAuthStore.getState().token;
  if (_socket && _token === token) return _socket;
  if (_socket) disconnectSocket();

  const SERVER = import.meta.env.VITE_API_URL?.replace('/api', '') ?? 'http://localhost:3000';
  _token  = token;
  _socket = io(SERVER, {
    auth:              { token },
    transports:        ['websocket'],
    reconnectionDelay: 1000,
    autoConnect:       true,
  });
  return _socket;
}

export function disconnectSocket() {
  if (_socket) { _socket.disconnect(); _socket = null; _token = null; }
}
