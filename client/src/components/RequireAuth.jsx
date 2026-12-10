import { Navigate, useLocation } from 'react-router';
import { useAuth } from '../context/AuthContext';
import { Loading } from './Motion';
import { ROLE } from '../lib/format';

// Защищённый маршрут: гостя отправляет на вход, чужую роль останавливает
export default function RequireAuth({ roles, children }) {
  const { user, ready } = useAuth();
  const location = useLocation();
  if (!ready) return <Loading rows={1} />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  if (roles && !roles.includes(user.role)) {
    return (
      <section>
        <pre className="muted">{'error 403\n---------'}</pre>
        <h1>нет доступа</h1>
        <p className="muted">раздел открыт для ролей: {roles.map((r) => ROLE[r]).join(', ')}; ваша роль: {ROLE[user.role]}</p>
      </section>
    );
  }
  return children;
}
