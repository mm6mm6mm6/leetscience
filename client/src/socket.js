import { io } from 'socket.io-client';

const API_URL = import.meta.env.VITE_API_URL || '/api';

// Socket.IO на том же сервере, что и API, путь /socket.io/.
// Относительный адрес API – соединение с текущим origin (nginx или прокси Vite).
export function createSocket(token) {
  const options = { auth: { token }, autoConnect: false };
  return API_URL.startsWith('/') ? io(options) : io(new URL(API_URL).origin, options);
}
