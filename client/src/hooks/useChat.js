import { useEffect, useRef, useState } from 'react';
import { TOKEN_KEY } from '../api';
import { createSocket } from '../socket';

const TYPING_PAUSE = 1500;
let systemId = 0;
const systemMessage = (text) => ({ id: `sys-${++systemId}`, system: true, text, time: new Date().toISOString() });

export function useChat(user) {
  const [status, setStatus] = useState('connecting');
  const [error, setError] = useState(null);
  const [messages, setMessages] = useState([]);
  const [online, setOnline] = useState([]);
  const [typing, setTyping] = useState({});
  const socketRef = useRef(null);
  const typingTimer = useRef(null);

  const userId = user?.id;

  useEffect(() => {
    if (!userId) return undefined;
    const socket = createSocket(localStorage.getItem(TOKEN_KEY));
    socketRef.current = socket;
    const add = (m) => setMessages((prev) => [...prev, m]);

    socket.on('connect', () => { setStatus('online'); setError(null); });
    socket.on('connect_error', (err) => { setStatus('offline'); setError(err.message); });
    socket.on('disconnect', (reason) => {
      setStatus(reason === 'io client disconnect' ? 'offline' : 'reconnecting');
      setTyping({});
    });
    socket.on('history', (history) => setMessages(history));
    socket.on('chat message', add);
    socket.on('chat error', setError);
    socket.on('online', setOnline);
    socket.on('user joined', ({ user: who }) => add(systemMessage(`${who.name} в чате`)));
    socket.on('user left', ({ user: who }) => add(systemMessage(`${who.name} вышел`)));
    socket.on('typing', ({ user: who, socketId }) => setTyping((prev) => ({ ...prev, [socketId]: who.name })));
    socket.on('stop typing', ({ socketId }) => setTyping(({ [socketId]: _gone, ...rest }) => rest));

    socket.connect();
    return () => {
      clearTimeout(typingTimer.current);
      socket.disconnect();
      socketRef.current = null;
    };
  }, [userId]);

  const notifyTyping = () => {
    const socket = socketRef.current;
    if (!socket?.connected) return;
    if (!typingTimer.current) socket.emit('typing');
    clearTimeout(typingTimer.current);
    typingTimer.current = setTimeout(() => {
      socket.emit('stop typing');
      typingTimer.current = null;
    }, TYPING_PAUSE);
  };

  const send = (text) => {
    const socket = socketRef.current;
    if (!socket?.connected || !text.trim()) return false;
    clearTimeout(typingTimer.current);
    typingTimer.current = null;
    socket.emit('stop typing');
    socket.emit('chat message', text);
    return true;
  };

  return { status, error, messages, online, typingUsers: [...new Set(Object.values(typing))], send, notifyTyping };
}
