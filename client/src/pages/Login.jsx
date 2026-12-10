import { useEffect, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router';
import { errorMessage } from '../api';
import { Spinner } from '../components/Motion';
import { Field, PageHead } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useTitle } from '../hooks/useTitle';

// Тестовые аккаунты из seed.js: вход в одно нажатие по секретному ключу.
// Ключ приходит один раз в адресе /login?demo=ключ и хранится в браузере; без ключа блока нет.
// При разработке ключ «dev» подставляется сам
const DEMO = [
  ['редакция', 'admin@leetscience.org'],
  ['автор', 'author@leetscience.org'],
  ['рецензент', 'reviewer@leetscience.org']
];
const DEMO_STORE = 'leetscience.demo';
const storedKey = () => localStorage.getItem(DEMO_STORE) ?? (import.meta.env.DEV ? 'dev' : null);

export default function Login() {
  useTitle('Вход');
  const { user, login, demoLogin } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(null);
  const [shake, setShake] = useState(0);
  const [demoKey, setDemoKey] = useState(() => new URLSearchParams(location.search).get('demo') ?? storedKey());

  // Ключ из адреса запоминается, а из адресной строки и истории убирается
  useEffect(() => {
    const fromUrl = new URLSearchParams(location.search).get('demo');
    if (!fromUrl) return;
    localStorage.setItem(DEMO_STORE, fromUrl);
    navigate(location.pathname, { replace: true, state: location.state });
  }, [location, navigate]);

  if (user) return <Navigate to={location.state?.from ?? '/desk'} replace />;

  const signIn = async (email, password) => {
    setBusy(email);
    setError(null);
    try {
      const me = password === undefined ? await demoLogin(demoKey, email) : await login(email, password);
      notify(`Вы вошли как ${me.name}`);
      navigate(location.state?.from ?? '/desk', { replace: true });
    } catch (err) {
      // Неверный или отключённый ключ: блок тестовых входов скрывается
      if (password === undefined && err.response?.status === 404) {
        localStorage.removeItem(DEMO_STORE);
        setDemoKey(null);
        setError('Быстрый вход недоступен');
      } else {
        setError(errorMessage(err));
      }
      setShake((n) => n + 1);
    } finally {
      setBusy(null);
    }
  };

  return (
    <section className="narrow">
      <PageHead title="вход" />
      <form key={shake} className={`stack ${shake ? 'shake' : ''}`} onSubmit={(e) => { e.preventDefault(); signIn(form.email, form.password); }}>
        <Field label="email">
          <input id="login-email" type="email" autoComplete="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required autoFocus />
        </Field>
        <Field label="пароль">
          <input id="login-password" type="password" autoComplete="current-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required />
        </Field>
        {error && <p className="error">! {error}</p>}
        <p className="actions">
          <button className="btn btn--primary" disabled={Boolean(busy)}>{busy === form.email ? <Spinner /> : null} войти</button>
          <Link to="/register">нет аккаунта</Link>
        </p>
      </form>

      {demoKey && <section className="section">
        <h2 className="muted">## тестовые входы</h2>
        {DEMO.map(([role, email]) => (
          <button key={email} type="button" className="demo" disabled={Boolean(busy)} onClick={() => signIn(email)}>
            <span>{busy === email ? <Spinner /> : '>'} {role}</span>
            <span className="muted">{email}</span>
          </button>
        ))}
      </section>}
    </section>
  );
}
