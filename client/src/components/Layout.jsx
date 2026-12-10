import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { useAuth } from '../context/AuthContext';
import { ROLE } from '../lib/format';

const THEME_KEY = 'leetscience.theme';

function useTheme() {
  const [theme, setTheme] = useState(() => localStorage.getItem(THEME_KEY)
    ?? (window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark'));
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem(THEME_KEY, theme);
  }, [theme]);
  return [theme, () => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))];
}

const Item = ({ to, children }) => <NavLink to={to} className="nav__link">{children}</NavLink>;

export default function Layout() {
  const { user, logout, is } = useAuth();
  const [theme, toggleTheme] = useTheme();
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [location.pathname]);

  return (
    <div className="shell">
      <header className="top">
        <Link to="/" className="brand">leetscience<span className="cursor cursor--line" aria-hidden="true" /></Link>
        <nav className="nav" aria-label="Основная навигация">
          <Item to="/papers">архив</Item>
          <Item to="/issues">выпуски</Item>
          <Item to="/ranking">рейтинг</Item>
          {is('reviewer', 'admin') && <Item to="/chat">чат</Item>}
          {is('admin') && <Item to="/admin/users">люди</Item>}
        </nav>
        <div className="top__user">
          {user ? (
            <>
              <Item to="/desk">кабинет</Item>
              <Link to="/profile" className="muted" title="Профиль">{user.email.split('@')[0]}:{ROLE[user.role]}</Link>
              <button type="button" className="btn btn--text" onClick={() => { logout(); navigate('/'); }}>выйти</button>
            </>
          ) : (
            <>
              <Item to="/login">вход</Item>
              <Item to="/register">регистрация</Item>
            </>
          )}
          <button type="button" className="btn btn--text theme" onClick={toggleTheme} aria-label="Сменить тему">
            {theme === 'dark' ? '○' : '●'}
          </button>
        </div>
      </header>

      <main key={location.pathname} className="page">
        <Outlet />
      </main>

      <footer className="bottom muted">
        <span>leetscience v1.0</span>
        <span>бгуир 2026</span>
      </footer>
    </div>
  );
}
