import { lazy, Suspense } from 'react';
import { Route, Routes } from 'react-router';
import { Loading } from './components/Motion';
import Layout from './components/Layout';
import RequireAuth from './components/RequireAuth';
import Home from './pages/Home';
import Papers from './pages/Papers';
import Issues from './pages/Issues';
import IssuePage from './pages/IssuePage';
import Ranking from './pages/Ranking';
import Login from './pages/Login';
import Register from './pages/Register';
import Desk from './pages/Desk';
import Profile from './pages/Profile';
import Chat from './pages/Chat';
import AdminUsers from './pages/AdminUsers';
import NotFound from './pages/NotFound';

// Страница статьи (KaTeX, подсветка кода) и редактор (CodeMirror) тяжёлые: грузятся отдельно, по требованию
const PaperPage = lazy(() => import('./pages/PaperPage'));
const PaperEditor = lazy(() => import('./pages/PaperEditor'));
const later = (element) => <Suspense fallback={<Loading />}>{element}</Suspense>;

const guard = (element, roles) => <RequireAuth roles={roles}>{element}</RequireAuth>;

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        {/* Публичные страницы */}
        <Route index element={<Home />} />
        <Route path="papers" element={<Papers />} />
        <Route path="papers/:id" element={later(<PaperPage />)} />
        <Route path="issues" element={<Issues />} />
        <Route path="issues/:id" element={<IssuePage />} />
        <Route path="ranking" element={<Ranking />} />
        <Route path="login" element={<Login />} />
        <Route path="register" element={<Register />} />

        {/* Только после входа */}
        <Route path="desk" element={guard(<Desk />)} />
        <Route path="profile" element={guard(<Profile />)} />
        <Route path="papers/new" element={guard(later(<PaperEditor />), ['author', 'admin'])} />
        <Route path="papers/:id/edit" element={guard(later(<PaperEditor />), ['author', 'admin'])} />
        <Route path="chat" element={guard(<Chat />, ['reviewer', 'admin'])} />
        <Route path="admin/users" element={guard(<AdminUsers />, ['admin'])} />

        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
