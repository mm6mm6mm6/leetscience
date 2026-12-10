import { createContext, useCallback, useContext, useMemo, useState } from 'react';

const ToastContext = createContext(null);
let nextId = 1;

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const dismiss = useCallback((id) => {
    setToasts((list) => list.map((t) => (t.id === id ? { ...t, leaving: true } : t)));
    setTimeout(() => setToasts((list) => list.filter((t) => t.id !== id)), 300);
  }, []);

  const notify = useCallback((text, type = 'ok') => {
    const id = nextId++;
    setToasts((list) => [...list.slice(-3), { id, text, type }]);
    setTimeout(() => dismiss(id), type === 'error' ? 6000 : 3500);
  }, [dismiss]);

  const value = useMemo(() => ({ notify }), [notify]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <ol className="toasts" aria-live="polite">
        {toasts.map((t) => (
          <li key={t.id} className={`toast toast--${t.type} ${t.leaving ? 'is-leaving' : ''}`} onClick={() => dismiss(t.id)}>
            <span className="toast__mark">{t.type === 'error' ? '!' : '>'}</span>
            {t.text}
          </li>
        ))}
      </ol>
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);
