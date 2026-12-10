import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { authApi, TOKEN_KEY } from '../api';

const USER_KEY = 'leetscience.user';
const AuthContext = createContext(null);

const readUser = () => {
  try {
    return localStorage.getItem(TOKEN_KEY) ? JSON.parse(localStorage.getItem(USER_KEY)) : null;
  } catch {
    return null;
  }
};

export function AuthProvider({ children }) {
  const [user, setUser] = useState(readUser);
  // Пока профиль не сверен с сервером, защищённые страницы ждут
  const [ready, setReady] = useState(() => !localStorage.getItem(TOKEN_KEY));

  const save = useCallback((token, nextUser) => {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(USER_KEY, JSON.stringify(nextUser));
    setUser(nextUser);
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    setUser(null);
  }, []);

  // Роль могли сменить, пока пользователя не было: профиль берётся с сервера
  useEffect(() => {
    if (!localStorage.getItem(TOKEN_KEY)) return;
    authApi.me()
      .then((fresh) => save(null, fresh))
      .catch(() => logout())
      .finally(() => setReady(true));
  }, [save, logout]);

  useEffect(() => {
    window.addEventListener('auth:expired', logout);
    return () => window.removeEventListener('auth:expired', logout);
  }, [logout]);

  const value = useMemo(() => ({
    user,
    ready,
    login: async (email, password) => {
      const res = await authApi.login({ email, password });
      save(res.token, res.user);
      return res.user;
    },
    // Вход в тестовый аккаунт по секретному ключу
    demoLogin: async (key, email) => {
      const res = await authApi.demo({ key, email });
      save(res.token, res.user);
      return res.user;
    },
    register: async (form) => {
      const res = await authApi.register(form);
      save(res.token, res.user);
      return res.user;
    },
    updateProfile: async (form) => {
      const fresh = await authApi.updateMe(form);
      save(null, fresh);
      return fresh;
    },
    logout,
    is: (...roles) => Boolean(user) && roles.includes(user.role)
  }), [user, ready, save, logout]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
